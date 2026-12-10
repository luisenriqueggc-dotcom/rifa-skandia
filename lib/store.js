import { readFileSync, writeFileSync, renameSync } from 'node:fs';
import { resolve } from 'node:path';

const localFile = resolve(process.env.RAFFLE_LOCAL_FILE || 'electric-night.state.json');

function localRead() {
  try {
    return JSON.parse(readFileSync(localFile, 'utf8'));
  } catch (error) {
    if (error.code !== 'ENOENT') throw error;
    return { version: 0, state: {} };
  }
}

async function dbRequest(filters, options = {}) {
  const key = process.env.SUPABASE_SECRET_KEY;
  const base = process.env.SUPABASE_URL?.replace(/\/$/, '');
  if (!base || !key) throw new Error('Faltan SUPABASE_URL y SUPABASE_SECRET_KEY.');
  const response = await fetch(`${base}/rest/v1/electric_raffle?id=eq.1&${filters}`, {
    ...options,
    headers: {
      apikey: key,
      ...(key.startsWith('sb_secret_') ? {} : { Authorization: `Bearer ${key}` }),
      ...(options.headers || {})
    },
    signal: AbortSignal.timeout(8000)
  });
  if (!response.ok) throw new Error(`Supabase respondió HTTP ${response.status}.`);
  return response.json();
}

const useLocal = () => process.env.LOCAL_DEMO === '1' && !process.env.VERCEL;

export async function read() {
  if (useLocal()) return localRead();
  const [row] = await dbRequest('select=version,state');
  if (!row) throw new Error('Ejecuta setup.sql en Supabase.');
  return row;
}

async function save(version, state) {
  const next = { version: version + 1, state };
  if (useLocal()) {
    if (localRead().version !== version) return false;
    writeFileSync(`${localFile}.tmp`, JSON.stringify(next), { mode: 0o600 });
    renameSync(`${localFile}.tmp`, localFile);
    return true;
  }
  const rows = await dbRequest(`version=eq.${version}`, {
    method: 'PATCH',
    headers: { 'Content-Type': 'application/json', Prefer: 'return=representation' },
    body: JSON.stringify(next)
  });
  return rows.length === 1;
}

export async function update(apply) {
  for (let attempt = 0; attempt < 12; attempt++) {
    const { version, state } = await read();
    const result = apply(state);
    if (!result.changed || await save(version, state)) return result.data;
    await new Promise(resolve => setTimeout(resolve, 20 + Math.random() * 80));
  }
  throw Object.assign(new Error('Hay varios registros en curso. Intenta de nuevo.'), { status: 409 });
}
