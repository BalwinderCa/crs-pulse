// Push worker numbers for the ops dashboard: the registry snapshot (/stats) and the send history
// (/admin/push-log), both gated on SYNC_SECRET, never returning a token or an address.
// Cached 2 minutes per warm instance.
import { isAuthed, privateHeaders } from './_ops-auth.mjs';

const WORKER = 'https://crs-pulse-push.balwinderxcode.workers.dev';
const TTL = 2 * 60 * 1000;
let cache = { at: 0, body: null };

async function worker(path, secret) {
  const r = await fetch(`${WORKER}${path}`, { headers: { Authorization: `Bearer ${secret}` } });
  if (!r.ok) throw new Error(`worker ${path.split('?')[0]} answered ${r.status}`);
  return r.json();
}

export async function collect(env = process.env) {
  if (!env.SYNC_SECRET) {
    const e = 'SYNC_SECRET is not set on Vercel';
    return { generatedAt: new Date().toISOString(), registry: null, registryError: e, pushLog: null, pushLogError: e };
  }
  const [reg, log] = await Promise.allSettled([worker('/stats', env.SYNC_SECRET), worker('/admin/push-log', env.SYNC_SECRET)]);
  return {
    generatedAt: new Date().toISOString(),
    registry: reg.status === 'fulfilled' ? reg.value : null,
    registryError: reg.status === 'rejected' ? reg.reason.message : null,
    pushLog: log.status === 'fulfilled' ? log.value.rows : null,
    pushLogError: log.status === 'rejected' ? log.reason.message : null,
  };
}

export default async function handler(req, res) {
  privateHeaders(res);
  if (!isAuthed(req)) return res.status(401).json({ error: 'auth' });
  if (!cache.body || Date.now() - cache.at > TTL || req.query?.fresh) cache = { at: Date.now(), body: await collect() };
  return res.status(200).json(cache.body);
}
