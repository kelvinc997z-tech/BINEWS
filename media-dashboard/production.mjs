const issuer = 'https://token.actions.githubusercontent.com';
const audience = 'black-intellisense-media-production';
const repository = 'kelvinc997z-tech/BINEWS';
const workflow = repository + '/.github/workflows/media-production.yml@refs/heads/main';
const decoder = new TextDecoder();
const encode = text => new TextEncoder().encode(text);
const parsePart = value => Uint8Array.from(atob(value.replace(/-/g,'+').replace(/_/g,'/')), char => char.charCodeAt(0));
let jwks;

export async function allowedRunner(request) {
  try {
    const token = request.headers.get('Authorization')?.match(/^Bearer ([A-Za-z0-9_.-]+)$/)?.[1];
    if (!token || token.length > 12000) return false;
    const [head, payload, signature, extra] = token.split('.');
    if (!head || !payload || !signature || extra) return false;
    const header = JSON.parse(decoder.decode(parsePart(head)));
    const claims = JSON.parse(decoder.decode(parsePart(payload)));
    const now = Math.floor(Date.now() / 1000);
    if (header.alg !== 'RS256' || claims.iss !== issuer || claims.aud !== audience ||
        claims.repository !== repository || claims.repository_id !== '1500848674' ||
        claims.workflow_ref !== workflow || claims.ref !== 'refs/heads/main' ||
        !['schedule','workflow_dispatch'].includes(claims.event_name) ||
        !Number.isFinite(claims.exp) || !Number.isFinite(claims.nbf) ||
        claims.exp <= now || claims.nbf > now + 30) return false;
    if (!jwks || jwks.exp < now || !jwks.keys.some(key => key.kid === header.kid)) {
      const response = await fetch(issuer + '/.well-known/jwks');
      if (!response.ok) return false;
      jwks = {keys: (await response.json()).keys, exp: now + 600};
    }
    const source = jwks.keys.find(key => key.kid === header.kid);
    if (!source) return false;
    const algorithm = {name:'RSASSA-PKCS1-v1_5',hash:'SHA-256'};
    const key = await crypto.subtle.importKey('jwk', source, algorithm, false, ['verify']);
    return crypto.subtle.verify(algorithm, key, parsePart(signature), encode(head+'.'+payload));
  } catch {
    return false;
  }
}

export function jobInput(value, existingDrafts) {
  const title = typeof value?.title === 'string' ? value.title.trim() : '';
  const script = typeof value?.script === 'string' ? value.script.trim() : '';
  const caption = typeof value?.caption === 'string' ? value.caption.trim() : '';
  const media = existingDrafts.includes(value?.media) ? value.media : null;
  const schedule = scheduleTime(value?.schedule);
  if (!title || title.length > 100 || caption.length > 2000 || (!media && script.length < 12) || script.length > 1400 ||
      schedule === null) return null;
  return {title,script,caption,media,schedule};
}


export function scheduleTime(value) {
  if (typeof value !== 'string' || !/^\d{4}-\d\d-\d\dT\d\d:\d\d$/.test(value)) return null;
  const schedule = Date.parse(value + ':00+07:00');
  if (!Number.isFinite(schedule) || schedule <= Date.now()) return null;
  return new Date(schedule + 7*3600000).toISOString().slice(0,16) === value ? schedule : null;
}
