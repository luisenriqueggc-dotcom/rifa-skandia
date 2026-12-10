import { createHash, createHmac, timingSafeEqual } from 'node:crypto';
import { read, update } from '../lib/store.js';
import { act, adminView, check, init, project, register } from '../lib/raffle.js';

function equal(left, right) {
  const hash = value => createHash('sha256').update(String(value ?? '')).digest();
  return timingSafeEqual(hash(left), hash(right));
}

function key(role) {
  const value = role === 'admin' ? process.env.ADMIN_KEY : process.env.SCREEN_KEY;
  check(value?.length >= 20, 'El acceso todavía no está configurado.', 503);
  return value;
}

function signature(role, expiry) {
  return createHmac('sha256', key(role)).update(`electric-night:${role}:${expiry}`).digest('base64url');
}

function authorized(req, role) {
  const cookie = (req.headers.get('cookie') || '').split(';').map(part => part.trim())
    .find(part => part.startsWith(`en_${role}=`));
  if (!cookie) return false;
  const [expiry, mac] = cookie.split('=')[1].split('.');
  return /^\d+$/.test(expiry) && Number(expiry) > Date.now() && equal(mac, signature(role, expiry));
}

function guard(req, role) {
  check(authorized(req, role) || (role === 'screen' && authorized(req, 'admin')), 'Ingresa la clave de acceso.', 401);
}

async function body(req) {
  check(req.headers.get('content-type')?.split(';')[0] === 'application/json', 'Usa JSON.', 415);
  check(Number(req.headers.get('content-length') || 0) <= 8192, 'La solicitud es demasiado grande.', 413);
  const raw = await req.text();
  check(Buffer.byteLength(raw) <= 8192, 'La solicitud es demasiado grande.', 413);
  try { return JSON.parse(raw); } catch { check(false, 'JSON inválido.'); }
}

function csv(rows) {
  const protect = value => {
    let text = String(value ?? '');
    if (/^[=+\-@\t\r\n]/.test(text)) text = `'${text}`;
    return `"${text.replaceAll('"', '""')}"`;
  };
  return '\uFEFF' + rows.map(row => row.map(protect).join(',')).join('\r\n');
}

async function handler(req) {
  const headers = new Headers({
    'Cache-Control': 'private, no-store',
    'X-Content-Type-Options': 'nosniff'
  });
  const json = (data, status = 200) => Response.json(data, { status, headers });
  try {
    const url = new URL(req.url);
    const op = url.searchParams.get('op');
    if (req.method === 'POST') {
      const input = await body(req);
      check(input && typeof input === 'object' && !Array.isArray(input), 'Solicitud inválida.');
      if (op === 'login') {
        const role = input.role;
        check(role === 'admin' || role === 'screen', 'Acceso inválido.');
        check(equal(input.key, key(role)), 'La clave no es correcta.', 401);
        const expiry = Date.now() + 12 * 60 * 60 * 1000;
        const secure = process.env.VERCEL || process.env.NODE_ENV === 'production' ? '; Secure' : '';
        headers.set('Set-Cookie', `en_${role}=${expiry}.${signature(role, expiry)}; Path=/; HttpOnly; SameSite=Strict; Max-Age=43200${secure}`);
        return json({ ok: true });
      }
      if (op === 'register') {
        const code = process.env.ENTRY_CODE;
        check(code?.length >= 6, 'El registro todavía no está configurado.', 503);
        check(equal(input.code, code), 'Revisa el código de acceso con el equipo de entrada.', 403);
        await update(state => ({ changed: register(init(state), input) }));
        return json({ ok: true });
      }
      if (op === 'action') {
        guard(req, 'admin');
        const snapshot = await update(state => {
          act(init(state), input);
          return { changed: true, data: adminView(state) };
        });
        return json(snapshot);
      }
    }
    if (req.method === 'GET') {
      if (op === 'screen' || op === 'admin' || op === 'csv') {
        guard(req, op === 'screen' ? 'screen' : 'admin');
        const { state } = await read();
        init(state);
        if (op === 'screen') return json(project(state));
        if (op === 'admin') return json(adminView(state));
        const results = url.searchParams.get('type') === 'results';
        const rows = results
          ? [['Premio', 'Grupo', 'Intento', 'Nombre', 'Pulsera', 'Resultado', 'Elegibles', 'Hora UTC'],
              ...state.history.map(row => [row.prize, row.special ? 'Invitado' : 'General', row.attempt, row.name, row.wrist, row.outcome, row.poolSize, row.date])]
          : [['Nombre', 'Pulsera', 'Estado', 'Hora UTC'],
              ...Object.values(state.people).map(row => [row.name, row.wrist, { available: 'Disponible', won: 'Ganó', absent: 'Ausente' }[row.status], row.created])];
        headers.set('Content-Type', 'text/csv; charset=utf-8');
        headers.set('Content-Disposition', `attachment; filename="${results ? 'resultados' : 'registros'}-electric-night.csv"`);
        return new Response(csv(rows), { headers });
      }
    }
    return json({ error: 'Ruta inexistente.' }, 404);
  } catch (error) {
    if (!error.status) console.error(error.message);
    const status = error.status || 503;
    return json({ error: error.status ? error.message : 'No se pudo conectar con la base de datos. Intenta de nuevo.' }, status);
  }
}

export const GET = handler;
export const POST = handler;
