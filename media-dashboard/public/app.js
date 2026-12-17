const byId = id => document.getElementById(id);
const form = byId('login-form');
const player = byId('player');
const video = player.querySelector('video');
let reels = [];

async function api(path, options) {
  const response = await fetch('/api/' + path, options);
  const body = await response.json();
  if (!response.ok) throw new Error(body.error || 'Terjadi kesalahan.');
  return body;
}

function element(tag, text, className) {
  const node = document.createElement(tag);
  if (text) node.textContent = text;
  if (className) node.className = className;
  return node;
}

function showLogin() {
  byId('dashboard').hidden = true;
  byId('login').hidden = false;
}

function showReels() {
  const query = byId('search').value.trim().toLowerCase();
  const filtered = reels.filter(reel => (reel.title + ' ' + reel.type).toLowerCase().includes(query));
  byId('empty').hidden = filtered.length > 0;
  byId('reels').replaceChildren(...filtered.map(reel => {
    const row = element('article', '', 'reel');
    const icon = element('div', '▶', 'reel-icon');
    icon.setAttribute('aria-hidden', 'true');
    const summary = element('div');
    summary.append(element('h3', reel.title), element('small', reel.type + ' · ' + reel.duration + ' · Draf'));
    const play = element('button', 'Tonton');
    play.type = 'button';
    play.setAttribute('aria-label', 'Tonton ' + reel.title);
    play.addEventListener('click', () => {
      byId('player-title').textContent = reel.title;
      video.src = '/api/media/' + reel.id;
      byId('download').href = video.src + '?download=1';
      player.showModal();
    });
    row.append(icon, summary, play);
    return row;
  }));
}

async function showDashboard() {
  reels = (await api('library')).reels;
  byId('login').hidden = true;
  byId('dashboard').hidden = false;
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
function updateNavigation() {
  document.querySelectorAll('nav a').forEach(link => {
    if (link.hash === (location.hash || '#ringkasan')) link.setAttribute('aria-current', 'page');
    else link.removeAttribute('aria-current');
  });
}
window.addEventListener('hashchange', updateNavigation);
updateNavigation();
showDashboard().catch(showLogin);
