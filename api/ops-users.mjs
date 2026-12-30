// Anonymous installs for the ops dashboard, from PostHog. Each install has only a random
// analytics ID (the app never calls identify and keeps no person profile); we show it under a
// made-up name derived from that ID. No IP, city, device name or push token is returned, and
// nothing here links an install to a push token. List: GET /api/ops-users. One install's
// activity: GET /api/ops-users?id=<analytics id>.
import { createHash } from 'node:crypto';
import { isAuthed, privateHeaders } from './_ops-auth.mjs';
import { hogql } from './ops-stats.mjs';
import WORLD from './_worldmap.mjs';
import { admobStats, configured as admobConfigured } from './_admob.mjs';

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
  const [rates, rows] = await Promise.all([adRates(), hogql(key, `SELECT toString(person_id) id,
      min(timestamp) first_seen,
      minIf(timestamp, event = 'Application Installed') installed,
      max(timestamp) last_seen,
      argMax(toString(properties.$os), timestamp) os,
      argMax(toString(properties.$app_version), timestamp) version,
      argMax(toString(properties.$geoip_country_code), timestamp) country,
      count() events,
      count(DISTINCT toDate(timestamp)) days,
      count(DISTINCT $session_id) sessions,
      argMaxIf(toString(properties.theme), timestamp, isNotNull(properties.theme)) theme,
      countIf(event = 'ad_shown') ads,
      countIf(event = 'ad_shown' AND properties.format = 'native') ads_native,
      countIf(event = 'ad_shown' AND properties.format = 'app_open') ads_app_open,
      countIf(event = 'ad_shown' AND properties.format = 'interstitial') ads_interstitial,
      countIf((event = 'community_share_result' AND properties.action = 'share' AND properties.outcome = 'ok') OR toString(properties.shared_timeline) = 'true') shared,
      countIf((event = 'purchase_result' AND properties.outcome = 'success') OR (event = 'restore_result' AND properties.outcome = 'restored') OR toString(properties.pro_active) = 'true') paid,
      argMaxIf(toString(properties.plan), timestamp, event = 'purchase_result' AND properties.outcome = 'success') plan
    FROM events WHERE ${APP} AND timestamp > now() - INTERVAL 180 DAY
    GROUP BY person_id ORDER BY last_seen DESC LIMIT 1000`)]);
  const earn = (r) => (rates ? (r.ads_native * (rates.per.native ?? rates.all)) + (r.ads_app_open * (rates.per.app_open ?? rates.all)) + (r.ads_interstitial * (rates.per.interstitial ?? rates.all)) : null);
  return {
    generatedAt: new Date().toISOString(),
    currency: rates?.currency ?? null,
    installs: rows.map((r) => ({
      id: r.id, name: anonName(r.id),
      // minIf is the epoch when the install event is absent (the install predates the 180 days or PostHog)
      installed: r.installed && !String(r.installed).startsWith('1970') ? r.installed : null,
      firstSeen: r.first_seen, lastSeen: r.last_seen,
      os: r.os || '', version: r.version || '', country: r.country || '',
      events: r.events, days: r.days, sessions: r.sessions, ads: r.ads, paid: r.paid > 0, plan: ['monthly', 'yearly', 'lifetime'].includes(r.plan) ? r.plan : '', shared: r.shared > 0, theme: ['light', 'dark', 'system'].includes(r.theme) ? r.theme : '', earn: earn(r),
    })),
  };
}

// What one loaded ad has earned on average, per format, from AdMob's last 7 days (earnings / matched
// requests; PostHog's ad_shown fires when an ad loads). An estimate: AdMob reports no per-user figures.
let rateCache = { at: 0, v: null };
async function adRates() {
  if (Date.now() - rateCache.at < 10 * 60 * 1000) return rateCache.v;
  let v = null;
  try {
    if (admobConfigured()) {
      const a = await admobStats();
      const per = {};
      for (const f of a.formats ?? []) if (f.matched > 0) per[f.key] = f.earnings / f.matched;
      const all = a.last30?.matched ? a.last30.earnings / a.last30.matched : 0;
      v = { per, all, currency: a.currency ?? 'USD' };
    }
  } catch (e) { console.error(e); }
  rateCache = { at: Date.now(), v };
  return v;
}

const clean = (v) => (v == null || v === 'null' || v === '\\N' ? '' : String(v));

async function detail(key, id) {
  const W = `${APP} AND toString(person_id) = '${id}'`;
  const [about, versions, events, screens, daily, sessions, timeline, adRows, buyRows, rates, flags, shareRows] = await Promise.all([
    hogql(key, `SELECT min(timestamp) first_seen, max(timestamp) last_seen,
        argMax(toString(properties.$os), timestamp) os, argMax(toString(properties.$os_version), timestamp) os_version,
        argMax(toString(properties.$device_name), timestamp) device, argMax(toString(properties.$app_version), timestamp) version,
        argMax(toString(properties.$app_build), timestamp) build, argMax(toString(properties.$locale), timestamp) locale,
        argMax(toString(properties.$geoip_country_code), timestamp) country,
        count() events, count(DISTINCT $session_id) sessions, count(DISTINCT toDate(timestamp)) days, countIf(event = 'ad_shown') ads,
        minIf(timestamp, event = 'Application Installed') installed
      FROM events WHERE ${W}`),
    hogql(key, `SELECT toString(properties.$app_version) v, min(timestamp) first_at, max(timestamp) last_at, count() n
      FROM events WHERE ${W} GROUP BY v ORDER BY first_at`),
    hogql(key, `SELECT event, count() n FROM events WHERE ${W} GROUP BY event ORDER BY n DESC LIMIT 25`),
    hogql(key, `SELECT toString(properties.$screen_name) screen, count() n FROM events WHERE ${W} AND event = '$screen' GROUP BY screen ORDER BY n DESC LIMIT 12`),
    hogql(key, `SELECT toString(toDate(timestamp)) d, count() n FROM events WHERE ${W} GROUP BY d ORDER BY d DESC LIMIT 60`),
    hogql(key, `SELECT toString($session_id) session, min(timestamp) started, max(timestamp) ended, count() n
      FROM events WHERE ${W} GROUP BY session ORDER BY started DESC LIMIT 15`),
    hogql(key, `SELECT timestamp, event, toString($session_id) session,
        toString(properties.$screen_name) screen, toString(properties.placement) placement,
        toString(properties.type) type, toString(properties.outcome) outcome,
        toString(properties.trigger) trigger, toString(properties.source) source,
        toString(properties.plan) plan, toString(properties.category) category,
        toString(properties.calculator) calculator, toString(properties.action) action
      FROM events WHERE ${W} ORDER BY timestamp DESC LIMIT 300`),
    hogql(key, `SELECT toString(properties.format) format, count() n FROM events WHERE ${W} AND event = 'ad_shown' GROUP BY format ORDER BY n DESC`),
    hogql(key, `SELECT event, toString(properties.outcome) outcome, toString(properties.plan) plan, count() n, max(timestamp) last_at FROM events
      WHERE ${W} AND event IN ('paywall_viewed', 'purchase_started', 'purchase_result', 'restore_result') GROUP BY event, outcome, plan ORDER BY last_at DESC`),
    adRates(),
    hogql(key, `SELECT
        argMaxIf(toString(properties.theme), timestamp, isNotNull(properties.theme)) theme,
        argMaxIf(toString(properties.accent), timestamp, isNotNull(properties.accent)) accent,
        argMaxIf(toString(properties.font), timestamp, isNotNull(properties.font)) font,
        argMaxIf(toString(properties.language), timestamp, isNotNull(properties.language)) language,
        argMaxIf(toString(properties.push_on), timestamp, isNotNull(properties.push_on)) push_on,
        argMaxIf(toString(properties.has_application), timestamp, isNotNull(properties.has_application)) has_application,
        argMaxIf(toString(properties.has_milestone), timestamp, isNotNull(properties.has_milestone)) has_milestone,
        argMaxIf(toString(properties.shared_timeline), timestamp, isNotNull(properties.shared_timeline)) shared_timeline,
        argMaxIf(toString(properties.pro_active), timestamp, isNotNull(properties.pro_active)) pro_now,
        countIf(toString(properties.pro_active) = 'true') pro_events,
        countIf(isNotNull(properties.theme)) flagged
      FROM events WHERE ${W}`),
    hogql(key, `SELECT toString(properties.action) action, toString(properties.outcome) outcome, count() n, max(timestamp) last_at
      FROM events WHERE ${W} AND event = 'community_share_result' GROUP BY action, outcome`),
  ]);
  const a = about[0] ?? {};
  const installed = clean(a.installed) && !String(a.installed).startsWith('1970') ? a.installed : null;
  return {
    id, name: anonName(id),
    about: {
      firstSeen: a.first_seen, lastSeen: a.last_seen, installed,
      os: clean(a.os), osVersion: clean(a.os_version), device: clean(a.device), version: clean(a.version),
      build: clean(a.build), locale: clean(a.locale), country: clean(a.country),
      events: a.events ?? 0, sessions: a.sessions ?? 0, days: a.days ?? 0, ads: a.ads ?? 0,
    },
    ads: {
      currency: rates?.currency ?? null,
      formats: adRows.map((r) => {
        const f = clean(r.format) || 'unknown', per = rates ? (rates.per[f] ?? rates.all) : null;
        return { format: f, loaded: r.n, estimate: per == null ? null : per * r.n };
      }),
    },
    settings: (() => {
      const f = flags[0] ?? {};
      if (!Number(f.flagged)) return null; // an install that has not run the update that reports these
      const yn = (v) => (clean(v) === 'true' ? true : clean(v) === 'false' ? false : null);
      return { theme: clean(f.theme), accent: clean(f.accent), font: clean(f.font), language: clean(f.language),
        pushOn: yn(f.push_on), hasApplication: yn(f.has_application), hasMilestone: yn(f.has_milestone), sharedTimeline: yn(f.shared_timeline) };
    })(),
    pro: (() => {
      const f = flags[0] ?? {};
      const now = clean(f.pro_now);
      return { now: now === 'true' ? true : now === 'false' ? false : null, ever: Number(f.pro_events) > 0 };
    })(),
    community: shareRows.map((r) => ({ action: clean(r.action), outcome: clean(r.outcome), n: r.n, last: r.last_at })),
    purchases: buyRows.map((r) => ({ event: r.event, outcome: clean(r.outcome), plan: clean(r.plan), n: r.n })),
    versions: versions.map((r) => ({ version: clean(r.v), first: r.first_at, last: r.last_at, events: r.n })),
    eventCounts: events.map((r) => ({ key: r.event, n: r.n })),
    screens: screens.map((r) => ({ key: clean(r.screen) || 'Unknown', n: r.n })),
    daily: daily.map((r) => ({ d: r.d, n: r.n })),
    sessions: sessions.map((r) => ({ id: r.session, started: r.started, ended: r.ended, events: r.n })),
    events: timeline.map((r) => ({
      at: r.timestamp, event: r.event, session: r.session || '',
      detail: [r.screen, r.placement, r.type, r.action, r.plan, r.outcome, r.trigger, r.source, r.category, r.calculator].filter(Boolean).join(' · '),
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
