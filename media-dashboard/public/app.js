const byId = id => document.getElementById(id);
const form = byId('login-form');
const player = byId('player');
const video = player.querySelector('video');
const reelSchedule = byId('reel-schedule');
const reelScheduleForm = byId('reel-schedule-form');
const notificationsDialog = byId('notifications-dialog');
let latestNotification = 0;
let reels = [];
let reelJobs = [];
let scheduleSignature;
let scheduleRequest = 0;
let queueTimer;
const previewId = new URLSearchParams(location.search).get('preview');
let previewOpened = false;
const scheduleForm = byId('schedule-form');
const scheduleMedia = byId('schedule-media');
const scheduleStatus = byId('schedule-status');
const formatDate = new Intl.DateTimeFormat('id-ID',{dateStyle:'medium',timeStyle:'short',timeZone:'Asia/Jakarta'});
const labels = {
  queued:'Menunggu render',rendering:'Sedang dirender',render_failed:'Render gagal',review:'Siap ditinjau',
  approved:'Dijadwalkan',publishing:'Sedang diproses Instagram',published:'Terbit',
  publish_review:'Perlu pemeriksaan manual',canceled:'Dibatalkan',
};
function showPlayer(reel) {
  byId('player-title').textContent = reel.title;
  video.src = '/api/media/' + reel.id;
  byId('download').href = video.src + '?download=1';
  player.showModal();
}

async function api(path, options) {
  const response = await fetch('/api/' + path, options);
  const body = await response.json();
  if (!response.ok) throw Object.assign(new Error(body.error || 'Terjadi kesalahan.'),{status:response.status});
  return body;
}

function element(tag, text, className) {
  const node = document.createElement(tag);
  if (text) node.textContent = text;
  if (className) node.className = className;
  return node;
}

function showLogin() {
  clearTimeout(queueTimer);
  previewOpened = false;
  scheduleSignature = undefined;
  reelJobs = [];
  scheduleRequest++;
  byId('attention-next').textContent = 'Memuat jadwal…';
  byId('attention-status').textContent = 'Memuat antrean…';
  byId('attention-jobs').replaceChildren();
  byId('attention-latest').textContent = 'Memuat data Instagram…';
  window.clearDashboardAssistant?.();
  byId('dashboard').hidden = true;
  byId('login').hidden = false;
}

function showReels() {
  const items = new Map(reels.map(reel=>[reel.id,reel]));
  const linked = new Set();
  for (const job of reelJobs) {
    if (linked.has(job.media)) continue;
    linked.add(job.media);
    const item = items.get(job.media) ?? {id:job.media,title:job.title,type:'Video produksi'};
    items.set(job.media,{...item,jobId:job.id,state:job.state});
  }
  const query = byId('search').value.trim().toLowerCase();
  const filtered = [...items.values()].filter(reel => (reel.title + ' ' + reel.type).toLowerCase().includes(query));
  byId('empty').hidden = filtered.length > 0;
  byId('reels').replaceChildren(...filtered.map(reel => {
    const row = element('article', '', 'reel');
    const icon = element('div', '▶', 'reel-icon');
    icon.setAttribute('aria-hidden', 'true');
    const summary = element('div');
    const details = [reel.type,reel.duration,reel.state ? labels[reel.state] : 'Draf'].filter(Boolean).join(' · ');
    summary.append(element('h3', reel.title), element('small', details));
    const play = element('button', 'Tonton');
    play.type = 'button';
    play.setAttribute('aria-label', 'Tonton ' + reel.title);
    play.addEventListener('click', () => showPlayer(reel));
    const scheduleLabel = reel.jobId ? 'Lihat di Jadwal' : 'Jadwalkan posting';
    const schedule = scheduleButton(scheduleLabel,()=>reel.jobId ? focusScheduledJob(reel.jobId) : openReelSchedule(reel));
    schedule.setAttribute('aria-label',scheduleLabel+' '+reel.title);
    const actions = element('div','','reel-actions');
    actions.append(play,schedule);
    row.append(icon, summary, actions);
    return row;
  }));
}

async function showDashboard() {
  reels = (await api('library')).reels;
  byId('login').hidden = true;
  byId('dashboard').hidden = false;
  updateNavigation();
  byId('draft-count').textContent = reels.length;
  const activity = reels.map(reel => {
    const row = element('li');
    row.append(element('strong', reel.title), element('small', 'Draf siap ditinjau'));
    return row;
  });
  const instagram = element('li');
  instagram.append(element('strong', 'Preflight Instagram berhasil'), element('small', 'Akun @blackintellisense terverifikasi'));
  byId('activity').replaceChildren(...activity, instagram);
  showReels();
  while (scheduleMedia.options.length > 1) scheduleMedia.remove(1);
  for (const reel of reels) scheduleMedia.add(new Option(reel.title,reel.id));
  showSchedule().catch(showScheduleError);
  window.loadInstagramInsights?.();
}

form.addEventListener('submit', async event => {
  event.preventDefault();
  const button = form.querySelector('button');
  button.disabled = true;
  byId('login-error').textContent = '';
  try {
    await api('login', {method:'POST', headers:{'Content-Type':'application/json'}, body:JSON.stringify(Object.fromEntries(new FormData(form)))});
    form.reset();
    await showDashboard();
  } catch (error) { byId('login-error').textContent = error.message; }
  finally { button.disabled = false; }
});

byId('logout').addEventListener('click', async () => {
  try {
    await api('logout', {method:'POST'});
    showLogin();
  } catch { window.location.reload(); }
});
byId('search').addEventListener('input', showReels);
byId('close-player').addEventListener('click', () => player.close());
player.addEventListener('close', () => { video.pause(); video.removeAttribute('src'); video.load(); });
const pages = {ringkasan:'Ringkasan media',performa:'Performa Instagram',reel:'Pustaka Reel',jadwal:'Jadwal tayang',asisten:'Asisten'};
function updateNavigation() {
  const requested = location.hash.slice(1);
  const active = Object.hasOwn(pages,requested) ? requested : 'ringkasan';
  byId('page-heading').textContent = pages[active];
  document.querySelectorAll('[data-panel]').forEach(panel=>{panel.hidden=panel.dataset.panel!==active;});
  if (active==='asisten' && !byId('dashboard').hidden) window.loadDashboardAssistant?.();
  document.querySelectorAll('nav a').forEach(link => {
    if (link.hash === '#'+active) link.setAttribute('aria-current','page');
    else link.removeAttribute('aria-current');
  });
}
window.addEventListener('hashchange',()=>{
  updateNavigation();
  window.scrollTo(0,0);
});
updateNavigation();
showDashboard().catch(showLogin);

function openReelSchedule(reel) {
  reelScheduleForm.reset();
  reelScheduleForm.elements.media.value=reel.id;
  reelScheduleForm.elements.title.value=reel.title;
  reelScheduleForm.elements.caption.value=reel.caption ?? '';
  reelScheduleForm.elements.schedule.min=new Date(Date.now()+7*3600000+60_000).toISOString().slice(0,16);
  byId('reel-schedule-title').textContent=reel.title;
  byId('reel-schedule-error').hidden=true;
  reelSchedule.showModal();
  reelScheduleForm.elements.schedule.focus();
}

byId('close-reel-schedule').addEventListener('click',()=>reelSchedule.close());
reelScheduleForm.addEventListener('submit',async event=>{
  event.preventDefault();
  const save=reelScheduleForm.querySelector('button[type="submit"]');
  const error=byId('reel-schedule-error');
  error.hidden=true;
  save.disabled=true;
  try {
    await api('schedule',{method:'POST',headers:{'Content-Type':'application/json'},
      body:JSON.stringify(Object.fromEntries(new FormData(reelScheduleForm)))});
    reelSchedule.close();
    history.pushState(null,'','#jadwal');
    updateNavigation();
    window.scrollTo(0,0);
    scheduleStatus.textContent='Jadwal disimpan. Tinjau lalu setujui publikasi di antrean.';
    showSchedule().catch(failure=>{scheduleStatus.textContent=failure.message;});
  } catch (failure) {
    error.textContent=failure.message;
    error.hidden=false;
  } finally {
    save.disabled=false;
  }
});

function scheduleButton(label, onclick) {
  const button = element('button',label,'plain-button');
  button.type = 'button';
  button.addEventListener('click',onclick);
  return button;
}

async function decision(job, action, body) {
  if (action === 'approve' &&
      !window.confirm('Setujui publikasi “' + job.title + '” ke @blackintellisense pada ' + formatDate.format(job.schedule) + ' WIB?')) return;
  try {
    await api('schedule/' + job.id + '/' + action,{method:'POST',...(body ? {headers:{'Content-Type':'application/json'},body:JSON.stringify(body)} : {})});
    scheduleStatus.textContent = action === 'approve' ? 'Reel masuk antrean publikasi.' : 'Antrean diperbarui.';
    await showSchedule();
  } catch (error) {
    scheduleStatus.textContent = error.message;
  }
}

function focusScheduledJob(id) {
  if (location.hash !== '#jadwal') history.pushState(null,'','#jadwal');
  updateNavigation();
  byId('job-'+id)?.focus();
}

function showScheduleError(error) {
  scheduleStatus.textContent=error.message;
  byId('attention-status').textContent='Antrean gagal dimuat. Buka Jadwal untuk memuat ulang.';
}

function renderAttention(jobs) {
  const now = Date.now();
  const upcoming = jobs.filter(job=>job.state==='approved' && job.schedule>now)
    .sort((a,b)=>a.schedule-b.schedule)[0];
  const next = byId('attention-next');
  next.replaceChildren();
  if (upcoming) {
    next.append(scheduleButton(upcoming.title,()=>focusScheduledJob(upcoming.id)),
      element('small',formatDate.format(upcoming.schedule)+' WIB'));
  } else {
    next.textContent='Belum ada Reel yang disetujui untuk slot berikutnya.';
  }
  const actions = jobs.flatMap(job=>{
    let action;
    if (job.state==='render_failed') action='Render gagal';
    else if (job.state==='publish_review') action='Periksa publikasi';
    else if (job.state==='review') action=job.schedule>now?'Tinjau dan setujui draf':'Ubah jadwal draf';
    return action ? [{job,action}] : [];
  }).sort((a,b)=>a.job.schedule-b.job.schedule);
  const status = byId('attention-status');
  status.textContent=actions.length ? actions.length+' Reel perlu ditangani.' : 'Tidak ada Reel yang perlu ditangani.';
  byId('attention-jobs').replaceChildren(...actions.slice(0,4).map(({job,action})=>{
    const row = element('li');
    row.append(scheduleButton(job.title,()=>focusScheduledJob(job.id)),element('small',action));
    return row;
  }));
  if (actions.length>4) {
    const more = element('a','Lihat '+(actions.length-4)+' lainnya di Jadwal');
    more.href='#jadwal';
    status.append(' ',more);
  }
}

function scheduleRefresh(delay) {
  clearTimeout(queueTimer);
  queueTimer=setTimeout(async()=>{
    if (byId('dashboard').hidden) return;
    if (document.hidden || player.open || byId('scheduled-jobs').contains(document.activeElement) || byId('attention-jobs').contains(document.activeElement) || byId('attention-next').contains(document.activeElement)) {
      scheduleRefresh(delay);
      return;
    }
    try { await showSchedule(); }
    catch (error) {
      if (error.status===401) showLogin();
      else { showScheduleError(error); scheduleRefresh(60_000); }
    }
  },delay);
}

async function showSchedule() {
  const requestId=++scheduleRequest;
  const {jobs,notifications} = await api('schedule');
  if (requestId!==scheduleRequest || byId('dashboard').hidden) return;
  if (notifications) showNotifications(notifications);
  const active=jobs.some(job=>['queued','rendering','approved','publishing'].includes(job.state));
  scheduleRefresh(active ? 30_000 : 120_000);
  if (previewId && !previewOpened && !player.open) {
    const preview = jobs.find(job=>job.id===previewId && job.media &&
      ['review','approved','publishing','published','publish_review'].includes(job.state));
    const reel = preview ? {title:preview.title,id:preview.media} : reels.find(item=>item.id===previewId);
    if (reel) {
      previewOpened = true;
      showPlayer(reel);
    }
  }
  const signature=JSON.stringify(jobs.map(job=>[job.id,job.title,job.state,job.schedule,job.detail,job.media,job.missedSchedule,job.schedule>Date.now()]));
  if (signature===scheduleSignature) {
    if (byId('attention-status').textContent.startsWith('Antrean gagal')) renderAttention(jobs);
    return;
  }
  scheduleSignature=signature;
  reelJobs=jobs.filter(job=>job.media && ['review','approved','publishing','published','publish_review'].includes(job.state))
    .sort((a,b)=>b.schedule-a.schedule);
  showReels();
  renderAttention(jobs);
  byId('published-count').textContent = jobs.filter(job=>job.state==='published').length;
  window.renderProductionCalendar?.(jobs);
  const list = byId('scheduled-jobs');
  list.replaceChildren();
  if (!jobs.length) list.append(element('p','Belum ada jadwal produksi.','empty-schedule'));
  for (const job of jobs) {
    const card = element('article','','scheduled-job');
    card.id = 'job-' + job.id;
    card.tabIndex = -1;
    const header = element('div','','scheduled-heading');
    header.append(element('strong',job.title),element('span',labels[job.state] ?? job.state,'job-state'));
    card.append(header,element('small',formatDate.format(job.schedule)+' WIB'));
    if (job.detail && ['render_failed','publish_review'].includes(job.state)) card.append(element('small',job.detail,'job-note'));
    if (job.state === 'review' && job.schedule <= Date.now()) card.append(element('small','Jadwal terlewat. Ganti tanggal sebelum menyetujui publikasi.','job-note'));
    const actions = element('div','','job-actions');
    if (job.media && ['review','approved','published','publish_review'].includes(job.state)) {
      actions.append(scheduleButton('Tonton draf',()=>showPlayer({title:job.title,id:job.media})));
    }
    if (job.state==='review' && job.schedule>Date.now()) actions.append(scheduleButton('Setujui publikasi',()=>decision(job,'approve')));
    if (['queued','review','approved'].includes(job.state)) actions.append(scheduleButton('Batalkan',()=>decision(job,'cancel')));
    if (job.state==='render_failed') actions.append(scheduleButton('Ulangi render',()=>decision(job,'retry')));
    if (['queued','review','approved','render_failed'].includes(job.state) || job.missedSchedule) {
      actions.append(scheduleButton('Ubah jadwal',()=>{
        const editor=element('div','','job-actions');
        const field=document.createElement('input');
        field.type='datetime-local';
        field.value=new Date(job.schedule+7*3600000).toISOString().slice(0,16);
        field.setAttribute('aria-label','Jadwal baru (WIB)');
        editor.append(field,scheduleButton('Simpan jadwal',()=>decision(job,'reschedule',{schedule:field.value})));
        actions.replaceWith(editor);
        field.focus();
      }));
    }
    card.append(actions);
    list.append(card);
  }
}

scheduleMedia.addEventListener('change', () => {
  const useDraft = Boolean(scheduleMedia.value);
  byId('script-field').hidden=useDraft;
  scheduleForm.elements.script.required=!useDraft;
  byId('submit-schedule').textContent=useDraft?'Simpan untuk tinjauan':'Minta render';
});
byId('refresh-schedule').addEventListener('click',()=>showSchedule().catch(error=>{scheduleStatus.textContent=error.message;}));
scheduleForm.addEventListener('submit', async event=>{
  event.preventDefault();
  const button=byId('submit-schedule');
  button.disabled=true;
  try {
    await api('schedule',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(Object.fromEntries(new FormData(scheduleForm)))});
    scheduleStatus.textContent=scheduleMedia.value?'Jadwal disimpan. Tinjau sebelum menyetujui publikasi.':'Permintaan render masuk antrean.';
    scheduleForm.reset();
    scheduleMedia.dispatchEvent(new Event('change'));
    await showSchedule();
  } catch (error) {scheduleStatus.textContent=error.message;}
  finally {button.disabled=false;}
});

const notificationLabels = {
  review:'Menunggu persetujuan',
  approved:'Sudah dijadwalkan',
  published:'Sudah terbit di Instagram',
  publish_review:'Publikasi perlu diperiksa',
};

function showNotifications({items,unread}) {
  const count=byId('notification-count');
  count.hidden=!unread;
  count.textContent=unread ? String(unread) : '';
  byId('open-notifications').setAttribute('aria-label',unread ? 'Notifikasi, '+unread+' belum dibaca' : 'Notifikasi');
  latestNotification=items[0]?.id ?? 0;
  byId('read-notifications').disabled=!unread;
  if (!notificationsDialog.open) return;
  byId('notifications-status').textContent=items.length ? '' : 'Belum ada notifikasi.';
  byId('notifications-list').replaceChildren(...items.map(item=>{
    const row=element('li','','notification-item');
    row.classList.toggle('unread',!item.seen);
    const link=element('button',item.title,'notification-link');
    link.type='button';
    link.addEventListener('click',()=>{
      notificationsDialog.close();
      focusScheduledJob(item.jobId);
    });
    row.append(element('strong',notificationLabels[item.state] ?? item.state),link,
      element('small',(item.state==='approved'?'Tayang '+formatDate.format(item.scheduled):formatDate.format(item.created))+' WIB'));
    return row;
  }));
}

byId('open-notifications').addEventListener('click',async()=>{
  notificationsDialog.showModal();
  byId('notifications-status').textContent='Memuat…';
  try { showNotifications(await api('notifications')); }
  catch (error) { byId('notifications-status').textContent=error.message; }
});
byId('close-notifications').addEventListener('click',()=>notificationsDialog.close());
byId('read-notifications').addEventListener('click',async()=>{
  if (!latestNotification) return;
  try {
    showNotifications(await api('notifications/read',{method:'POST',headers:{'Content-Type':'application/json'},
      body:JSON.stringify({upTo:latestNotification})}));
  } catch (error) { byId('notifications-status').textContent=error.message; }
});
