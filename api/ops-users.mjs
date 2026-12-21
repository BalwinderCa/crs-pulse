// Anonymous installs for the ops dashboard, from PostHog. Each install has only a random
// analytics ID (the app never calls identify and keeps no person profile); we show it under a
// made-up name derived from that ID. No IP, city, device name or push token is returned, and
// nothing here links an install to a push token. List: GET /api/ops-users. One install's
// activity: GET /api/ops-users?id=<analytics id>.
import { createHash } from 'node:crypto';
import { isAuthed, privateHeaders } from './_ops-auth.mjs';
import { hogql } from './ops-stats.mjs';
import WORLD from './_worldmap.mjs';

const APP = `properties.$lib = 'posthog-react-native'
  AND coalesce(properties.$geoip_city_name, '') != 'Cupertino'
  AND coalesce(properties.$device_name, '') != 'OnePlus8Pro'`;
const ADJ = ['Swift', 'Calm', 'Bright', 'Quiet', 'Brave', 'Gentle', 'Lucky', 'Clever', 'Mellow', 'Sunny', 'Bold', 'Cosy', 'Eager', 'Witty', 'Nimble', 'Proud'];
const ANI = ['Otter', 'Falcon', 'Moose', 'Beaver', 'Lynx', 'Heron', 'Fox', 'Bison', 'Loon', 'Wolf', 'Elk', 'Owl', 'Seal', 'Hare', 'Orca', 'Crane'];
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const LIST_TTL = 5 * 60 * 1000;
let cache = { at: 0, body: null };

/** "Swift Otter 7F3A": stable for one install, and says nothing about the person. */
export function anonName(id) {
  const h = createHash('sha256').update(String(id)).digest();
  return `${ADJ[h[0] % 16]} ${ANI[h[1] % 16]} ${h.subarray(2, 4).toString('hex').toUpperCase()}`;
}

async function list(key) {
  const rows = await hogql(key, `SELECT toString(person_id) id,
      min(timestamp) first_seen,
      minIf(timestamp, event = 'Application Installed') installed,
      max(timestamp) last_seen,
      argMax(toString(properties.$os), timestamp) os,
      argMax(toString(properties.$app_version), timestamp) version,
      argMax(toString(properties.$geoip_country_code), timestamp) country,
      count() events,
      count(DISTINCT toDate(timestamp)) days,
      count(DISTINCT $session_id) sessions,
      countIf(event = 'ad_shown') ads
    FROM events WHERE ${APP} AND timestamp > now() - INTERVAL 180 DAY
    GROUP BY person_id ORDER BY last_seen DESC LIMIT 1000`);
  return {
    generatedAt: new Date().toISOString(),
    installs: rows.map((r) => ({
      id: r.id, name: anonName(r.id),
      // minIf is the epoch when the install event is absent (the install predates the 180 days or PostHog)
      installed: r.installed && !String(r.installed).startsWith('1970') ? r.installed : null,
      firstSeen: r.first_seen, lastSeen: r.last_seen,
      os: r.os || '', version: r.version || '', country: r.country || '',
      events: r.events, days: r.days, sessions: r.sessions, ads: r.ads,
    })),
  };
}

async function detail(key, id) {
  const rows = await hogql(key, `SELECT timestamp, event, toString($session_id) session,
      toString(properties.$screen_name) screen, toString(properties.placement) placement,
      toString(properties.type) type, toString(properties.outcome) outcome,
      toString(properties.trigger) trigger, toString(properties.source) source
    FROM events WHERE ${APP} AND toString(person_id) = '${id}'
    ORDER BY timestamp DESC LIMIT 300`);
  return {
    id, name: anonName(id),
    events: rows.map((r) => ({
      at: r.timestamp, event: r.event, session: r.session || '',
      detail: [r.screen, r.placement, r.type, r.outcome, r.trigger, r.source].filter(Boolean).join(' · '),
    })),
  };
}

export default async function handler(req, res) {
  privateHeaders(res);
  if (!isAuthed(req)) return res.status(401).json({ error: 'auth' });
  const key = process.env.POSTHOG_PERSONAL_API_KEY;
  if (!key) return res.status(503).json({ error: 'POSTHOG_PERSONAL_API_KEY is not set on Vercel' });
  if (req.query?.map) { res.setHeader('Cache-Control', 'private, max-age=86400'); return res.status(200).json(WORLD); }
  try {
    const id = req.query?.id;
    if (id) {
      if (!UUID.test(id)) return res.status(400).json({ error: 'bad id' });
      return res.status(200).json(await detail(key, id));
    }
    if (!cache.body || Date.now() - cache.at > LIST_TTL || req.query?.fresh) cache = { at: Date.now(), body: await list(key) };
    return res.status(200).json(cache.body);
  } catch (e) {
    return res.status(502).json({ error: String(e.message || e).slice(0, 200) });
  }
}
