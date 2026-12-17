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
async function sign(value, key) {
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
    const vault = getVault(env);
    if (url.pathname==='/api/library' && request.method==='GET') {
      const available = new Set(await vault.list());
      return json({reels: library.filter(item => available.has(item.id))});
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
