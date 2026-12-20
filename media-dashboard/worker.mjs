import {DurableObject} from 'cloudflare:workers';
import {createWorker} from './application.mjs';
import {publishReel} from './publish.mjs';

const chunkSize = 512_000;

export class DraftVault extends DurableObject {
  constructor(ctx, env) {
    super(ctx, env);
    this.sql = ctx.storage.sql;
    this.sql.exec("CREATE TABLE IF NOT EXISTS drafts (id TEXT PRIMARY KEY, data BLOB NOT NULL)");
    this.sql.exec("CREATE TABLE IF NOT EXISTS production (id TEXT PRIMARY KEY, value TEXT NOT NULL)");
    this.sql.exec("CREATE TABLE IF NOT EXISTS insight_snapshots (day TEXT PRIMARY KEY, value TEXT NOT NULL)");
    this.sql.exec("CREATE TABLE IF NOT EXISTS dashboard_data (key TEXT PRIMARY KEY, value TEXT NOT NULL)");
    this.sql.exec("CREATE TABLE IF NOT EXISTS notifications (id INTEGER PRIMARY KEY, job_id TEXT NOT NULL, title TEXT NOT NULL, state TEXT NOT NULL, created INTEGER NOT NULL, scheduled INTEGER NOT NULL, seen INTEGER NOT NULL DEFAULT 0)");
    this.sql.exec("CREATE TABLE IF NOT EXISTS library_imports (id TEXT PRIMARY KEY, value TEXT NOT NULL)");
    this.sql.exec("CREATE TABLE IF NOT EXISTS assistant_messages (id INTEGER PRIMARY KEY, role TEXT NOT NULL, text TEXT NOT NULL, created INTEGER NOT NULL)");
    this.sql.exec("CREATE TABLE IF NOT EXISTS assistant_requests (id TEXT PRIMARY KEY, text TEXT NOT NULL, status TEXT NOT NULL, reply TEXT, created INTEGER NOT NULL, updated INTEGER NOT NULL)");
    this.sql.exec("CREATE TABLE IF NOT EXISTS chunks (id TEXT NOT NULL, seq INTEGER NOT NULL, data BLOB NOT NULL, PRIMARY KEY(id,seq))");
  }
  assistantMessages(limit = 50) {
    return this.sql.exec("SELECT id,role,text,created FROM assistant_messages ORDER BY id DESC LIMIT ?",limit).toArray().reverse();
  }
  beginAssistantMessage(text) {
    return this.ctx.storage.transactionSync(() => {
      const now=Date.now();
      const usage=this.sql.exec("SELECT count(*) AS used FROM assistant_messages WHERE role='user' AND created>?",now-86400000).one().used;
      if (usage>=20) return {error:'Batas chat 20 pertanyaan dalam 24 jam tercapai.',status:429};
      const lock=Number(this.sql.exec("SELECT value FROM dashboard_data WHERE key='assistant-lock'").toArray()[0]?.value ?? 0);
      if (lock>now) return {error:'Jawaban sebelumnya masih diproses.',status:409};
      const lease=now+90_000;
      this.sql.exec("INSERT INTO dashboard_data(key,value) VALUES ('assistant-lock',?) ON CONFLICT(key) DO UPDATE SET value=excluded.value",String(lease));
      this.sql.exec("INSERT INTO assistant_messages(role,text,created) VALUES ('user',?,?)",text,now);
      return {lease,history:this.assistantMessages(7).filter(row=>row.role==='user'||row.role==='assistant')};
    });
  }
  finishAssistantMessage(lease, reply, failed) {
    this.ctx.storage.transactionSync(() => {
      const lock=Number(this.sql.exec("SELECT value FROM dashboard_data WHERE key='assistant-lock'").toArray()[0]?.value ?? 0);
      if (lock!==lease) return;
      this.sql.exec("INSERT INTO assistant_messages(role,text,created) VALUES (?,?,?)",failed?'error':'assistant',reply,Date.now());
      this.sql.exec("DELETE FROM dashboard_data WHERE key='assistant-lock'");
    });
    return this.assistantMessages();
  }
  assistantRequests() {
    return this.sql.exec("SELECT id,text,status,reply,created,updated FROM assistant_requests ORDER BY created DESC LIMIT 100").toArray();
  }
  addAssistantRequest(text) {
    const entry={id:crypto.randomUUID(),text,status:'received',reply:null,created:Date.now()};
    this.sql.exec("INSERT INTO assistant_requests(id,text,status,created,updated) VALUES (?,?,?,?,?)",entry.id,text,entry.status,entry.created,entry.created);
    return {...entry,updated:entry.created};
  }
  replyAssistantRequest(id, status, reply) {
    return this.sql.exec("UPDATE assistant_requests SET status=?,reply=?,updated=? WHERE id=? RETURNING id",status,reply,Date.now(),id).toArray().length>0;
  }
  list() {
    return this.sql.exec("SELECT id FROM drafts UNION SELECT id FROM library_imports ORDER BY id").toArray().map(row => row.id);
  }
  read(id) {
    const original = this.sql.exec("SELECT data FROM drafts WHERE id = ?", id).toArray()[0]?.data;
    if (original) return original;
    const chunks = this.sql.exec("SELECT data FROM chunks WHERE id = ? ORDER BY seq", id).toArray();
    if (!chunks.length) return null;
    const data = new Uint8Array(chunks.reduce((total, row) => total + row.data.byteLength, 0));
    let offset = 0;
    for (const {data:chunk} of chunks) {
      data.set(new Uint8Array(chunk), offset);
      offset += chunk.byteLength;
    }
    return data.buffer;
  }
  save(id, data) {
    this.sql.exec("INSERT INTO drafts (id, data) VALUES (?, ?) ON CONFLICT(id) DO UPDATE SET data = excluded.data", id, data);
  }
  quota() {
    return JSON.parse(this.sql.exec("SELECT value FROM dashboard_data WHERE key = 'elevenlabs-quota'").toArray()[0]?.value ?? 'null');
  }
  saveQuota(snapshot) {
    return this.ctx.storage.transactionSync(() => {
      const previous = this.quota();
      const value = {
        checkedAt:Date.now(),
        snapshot:snapshot ? {...snapshot,at:Date.now()} : previous?.snapshot ?? null,
        unavailable:!snapshot,
      };
      this.sql.exec("INSERT INTO dashboard_data(key,value) VALUES ('elevenlabs-quota',?) ON CONFLICT(key) DO UPDATE SET value=excluded.value",JSON.stringify(value));
    });
  }
  latestInsights() {
    return this.insightsHistory(1)[0] ?? null;
  }
  insightsHistory(limit = 30) {
    return this.sql.exec("SELECT value FROM insight_snapshots ORDER BY day DESC LIMIT ?",limit).toArray().map(row=>JSON.parse(row.value));
  }
  saveInsights(value) {
    this.ctx.storage.transactionSync(() => {
      const day = new Date(value.at + 7*3600000).toISOString().slice(0,10);
      this.sql.exec("INSERT INTO insight_snapshots(day,value) VALUES (?,?) ON CONFLICT(day) DO UPDATE SET value=excluded.value",day,JSON.stringify(value));
      this.sql.exec("DELETE FROM insight_snapshots WHERE day NOT IN (SELECT day FROM insight_snapshots ORDER BY day DESC LIMIT 30)");
    });
  }
  get(id) {
    return JSON.parse(this.sql.exec("SELECT value FROM production WHERE id = ?", id).toArray()[0]?.value ?? 'null');
  }
  slotStatus(timestamp) {
    const rows=this.sql.exec("SELECT json_extract(value,'$.state') AS state, count(*) AS total FROM production WHERE json_extract(value,'$.schedule')=? GROUP BY state",timestamp);
    return Object.fromEntries(rows.toArray().map(row=>[row.state,row.total]));
  }
  jobs() {
    return this.sql.exec("SELECT value FROM production ORDER BY rowid DESC LIMIT 100").toArray().map(row => JSON.parse(row.value));
  }
  notifications() {
    this.ctx.storage.transactionSync(() => {
      const key='notification-baseline-v1';
      if (this.sql.exec("SELECT key FROM dashboard_data WHERE key=?",key).toArray().length) return;
      const now=Date.now();
      this.sql.exec(`INSERT INTO notifications(job_id,title,state,created,scheduled)
        SELECT id,json_extract(value,'$.title'),json_extract(value,'$.state'),?,json_extract(value,'$.schedule')
        FROM production
        WHERE json_extract(value,'$.state') IN ('review','approved')
          AND json_extract(value,'$.schedule') >= ?
          AND NOT EXISTS (SELECT 1 FROM notifications WHERE job_id=production.id AND state=json_extract(production.value,'$.state'))
        ORDER BY rowid DESC LIMIT 30`,now,now-86400000);
      this.sql.exec("INSERT INTO dashboard_data(key,value) VALUES (?,?)",key,'true');
    });
    const rows=this.sql.exec("SELECT id,job_id AS jobId,title,state,created,scheduled,seen FROM notifications ORDER BY id DESC LIMIT 30").toArray();
    const unread=this.sql.exec("SELECT count(*) AS total FROM notifications WHERE seen=0").one().total;
    return {items:rows,unread};
  }
  markNotifications(upTo) {
    this.sql.exec("UPDATE notifications SET seen=1 WHERE seen=0 AND id<=?",upTo);
  }
  write(job) {
    const notifyStates=['review','approved','published','publish_review'];
    const notify=notifyStates.includes(job.state) && this.get(job.id)?.state!==job.state;
    this.sql.exec("INSERT INTO production (id,value) VALUES (?,?) ON CONFLICT(id) DO UPDATE SET value=excluded.value", job.id, JSON.stringify(job));
    if (notify) {
      this.sql.exec("INSERT INTO notifications(job_id,title,state,created,scheduled) VALUES (?,?,?,?,?)",job.id,job.title,job.state,Date.now(),job.schedule);
      this.sql.exec("DELETE FROM notifications WHERE id NOT IN (SELECT id FROM notifications ORDER BY id DESC LIMIT 150)");
    }
  }
  add(input) {
    return this.ctx.storage.transactionSync(() => {
      const job={...input,id:crypto.randomUUID(),state:input.media?'review':'queued',created:Date.now()};
      this.write(job);
      return job;
    });
  }
  async decision(id, action, schedule) {
    const changed = this.ctx.storage.transactionSync(() => {
      const job = this.get(id);
      if (!job) return false;
      if (action === 'approve' && job.state === 'review' && job.schedule > Date.now()) job.state = 'approved';
      else if (action === 'cancel' && ['queued','review','approved'].includes(job.state)) job.state = 'canceled';
      else if (action === 'retry' && job.state === 'render_failed') job.state = 'queued';
      else if (action === 'reschedule' && Number.isFinite(schedule) && schedule > Date.now() &&
               (['queued','review','approved','render_failed'].includes(job.state) || job.missedSchedule)) {
        job.schedule = schedule;
        if (job.state === 'approved' || job.missedSchedule) job.state = 'review';
        if (job.missedSchedule) {
          delete job.missedSchedule;
          delete job.detail;
        }
      }
      else return false;
      this.write(job);
      return true;
    });
    if (changed) await this.armPublication();
    return changed;
  }
  async armPublication() {
    await this.ctx.blockConcurrencyWhile(async () => {
      const {next} = this.sql.exec(`SELECT min(CASE json_extract(value,'$.state')
        WHEN 'approved' THEN json_extract(value,'$.schedule')
        ELSE json_extract(value,'$.leaseUntil') + 1 END) AS next
        FROM production WHERE json_extract(value,'$.state') IN ('approved','publishing')`).one();
      const current = await this.ctx.storage.getAlarm();
      if (next === null) {
        if (current !== null) await this.ctx.storage.deleteAlarm();
      } else if (current === null || current > Math.max(next,Date.now())) {
        await this.ctx.storage.setAlarm(Math.max(next,Date.now()));
      }
    });
  }
  async alarm() {
    const job = this.claim('publish');
    await this.armPublication();
    if (!job) return;
    try {
      const mediaId = await publishReel(job,this.env);
      this.updateJob(job.id,job.lease,'published',mediaId);
    } catch (error) {
      this.updateJob(job.id,job.lease,'publish_review',String(error?.message ?? 'Publikasi perlu diperiksa.').slice(0,250));
    } finally {
      await this.armPublication();
    }
  }
  claim(kind) {
    return this.ctx.storage.transactionSync(() => {
      const now = Date.now();
      const candidates = this.sql.exec("SELECT value FROM production ORDER BY rowid").toArray().map(row => JSON.parse(row.value));
      if (kind === 'publish') {
        for (const job of candidates.filter(entry => entry.state === 'publishing' && entry.leaseUntil < now)) {
          job.state = 'publish_review';
          job.detail = 'Instagram belum mengonfirmasi publikasi. Periksa akun sebelum mencoba lagi.';
          this.write(job);
        }
        for (const job of candidates.filter(entry => entry.state === 'approved' && entry.schedule < now - 5 * 60_000)) {
          job.state = 'publish_review';
          job.missedSchedule = true;
          job.detail = 'Jadwal terlewat. Pilih waktu baru dan setujui ulang.';
          this.write(job);
        }
      }
      const job = kind === 'render'
        ? candidates.find(entry => entry.state === 'queued' || (entry.state === 'rendering' && entry.leaseUntil < now))
        : candidates.filter(entry => entry.state === 'approved' && entry.schedule <= now).sort((a,b) => a.schedule-b.schedule)[0];
      if (!job) return null;
      job.state = kind === 'render' ? 'rendering' : 'publishing';
      job.lease = crypto.randomUUID();
      job.leaseUntil = now + (kind === 'render' ? 35 : 12) * 60_000;
      this.write(job);
      return job;
    });
  }
  importDraft(id,input,buffer) {
    return this.ctx.storage.transactionSync(() => {
      const existing=this.get(id);
      if (existing) return {id,state:existing.state,schedule:existing.schedule};
      for (let offset=0;offset<buffer.byteLength;offset+=chunkSize) {
        this.sql.exec("INSERT INTO chunks(id,seq,data) VALUES(?,?,?)", id, offset/chunkSize, buffer.slice(offset,offset+chunkSize));
      }
      const job={...input,id,media:id,state:'review',created:Date.now()};
      this.write(job);
      return {id,state:job.state,schedule:job.schedule};
    });
  }
  importedLibrary() {
    return this.sql.exec("SELECT value FROM library_imports ORDER BY rowid DESC").toArray().map(row=>JSON.parse(row.value));
  }
  importLibrary(id, metadata, buffer) {
    return this.ctx.storage.transactionSync(() => {
      if (this.sql.exec("SELECT id FROM library_imports WHERE id = ?",id).toArray().length) return false;
      for (let offset=0;offset<buffer.byteLength;offset+=chunkSize) {
        this.sql.exec("INSERT INTO chunks(id,seq,data) VALUES(?,?,?)",id,offset/chunkSize,buffer.slice(offset,offset+chunkSize));
      }
      this.sql.exec("INSERT INTO library_imports(id,value) VALUES(?,?)",id,JSON.stringify({...metadata,id}));
      return true;
    });
  }
  libraryItem(id) {
    return JSON.parse(this.sql.exec("SELECT value FROM library_imports WHERE id = ?",id).toArray()[0]?.value ?? 'null');
  }
  replaceLibrary(id, revision, buffer, variant = null, metadata = {}) {
    return this.ctx.storage.transactionSync(() => {
      const item=this.libraryItem(id);
      if (!item || (item.revision ?? 0)!==revision) return false;
      const locked=this.sql.exec("SELECT id FROM production WHERE json_extract(value,'$.media')=? AND json_extract(value,'$.state') IN ('approved','publishing') LIMIT 1",id).toArray();
      if (locked.length) return false;
      this.sql.exec("DELETE FROM chunks WHERE id = ?",id);
      for (let offset=0;offset<buffer.byteLength;offset+=chunkSize) {
        this.sql.exec("INSERT INTO chunks(id,seq,data) VALUES(?,?,?)",id,offset/chunkSize,buffer.slice(offset,offset+chunkSize));
      }
      this.sql.exec("UPDATE library_imports SET value=? WHERE id=?",JSON.stringify({...item,...metadata,revision:revision+1,variant}),id);
      return true;
    });
  }
  replaceReviewDraft(id, expectedRevision, buffer) {
    return this.ctx.storage.transactionSync(() => {
      const job=this.get(id);
      if (job?.state!=='review' || job.media!==id || (job.revision ?? 0)!==expectedRevision) return false;
      this.sql.exec("DELETE FROM chunks WHERE id = ?",id);
      for (let offset=0;offset<buffer.byteLength;offset+=chunkSize) {
        this.sql.exec("INSERT INTO chunks(id,seq,data) VALUES(?,?,?)",id,offset/chunkSize,buffer.slice(offset,offset+chunkSize));
      }
      job.revision=expectedRevision+1;
      this.write(job);
      return true;
    });
  }
  finishRender(id, lease, buffer) {
    return this.ctx.storage.transactionSync(() => {
      const job = this.get(id);
      if (!job || job.lease !== lease || job.state !== 'rendering' || job.leaseUntil <= Date.now()) return false;
      for (let offset=0;offset<buffer.byteLength;offset+=chunkSize) {
        this.sql.exec("INSERT INTO chunks(id,seq,data) VALUES(?,?,?)", id, offset/chunkSize, buffer.slice(offset,offset+chunkSize));
      }
      job.media = id;
      job.state = 'review';
      this.write(job);
      return true;
    });
  }
  updateJob(id, lease, state, detail) {
    return this.ctx.storage.transactionSync(() => {
      const job = this.get(id);
      if (!job || job.lease !== lease) return false;
      if (job.state === 'rendering' && state === 'render_failed') job.state = state;
      else if (job.state === 'publishing' && ['published','publish_review'].includes(state)) job.state = state;
      else return false;
      job.detail = detail;
      this.write(job);
      return true;
    });
  }
}

const getVault = env => env.DRAFT_VAULT.getByName('private-reels-v1');
export default {
  ...createWorker(getVault),
  async scheduled(_event, env) {
    await getVault(env).armPublication();
  },
};
