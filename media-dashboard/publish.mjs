import {sign} from './application.mjs';

const accountId = '17841449180307853';
const graph = 'https://graph.facebook.com/v23.0/';

export async function publishReel(job, env) {
  const token = env.INSTAGRAM_ACCESS_TOKEN?.trim();
  if (!token) throw new Error('Secret Instagram belum tersedia.');
  async function instagram(path, params, stage, method = 'GET') {
    const url = new URL(path, graph);
    const fields = new URLSearchParams(params);
    if (method === 'GET') url.search = fields;
    const response = await fetch(url, {
      method,
      headers: {Authorization: 'Bearer ' + token},
      body: method === 'POST' ? fields : undefined,
      signal: AbortSignal.timeout(20_000),
    });
    if (!response.ok) throw new Error(stage + ': HTTP ' + response.status);
    return response.json();
  }

  const account = await instagram(accountId,{fields:'id,username'},'Cek akun Instagram');
  if (account.id !== accountId || account.username?.toLowerCase() !== 'blackintellisense') {
    throw new Error('Akun Instagram tidak cocok dengan Black IntelliSense.');
  }
  const ticket = await sign('publish:'+job.id+':'+job.lease,env.SESSION_KEY);
  const videoUrl = new URL('/api/instagram-media/'+job.id,'https://media.blackintellisense.cloud');
  videoUrl.searchParams.set('ticket',ticket);
  const container = await instagram(accountId+'/media',{
    media_type:'REELS',video_url:videoUrl.href,caption:job.caption,
  },'Buat kontainer Reel','POST');
  if (!/^\d+$/.test(container.id)) throw new Error('Instagram belum mengonfirmasi kontainer Reel.');

  const deadline = Date.now() + 4 * 60_000;
  while (Date.now() < deadline) {
    const {status_code:status} = await instagram(container.id,{fields:'status_code'},'Cek kontainer Reel');
    if (status === 'FINISHED') {
      const result = await instagram(accountId+'/media_publish',{creation_id:container.id},'Publikasikan Reel','POST');
      if (!/^\d+$/.test(result.id)) throw new Error('Instagram belum mengonfirmasi publikasi.');
      return String(result.id);
    }
    if (['ERROR','EXPIRED','PUBLISHED'].includes(status)) {
      throw new Error('Kontainer Instagram perlu diperiksa: '+status);
    }
    await new Promise(resolve => setTimeout(resolve,10_000));
  }
  throw new Error('Instagram belum selesai memproses kontainer Reel.');
}
