import {allowedRunner, jobInput, scheduleTime} from './production.mjs';
import {answerDashboard, boundedText, dashboardContext, requestStates} from './assistant.mjs';

const encoder = new TextEncoder();
const cookieName = 'bi_session';
const library = [
  {id:'otc', title:'Crypto OTC', type:'Explainer', duration:'00:23', description:'Kuotasi, eksekusi, dan risiko transaksi OTC.'},
  {id:'intro', title:'Black IntelliSense.', type:'Identitas merek', duration:'00:07', description:'Intro vertikal Black IntelliSense.'},
];

const hex = buffer => Array.from(new Uint8Array(buffer), byte => byte.toString(16).padStart(2,'0')).join('');
function same(left, right) {
  if (left.length !== right.length) return false;
  let diff = 0;
  for (let i = 0; i < left.length; i++) diff |= left.charCodeAt(i) ^ right.charCodeAt(i);
  return diff === 0;
}
export async function sign(value, key) {
  const secret = await crypto.subtle.importKey('raw', encoder.encode(key), {name:'HMAC',hash:'SHA-256'}, false, ['sign']);
  return hex(await crypto.subtle.sign('HMAC', secret, encoder.encode(value)));
}
async function signedIn(request, env) {
  const cookie = request.headers.get('Cookie')?.match(/(?:^|;\s*)bi_session=([^;]+)/)?.[1];
  if (!cookie) return false;
  const [expiry, nonce, signature] = cookie.split('.');
  if (!/^\d{10}$/.test(expiry ?? '') || Number(expiry) <= Date.now()/1000 || !/^[a-f0-9-]{36}$/.test(nonce ?? '') || !/^[a-f0-9]{64}$/.test(signature ?? '')) return false;
  return same(signature, await sign(expiry+'.'+nonce, env.SESSION_KEY));
}
const cookie = (value, age, secure) => cookieName+'='+value+'; Path=/; HttpOnly; SameSite=Strict; Max-Age='+age+(secure?'; Secure':'');
const json = (data, status=200, headers={}) => Response.json(data, {status, headers:{'Cache-Control':'no-store',...headers}});
function video(request, item, buffer, download) {
  const data = new Uint8Array(buffer);
  const headers = new Headers({'Content-Type':'video/mp4','Accept-Ranges':'bytes','Cache-Control':'private, no-store'});
  if (download) headers.set('Content-Disposition','attachment; filename="black-intellisense-'+item.id+'.mp4"');
  const range = request.headers.get('Range');
  let start=0, end=data.length-1;
  if (range) {
    const bounds = /^bytes=(\d*)-(\d*)$/.exec(range);
    if (bounds?.[1]) {
      start = Number(bounds[1]);
      if (bounds[2]) end = Math.min(end, Number(bounds[2]));
    } else if (bounds?.[2]) start = Math.max(0, data.length-Number(bounds[2]));
    if (!bounds || (!bounds[1] && !bounds[2]) || start>end || start>=data.length) {
      headers.set('Content-Range','bytes */'+data.length);
      return new Response(null,{status:416,headers});
    }
    headers.set('Content-Range',`bytes ${start}-${end}/${data.length}`);
  }
  headers.set('Content-Length', String(end-start+1));
  return new Response(request.method==='HEAD'?null:data.slice(start,end+1),{status:range?206:200,headers});
}
export const createWorker = getVault => {
 return {
  async fetch(request, env) {
    const url = new URL(request.url);
    if (!url.pathname.startsWith('/api/')) return env.ASSETS.fetch(request);
    if (!env.ADMIN_PASSWORD || !env.SESSION_KEY || env.SESSION_KEY.length < 32) return json({error:'Login belum dikonfigurasi.'},503);
    const vault = getVault(env);
    const automatic = url.pathname.startsWith('/api/production/');
    if (automatic) {
      if (!await allowedRunner(request)) return json({error:'Runner tidak diizinkan.'},401);
      if (url.pathname==='/api/production/assistant-check' && request.method==='GET') {
        if (!env.AI) return json({ready:false},503);
        try {
          await answerDashboard(env.AI,[{role:'user',text:'Balas dengan satu kata: siap.'}],{});
          return json({ready:true});
        } catch { return json({ready:false},503); }
      }
      if (url.pathname==='/api/production/slot-status' && request.method==='GET') {
        const raw=url.searchParams.get('at') ?? '';
        const timestamp=Number(raw);
        if (!/^\d{13}$/.test(raw) || !Number.isSafeInteger(timestamp)) return json({error:'Slot tidak valid.'},400);
        return json({counts:await vault.slotStatus(timestamp)});
      }

      const revisionDraft = {
        '/api/production/otc45-cta':'45b1c9e6-06e4-4233-8a96-fa4f8ce5c540',
        '/api/production/otc-quote-outro':'82833115-1c18-4590-ad21-9e86eec9b232',
      }[url.pathname];
      if (revisionDraft && ['GET','PUT'].includes(request.method)) {
        const id=revisionDraft;
        const job=await vault.get(id);
        if (job?.state!=='review' || job.media!==id) return json({error:'Draf harus berstatus tinjauan.'},409);
        if (request.method==='GET') {
          const buffer=await vault.read(id);
          if (!buffer) return json({error:'Video draf tidak tersedia.'},404);
          const response=video(request,{id},buffer,false);
          response.headers.set('X-Draft-Revision',String(job.revision ?? 0));
          return response;
        }
        const size=Number(request.headers.get('Content-Length'));
        const revision=request.headers.get('X-Draft-Revision');
        if (!revision || !/^\d+$/.test(revision) || !Number.isSafeInteger(size) || size<12 ||
            size>18_000_000 || request.headers.get('Content-Type')!=='video/mp4') return json({error:'Versi MP4 tidak valid.'},400);
        const buffer=await request.arrayBuffer();
        if (buffer.byteLength!==size || new TextDecoder().decode(buffer.slice(4,8))!=='ftyp') return json({error:'Format MP4 tidak valid.'},400);
        const updated=await vault.replaceReviewDraft(id,Number(revision),buffer);
        return json({updated},updated?200:409);
      }
      const libraryImport = /^\/api\/production\/library\/([a-f0-9-]{36})$/.exec(url.pathname);
      if (libraryImport && ['GET','HEAD'].includes(request.method)) {
        const id=libraryImport[1];
        if (!url.searchParams.has('media')) return json({exists:(await vault.list()).includes(id)});
        const item=await vault.libraryItem(id);
        const data=item && await vault.read(id);
        if (!data) return json({error:'Draf tidak tersedia.'},404);
        const response=video(request,{id},data,false);
        response.headers.set('X-Draft-Revision',String(item.revision ?? 0));
        if (item.variant) response.headers.set('X-Draft-Variant',item.variant);
        return response;
      }
      if (libraryImport && request.method==='PUT' && request.headers.has('X-Draft-Revision')) {
        const revision=request.headers.get('X-Draft-Revision');
        const size=Number(request.headers.get('Content-Length'));
        if (!/^\d+$/.test(revision) || !Number.isSafeInteger(size) || size<12 || size>18_000_000 ||
            request.headers.get('Content-Type')!=='video/mp4') return json({error:'Versi MP4 tidak valid.'},400);
        const buffer=await request.arrayBuffer();
        if (buffer.byteLength!==size || new TextDecoder().decode(buffer.slice(4,8))!=='ftyp') return json({error:'Format MP4 tidak valid.'},400);
        const variant=request.headers.get('X-Draft-Variant');
        if (variant && !/^[a-z0-9-]{1,40}$/.test(variant)) return json({error:'Versi draf tidak valid.'},400);
        const raw=request.headers.get('X-Draft-Metadata');
        let metadata;
        if (raw !== null) {
          try { metadata=JSON.parse(raw); } catch { return json({error:'Metadata draf tidak valid.'},400); }
          if (raw.length>3000 || typeof metadata?.title!=='string' || !metadata.title.trim() ||
              metadata.title.length>100 || typeof metadata.caption!=='string' || metadata.caption.length>2000)
            return json({error:'Metadata draf tidak valid.'},400);
          metadata={title:metadata.title.trim(),caption:metadata.caption.trim()};
        }
        const updated=await vault.replaceLibrary(libraryImport[1],Number(revision),buffer,variant,metadata);
        return json({updated},updated?200:409);
      }
      if (libraryImport && request.method==='PUT') {
        const raw=request.headers.get('X-Draft-Metadata') ?? '';
        let metadata;
        try { metadata=JSON.parse(raw); } catch { return json({error:'Metadata draf tidak valid.'},400); }
        const size=Number(request.headers.get('Content-Length'));
        if (raw.length>3000 || typeof metadata?.title!=='string' || !metadata.title.trim() ||
            metadata.title.length>100 || !/^\d{2}:\d{2}$/.test(metadata.duration ?? '') ||
            !Number.isSafeInteger(size) || size<12 || size>18_000_000 ||
            request.headers.get('Content-Type')!=='video/mp4') return json({error:'Draf MP4 tidak valid.'},400);
        const data=await request.arrayBuffer();
        if (data.byteLength!==size || new TextDecoder().decode(data.slice(4,8))!=='ftyp') return json({error:'Format MP4 tidak valid.'},400);
        const saved=await vault.importLibrary(libraryImport[1],{title:metadata.title.trim(),duration:metadata.duration,type:metadata.type==='Edukasi'?'Edukasi':'Identitas merek',
          caption:typeof metadata.caption==='string'?metadata.caption.trim().slice(0,2000):''},data);
        return json({saved},saved?201:409);
      }
      const draftImport = /^\/api\/production\/import\/([a-f0-9-]{36})$/.exec(url.pathname);
      if (draftImport && request.method === 'GET') {
        const existing = await vault.get(draftImport[1]);
        return json({exists:Boolean(existing)});
      }
      if (draftImport && request.method === 'PUT') {
        const raw = request.headers.get('X-Draft-Metadata') ?? '';
        if (!raw || raw.length>7000) return json({error:'Metadata draf tidak valid.'},400);
        let value;
        try { value=JSON.parse(raw); } catch { return json({error:'Metadata draf tidak valid.'},400); }
        const input=jobInput(value,[]);
        const size=Number(request.headers.get('Content-Length'));
        if (!input || !Number.isSafeInteger(size) || size<12 || size>18_000_000 ||
            request.headers.get('Content-Type') !== 'video/mp4') return json({error:'Draf atau jadwal tidak valid.'},400);
        const buffer=await request.arrayBuffer();
        if (buffer.byteLength!==size || new TextDecoder().decode(buffer.slice(4,8))!=='ftyp') return json({error:'Format MP4 tidak valid.'},400);
        return json({job:await vault.importDraft(draftImport[1],input,buffer)},201);
      }

      if (url.pathname === '/api/production/quota' && request.method === 'POST') {
        const value = await request.json().catch(()=>null);
        if (value?.action === 'check') {
          const quota = await vault.quota();
          return json({refresh:!quota || Date.now()-quota.checkedAt>=3600000});
        }
        if (value?.action === 'unavailable') {
          await vault.saveQuota(null);
          return json({ok:true});
        }
        const count = number => Number.isSafeInteger(number) && number>=0;
        const resetAt = value?.resetAt ?? null;
        if (value?.action !== 'save' || !count(value.used) || !count(value.limit) ||
            (resetAt !== null && (!count(resetAt) || resetAt<1_000_000_000_000 || resetAt>8_640_000_000_000_000))) {
          return json({error:'Data kuota tidak valid.'},400);
        }
        await vault.saveQuota({used:value.used,limit:value.limit,resetAt});
        return json({ok:true});
      }
      if (url.pathname === '/api/production/insights' && request.method === 'POST') {
        const data = await request.json().catch(()=>null);
        if (!data) return json({error:'Permintaan tidak valid.'},400);
        const snapshot = await vault.latestInsights();
        if (data.action === 'check') return json({refresh:!snapshot || Date.now()-snapshot.at>=3600000});
        if (data.action !== 'save' || typeof data.username !== 'string' || data.username.toLowerCase() !== 'blackintellisense' ||
            !Array.isArray(data.posts) || data.posts.length > 12) return json({error:'Snapshot Instagram tidak valid.'},400);
        const count = value => Number.isSafeInteger(value) && value>=0 ? value : null;
        const safeUrl = (value, domains) => {
          try {
            const parsed = new URL(value);
            return parsed.protocol==='https:' && domains.some(domain=>parsed.hostname===domain||parsed.hostname.endsWith('.'+domain)) ? parsed.href : null;
          } catch { return null; }
        };
        const posts = data.posts.filter(post=>post && typeof post.id==='string' && /^\d+$/.test(post.id)).map(post=>({
          id:post.id, title:String(post.title ?? '').slice(0,110), published:Number(post.published)||0,
          views:count(post.views),
          metrics:Object.fromEntries(['reach','likes','comments','saved','shares','total_interactions']
            .map(key=>[key,count(post.metrics?.[key])])),
          permalink:safeUrl(post.permalink,['instagram.com']),
          thumbnail:safeUrl(post.thumbnail,['cdninstagram.com','fbcdn.net']),
        }));
        const audience = data.audience;
        const counts = Object.fromEntries(['followers','non_followers','unknown'].flatMap(key=>{
          const value = count(audience?.counts?.[key]);
          return value===null ? [] : [[key,value]];
        }));
        const validAudience = ['reach','views'].includes(audience?.metric) &&
          Number.isSafeInteger(audience?.since) && Number.isSafeInteger(audience?.until) &&
          audience.since>0 && audience.until>audience.since && audience.until<=Date.now()+60000 &&
          ('followers' in counts || 'non_followers' in counts);
        const breakdown = validAudience ? {metric:audience.metric,since:audience.since,until:audience.until,counts} : null;
        await vault.saveInsights({at:Date.now(),followers:count(data.followers),posts,audience:breakdown});
        return json({ok:true});
      }
      if (url.pathname === '/api/production/claim'  && request.method === 'POST') {
        const kind = url.searchParams.get('kind');
        if (kind !== 'render') return json({error:'Jenis pekerjaan tidak valid.'},400);
        const job = await vault.claim(kind);
        return json({job});
      }
      const match = /^\/api\/production\/([a-f0-9-]{36})$/.exec(url.pathname);
      if (match && request.method === 'PUT') {
        const size = Number(request.headers.get('Content-Length'));
        if (!Number.isSafeInteger(size) || size < 12 || size > 18_000_000 ||
            request.headers.get('Content-Type') !== 'video/mp4') return json({error:'MP4 tidak valid atau terlalu besar.'},400);
        const buffer = await request.arrayBuffer();
        if (buffer.byteLength !== size || new TextDecoder().decode(buffer.slice(4,8)) !== 'ftyp') return json({error:'Format MP4 tidak valid.'},400);
        const saved = await vault.finishRender(match[1],request.headers.get('X-Job-Lease'),buffer);
        return json({ok:saved},saved?200:409);
      }
      if (match && request.method === 'POST') {
        const value = await request.json().catch(() => null);
        if (!value || typeof value.detail !== 'string' || value.detail.length > 300) return json({error:'Status tidak valid.'},400);
        const saved = await vault.updateJob(match[1],request.headers.get('X-Job-Lease'),value.state,value.detail);
        return json({ok:saved},saved?200:409);
      }
      return json({error:'Pekerjaan tidak ditemukan.'},404);
    }
    const delivery = /^\/api\/instagram-media\/([a-f0-9-]{36})$/.exec(url.pathname);
    if (delivery && ['GET','HEAD'].includes(request.method)) {
      const job = await vault.get(delivery[1]);
      const ticket = url.searchParams.get('ticket') ?? '';
      if (!job || job.state !== 'publishing' || job.leaseUntil < Date.now() || !/^[a-f0-9]{64}$/.test(ticket) ||
          !same(ticket,await sign('publish:'+job.id+':'+job.lease,env.SESSION_KEY))) return json({error:'Akses media tidak berlaku.'},404);
      const buffer = await vault.read(job.media);
      return buffer ? video(request,{id:job.id},buffer,false) : json({error:'Draf tidak tersedia.'},404);
    }
    if (['POST','PUT'].includes(request.method) && request.headers.get('Origin') !== url.origin) return json({error:'Permintaan tidak valid.'},403);
    if (url.pathname === '/api/login' && request.method === 'POST') {
      if (Number(request.headers.get('Content-Length') || 0)>4096) return json({error:'Permintaan terlalu besar.'},413);
      const raw = await request.text();
      if (raw.length>4096) return json({error:'Permintaan terlalu besar.'},413);
      let value;
      try { value=JSON.parse(raw); } catch { return json({error:'Permintaan tidak valid.'},400); }
      if (typeof value?.password !== 'string' || value.username !== (env.ADMIN_USERNAME || 'admin')) return json({error:'Username atau kata sandi salah.'},401);
      const digest = async text => hex(await crypto.subtle.digest('SHA-256',encoder.encode(text)));
      if (!same(await digest(value.password),await digest(env.ADMIN_PASSWORD))) return json({error:'Username atau kata sandi salah.'},401);
      const age=3600*8;
      const valueToSign=Math.floor(Date.now()/1000+age)+'.'+crypto.randomUUID();
      return json({ok:true},200,{'Set-Cookie':cookie(valueToSign+'.'+await sign(valueToSign,env.SESSION_KEY),age,url.protocol==='https:')});
    }
    if (url.pathname==='/api/logout' && request.method==='POST') return json({ok:true},200,{'Set-Cookie':cookie('',0,url.protocol==='https:')});
    if (!await signedIn(request,env)) return json({error:'Silakan masuk.'},401);
    if (url.pathname==='/api/assistant' && request.method==='GET') {
      const [messages,items]=await Promise.all([vault.assistantMessages(),vault.assistantRequests()]);
      return json({messages,items,enabled:Boolean(env.AI)});
    }
    if (['/api/assistant/chat','/api/assistant/requests'].includes(url.pathname) && request.method==='POST') {
      const raw=await request.text();
      let input;
      try { input=raw.length<=8000 && JSON.parse(raw); } catch {}
      const message=boundedText(input?.text);
      if (!message) return json({error:'Tulis pesan, maksimal 1.800 karakter.'},400);
      if (url.pathname.endsWith('/requests')) return json({item:await vault.addAssistantRequest(message)},201);
      if (!env.AI) return json({error:'Chat AI belum terhubung.'},503);
      const turn=await vault.beginAssistantMessage(message);
      if (turn.error) return json({error:turn.error},turn.status);
      let reply, failed=false;
      try {
        reply=await answerDashboard(env.AI,turn.history,await dashboardContext(vault));
      } catch {
        failed=true;
        reply='AI belum bisa menjawab. Coba lagi nanti.';
      }
      const messages=await vault.finishAssistantMessage(turn.lease,reply,failed);
      return json({messages});
    }
    const requestUpdate=/^\/api\/assistant\/requests\/([a-f0-9-]{36})$/.exec(url.pathname);
    if (requestUpdate && request.method==='POST') {
      const raw=await request.text();
      let input;
      try { input=raw.length<=8000 && JSON.parse(raw); } catch {}
      const reply=boundedText(input?.reply,3500);
      if (!reply || !requestStates.includes(input?.status)) return json({error:'Status atau balasan tidak valid.'},400);
      const updated=await vault.replyAssistantRequest(requestUpdate[1],input.status,reply);
      return updated ? json({updated}) : json({error:'Permintaan tidak ditemukan.'},404);
    }
    if (url.pathname === '/api/insights' && request.method === 'GET') {
      const [history, quota] = await Promise.all([vault.insightsHistory(),vault.quota()]);
      return json({history,quota});
    }
    if (url.pathname === '/api/notifications' && request.method === 'GET') return json(await vault.notifications());
    if (url.pathname === '/api/notifications/read' && request.method === 'POST') {
      const value=await request.json().catch(()=>null);
      if (!Number.isSafeInteger(value?.upTo) || value.upTo<=0) return json({error:'Notifikasi tidak valid.'},400);
      await vault.markNotifications(value.upTo);
      return json(await vault.notifications());
    }
    if (url.pathname === '/api/schedule' && request.method === 'GET') {
      const [queue,notifications]=await Promise.all([vault.jobs(),vault.notifications()]);
      const jobs=queue.map(({lease,leaseUntil,...job})=>job);
      return json({jobs,notifications});
    }
    if (url.pathname === '/api/schedule' && request.method === 'POST') {
      const raw = await request.text();
      let value;
      try { value = JSON.parse(raw); } catch { return json({error:'Permintaan tidak valid.'},400); }
      const input = raw.length <= 8000 && jobInput(value,await vault.list());
      if (!input) return json({error:'Periksa judul, naskah, dan tanggal publikasi WIB.'},400);
      return json({job:await vault.add(input)},201);
    }
    const decision = /^\/api\/schedule\/([a-f0-9-]{36})\/(approve|cancel|retry|reschedule)$/.exec(url.pathname);
    if (decision && request.method === 'POST') {
      let timestamp = null;
      if (decision[2] === 'reschedule') {
        const input = await request.json().catch(() => null);
        timestamp = scheduleTime(input?.schedule);
        if (timestamp === null) return json({error:'Masukkan jadwal WIB yang masih akan datang.'},400);
      }
      const changed = await vault.decision(decision[1],decision[2],timestamp);
      return changed ? json({ok:true}) : json({error:'Status atau jadwal sudah berubah. Muat ulang antrean.'},409);
    }
    if (url.pathname==='/api/library' && request.method==='GET') {
      const available = new Set(await vault.list());
      const imported=await vault.importedLibrary();
      return json({reels:[...imported,...library.filter(item => available.has(item.id))]});
    }
    const generated = /^\/api\/media\/([a-f0-9-]{36})$/.exec(url.pathname);
    if (generated && ['GET','HEAD'].includes(request.method)) {
      const buffer = await vault.read(generated[1]);
      return buffer ? video(request,{id:generated[1]},buffer,url.searchParams.has('download')) : json({error:'Draf belum tersedia.'},404);
    }
    const item = library.find(entry=>url.pathname==='/api/media/'+entry.id);
    if (item && request.method === 'PUT') {
      const size = Number(request.headers.get('Content-Length'));
      if (!Number.isSafeInteger(size) || size < 12 || size > 1_800_000 || request.headers.get('Content-Type') !== 'video/mp4') {
        return json({error:'MP4 tidak valid atau terlalu besar.'}, 400);
      }
      const data = await request.arrayBuffer();
      if (data.byteLength !== size || new TextDecoder().decode(data.slice(4, 8)) !== 'ftyp') {
        return json({error:'Format video tidak valid.'}, 400);
      }
      await vault.save(item.id, data);
      return json({ok:true});
    }
    if (item && ['GET','HEAD'].includes(request.method)) {
      const data = await vault.read(item.id);
      return data ? video(request,item,data,url.searchParams.has('download')) : json({error:'Draf belum tersedia.'},404);
    }
    return json({error:'Halaman tidak ditemukan.'},404);
  },
};
};
