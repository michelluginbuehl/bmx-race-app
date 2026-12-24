// Vercel Function: hält die Anmeldung in einem HttpOnly-Cookie fest.
// Safari kann localStorage nach 7 Tagen ohne Besuch der Seite löschen. Ein vom Server
// gesetztes Cookie ist davon nicht betroffen und stellt die Anmeldung dann wieder her.
const COOKIE = '__Host-bmx_session';
const MAX_AGE_SECONDS = 90 * 24 * 60 * 60;
const MAX_VALUE_LENGTH = 3800;

const reply = (status, body, cookie) => {
  const headers = { 'Content-Type': 'application/json', 'Cache-Control': 'no-store' };
  if (cookie) headers['Set-Cookie'] = cookie;
  return new Response(JSON.stringify(body), { status, headers });
};

const buildCookie = (value, maxAge) =>
  `${COOKIE}=${value}; Path=/; Max-Age=${maxAge}; HttpOnly; Secure; SameSite=Strict`;

const isForeignRequest = (request) => {
  const site = request.headers.get('sec-fetch-site');
  return Boolean(site) && site !== 'same-origin';
};

export function GET(request) {
  if (isForeignRequest(request)) return reply(403, { session: null });
  const entry = (request.headers.get('cookie') || '')
    .split(';')
    .map((part) => part.trim())
    .find((part) => part.startsWith(`${COOKIE}=`));
  if (!entry) return reply(200, { session: null });
  try {
    return reply(200, { session: JSON.parse(decodeURIComponent(entry.slice(COOKIE.length + 1))) });
  } catch {
    return reply(200, { session: null });
  }
}

export async function POST(request) {
  if (isForeignRequest(request) || !(request.headers.get('content-type') || '').includes('application/json')) {
    return reply(403, { ok: false });
  }
  const body = await request.json().catch(() => null);
  if (typeof body?.refreshToken !== 'string' || !body.refreshToken) return reply(400, { ok: false });
  const value = encodeURIComponent(JSON.stringify({
    email: String(body.email || ''),
    localId: String(body.localId || ''),
    refreshToken: body.refreshToken,
  }));
  if (value.length > MAX_VALUE_LENGTH) return reply(400, { ok: false });
  return reply(200, { ok: true }, buildCookie(value, MAX_AGE_SECONDS));
}

export function DELETE(request) {
  if (isForeignRequest(request)) return reply(403, { ok: false });
  return reply(200, { ok: true }, buildCookie('', 0));
}
