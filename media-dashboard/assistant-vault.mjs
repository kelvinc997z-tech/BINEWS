import {DurableObject} from 'cloudflare:workers';

export class AssistantVault extends DurableObject {
  constructor(ctx, env) {
    super(ctx, env);
    this.sql=ctx.storage.sql;
    this.sql.exec("CREATE TABLE IF NOT EXISTS assistant_control (key TEXT PRIMARY KEY, value TEXT NOT NULL)");
    this.sql.exec("CREATE TABLE IF NOT EXISTS assistant_messages (id INTEGER PRIMARY KEY, role TEXT NOT NULL, text TEXT NOT NULL, created INTEGER NOT NULL)");
    this.sql.exec("CREATE TABLE IF NOT EXISTS assistant_requests (id TEXT PRIMARY KEY, text TEXT NOT NULL, status TEXT NOT NULL, reply TEXT, created INTEGER NOT NULL, updated INTEGER NOT NULL)");
  }
  assistantMessages(limit = 50) {
    return this.sql.exec("SELECT id,role,text,created FROM assistant_messages ORDER BY id DESC LIMIT ?",limit).toArray().reverse();
  }
  beginAssistantMessage(text) {
    return this.ctx.storage.transactionSync(() => {
      const now=Date.now();
      const usage=this.sql.exec("SELECT count(*) AS used FROM assistant_messages WHERE role='user' AND created>?",now-86400000).one().used;
      if (usage>=20) return {error:'Batas chat 20 pertanyaan dalam 24 jam tercapai.',status:429};
      const lock=Number(this.sql.exec("SELECT value FROM assistant_control WHERE key='assistant-lock'").toArray()[0]?.value ?? 0);
      if (lock>now) return {error:'Jawaban sebelumnya masih diproses.',status:409};
      const lease=now+90_000;
      this.sql.exec("INSERT INTO assistant_control(key,value) VALUES ('assistant-lock',?) ON CONFLICT(key) DO UPDATE SET value=excluded.value",String(lease));
      this.sql.exec("INSERT INTO assistant_messages(role,text,created) VALUES ('user',?,?)",text,now);
      return {lease,history:this.assistantMessages(7).filter(row=>row.role==='user'||row.role==='assistant')};
    });
  }
  finishAssistantMessage(lease, reply, failed) {
    this.ctx.storage.transactionSync(() => {
      const lock=Number(this.sql.exec("SELECT value FROM assistant_control WHERE key='assistant-lock'").toArray()[0]?.value ?? 0);
      if (lock!==lease) return;
      this.sql.exec("INSERT INTO assistant_messages(role,text,created) VALUES (?,?,?)",failed?'error':'assistant',reply,Date.now());
      this.sql.exec("DELETE FROM assistant_control WHERE key='assistant-lock'");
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
}

export class DrackAssistantVault extends AssistantVault {}
