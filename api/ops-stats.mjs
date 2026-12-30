// App stats for the ops dashboard, from PostHog HogQL (project 632382). Aggregates only:
// no person IDs, IPs or cities ever leave this function. Days are UTC.
import { isAuthed, privateHeaders } from './_ops-auth.mjs';
import { admobStats, configured as admobConfigured } from './_admob.mjs';
import { revenuecatStats, configured as rcConfigured } from './_revenuecat.mjs';

const PROJECT = '632382';
const CACHE_MS = 10 * 60 * 1000;
let cache = null; // { at, data }
const rangeCache = new Map(); // range -> { at, data } — per warm instance; keeps us well under PostHog's query rate limit

// The app only, minus Apple App Review (Cupertino) and Google Play pre-launch devices.
const APP = `properties.$lib = 'posthog-react-native'
  AND coalesce(properties.$geoip_city_name, '') != 'Cupertino'
  AND coalesce(properties.$device_name, '') != 'OnePlus8Pro'`;
const DAY0 = 'toStartOfDay(now())';
const LAST30 = `timestamp >= ${DAY0} - INTERVAL 29 DAY`;
const THIS7 = `timestamp >= ${DAY0} - INTERVAL 6 DAY`;
const PREV7 = `timestamp >= ${DAY0} - INTERVAL 13 DAY AND timestamp < ${DAY0} - INTERVAL 6 DAY`;

// Selectable periods for the App usage page. `this` is the window, `prev` the one before it (for the change pill).
export const RANGES = ['today', 'd7', 'd30', 'month', 'lastMonth', 'lifetime'];
const MONTH0 = 'toStartOfMonth(now())';
const WINDOWS = {
  today: { cur: `timestamp >= ${DAY0}`, prev: `timestamp >= ${DAY0} - INTERVAL 1 DAY AND timestamp < ${DAY0}` },
  d7: { cur: THIS7, prev: PREV7 },
  d30: { cur: LAST30, prev: `timestamp >= ${DAY0} - INTERVAL 59 DAY AND timestamp < ${DAY0} - INTERVAL 29 DAY` },
  month: { cur: `timestamp >= ${MONTH0}`, prev: `timestamp >= ${MONTH0} - INTERVAL 1 MONTH AND timestamp < ${MONTH0}` },
  lastMonth: { cur: `timestamp >= ${MONTH0} - INTERVAL 1 MONTH AND timestamp < ${MONTH0}`, prev: `timestamp >= ${MONTH0} - INTERVAL 2 MONTH AND timestamp < ${MONTH0} - INTERVAL 1 MONTH` },
  lifetime: { cur: `timestamp > toDateTime('2020-01-01 00:00:00')`, prev: '1 = 0' },
};

const DETAIL_EVENTS = ['ad_shown', 'push_opened', 'paywall_viewed', 'purchase_started', 'purchase_result', 'draw_opened', 'calculator_used', 'onboarding_completed', 'update_wait'];
const S = (p) => `coalesce(toString(properties.${p}), '')`;

/** The period-dependent queries (summary, breakdown, sessions, details) for a range. */
export function periodQueries(range = 'd7') {
  const { cur, prev } = WINDOWS[range] ?? WINDOWS.d7;
  const C = `(${cur})`, P = `(${prev})`;
  return {
    summary: `SELECT
      count(DISTINCT if(${C}, person_id, NULL)) users_7,
      count(DISTINCT if(${P}, person_id, NULL)) users_prev,
      countIf(${C} AND event = 'Application Opened') opens_7,
      countIf(${P} AND event = 'Application Opened') opens_prev,
      countIf(${C} AND event = 'Application Installed') installs_7,
      countIf(${P} AND event = 'Application Installed') installs_prev,
      count(DISTINCT if(${C}, $session_id, NULL)) sessions_7,
      count(DISTINCT if(${P}, $session_id, NULL)) sessions_prev,
      count(DISTINCT if(${LAST30}, person_id, NULL)) users_30
    FROM events WHERE ${APP} AND (${C} OR ${P} OR ${LAST30})`,

    breakdown: `SELECT 'os' kind, toString(properties.$os) k, count(DISTINCT person_id) n
      FROM events WHERE ${APP} AND ${C} GROUP BY k
    UNION ALL SELECT 'country', toString(properties.$geoip_country_code), count(DISTINCT person_id)
      FROM events WHERE ${APP} AND ${C} GROUP BY properties.$geoip_country_code
    UNION ALL SELECT 'version', toString(v), count() FROM
      (SELECT person_id, argMax(properties.$app_version, timestamp) v
         FROM events WHERE ${APP} AND ${C} GROUP BY person_id) GROUP BY v
    UNION ALL SELECT 'screen', toString(properties.$screen_name), count(DISTINCT person_id)
      FROM events WHERE ${APP} AND ${C} AND event = '$screen' GROUP BY properties.$screen_name
    UNION ALL SELECT 'event', event, count()
      FROM events WHERE ${APP} AND ${C}
        AND event NOT LIKE '$%' AND event NOT LIKE 'Application%' GROUP BY event
    UNION ALL SELECT 'event_users', event, count(DISTINCT person_id)
      FROM events WHERE ${APP} AND ${C}
        AND event NOT LIKE '$%' AND event NOT LIKE 'Application%' GROUP BY event
    UNION ALL SELECT 'days_active', toString(days), count() FROM
      (SELECT person_id, count(DISTINCT toDate(timestamp)) days
         FROM events WHERE ${APP} AND ${C} GROUP BY person_id) GROUP BY days`,

    sessions: `SELECT count() n, round(quantile(0.5)(dur)) median_s, round(avg(dur)) mean_s FROM
      (SELECT $session_id, dateDiff('second', min(timestamp), max(timestamp)) dur
         FROM events WHERE ${APP} AND ${C} AND $session_id IS NOT NULL GROUP BY $session_id)`,

    // What the custom events say about themselves: enum properties only, one key per combination ("a|b").
    details: `SELECT event, multiIf(
        event = 'ad_shown', concat(${S('format')}, '|', if(${S('format')} = 'native', ${S('$screen_name')}, ${S('placement')})),
        event = 'push_opened', ${S('type')},
        event = 'paywall_viewed', ${S('source')},
        event = 'purchase_started', ${S('plan')},
        event = 'purchase_result', concat(${S('plan')}, '|', ${S('outcome')}),
        event = 'draw_opened', ${S('category')},
        event = 'calculator_used', ${S('calculator')},
        event = 'onboarding_completed', ${S('skipped')},
        event = 'update_wait', ${S('outcome')}, '') k,
        count() n, count(DISTINCT person_id) users
      FROM events WHERE ${APP} AND ${C} AND event IN (${DETAIL_EVENTS.map((e) => `'${e}'`).join(', ')})
      GROUP BY event, k ORDER BY n DESC LIMIT 1000`,
  };
}

export const QUERIES = {
  daily: `SELECT toString(toDate(timestamp)) d,
      count(DISTINCT person_id) users,
      countIf(event = 'Application Opened') opens,
      countIf(event = 'Application Installed') installs,
      countIf(event = 'ad_shown' AND properties.format = 'native') ads_native,
      countIf(event = 'ad_shown' AND properties.format = 'app_open') ads_app_open,
      countIf(event = 'ad_shown' AND properties.format = 'interstitial') ads_interstitial,
      countIf(event = 'push_opened') push_opened,
      countIf(event = 'milestone_added') milestones,
      countIf(event = 'crs_calculated') crs
    FROM events WHERE ${APP} AND ${LAST30} GROUP BY d ORDER BY d`,

  ...periodQueries('d7'),

  // Users whose install landed 8–30 days ago: did they come back in days 1–7, and after day 7?
  retention: `SELECT count() cohort, countIf(week1) week1, countIf(later) later FROM
      (SELECT person_id,
          max(timestamp > t + INTERVAL 1 DAY AND timestamp < t + INTERVAL 7 DAY) week1,
          max(timestamp >= t + INTERVAL 7 DAY) later
        FROM (SELECT person_id, timestamp,
                min(if(event = 'Application Installed', timestamp, NULL)) OVER (PARTITION BY person_id) t
              FROM events WHERE ${APP} AND timestamp >= ${DAY0} - INTERVAL 31 DAY)
        WHERE t IS NOT NULL AND t >= ${DAY0} - INTERVAL 30 DAY AND t < ${DAY0} - INTERVAL 8 DAY
        GROUP BY person_id)`,
};

export async function hogql(key, query) {
  const r = await fetch(`https://us.posthog.com/api/projects/${PROJECT}/query/`, {
    method: 'POST',
    headers: { Authorization: `Bearer ${key}`, 'Content-Type': 'application/json' },
    body: JSON.stringify({ query: { kind: 'HogQLQuery', query }, name: 'ops-dashboard' }),
  });
  if (!r.ok) throw new Error(`PostHog ${r.status}: ${(await r.text()).slice(0, 200)}`);
  const { columns, results } = await r.json();
  return results.map((row) => Object.fromEntries(columns.map((c, i) => [c, row[i]])));
}

export function shape(raw) {
  const by = (kind) =>
    raw.breakdown
      .filter((r) => r.kind === kind)
      .map((r) => ({ key: r.k || 'Unknown', n: Number(r.n) }))
      .sort((a, b) => b.n - a.n);
  const eventUsers = Object.fromEntries(by('event_users').map((r) => [r.key, r.n]));
  return {
    daily: (raw.daily ?? []).map((r) => Object.fromEntries(Object.entries(r).map(([k, v]) => [k, k === 'd' ? v : Number(v)]))),
    summary: Object.fromEntries(Object.entries(raw.summary[0] ?? {}).map(([k, v]) => [k, Number(v)])),
    os: by('os'),
    country: by('country'),
    version: by('version'),
    screen: by('screen'),
    events: by('event').map((r) => ({ ...r, users: eventUsers[r.key] ?? 0 })),
    details: Object.fromEntries(DETAIL_EVENTS.map((e) => [e, (raw.details ?? [])
      .filter((r) => r.event === e).map((r) => ({ key: r.k ?? '', n: Number(r.n), users: Number(r.users) }))])),
    daysActive: by('days_active').sort((a, b) => Number(a.key) - Number(b.key)),
    sessions: Object.fromEntries(Object.entries(raw.sessions[0] ?? {}).map(([k, v]) => [k, Number(v)])),
    retention: Object.fromEntries(Object.entries(raw.retention?.[0] ?? {}).map(([k, v]) => [k, Number(v)])),
  };
}

export default async function handler(req, res) {
  privateHeaders(res);
  if (!isAuthed(req)) return res.status(401).json({ error: 'login' });
  const key = process.env.POSTHOG_PERSONAL_API_KEY;
  if (!key) return res.status(503).json({ error: 'not configured' });

  const now = Date.now();
  const range = RANGES.includes(String(req.query?.range)) ? String(req.query.range) : 'd7';
  if (range !== 'd7') {
    const hit = rangeCache.get(range);
    if (hit && now - hit.at < CACHE_MS) return res.status(200).json(hit.data);
    try {
      const q = periodQueries(range);
      const names = Object.keys(q);
      const rows = await Promise.all(names.map((n) => hogql(key, q[n])));
      const data = { generatedAt: new Date(now).toISOString(), range, ...shape(Object.fromEntries(names.map((n, i) => [n, rows[i]]))) };
      rangeCache.set(range, { at: now, data });
      return res.status(200).json(data);
    } catch (err) {
      console.error(err);
      return res.status(502).json({ error: 'PostHog query failed' });
    }
  }
  if (cache && now - cache.at < CACHE_MS) return res.status(200).json(cache.data);
  try {
    const names = Object.keys(QUERIES);
    // AdMob runs alongside PostHog; if it fails, the PostHog half still renders.
    const [rows, admob, rc] = await Promise.all([
      Promise.all(names.map((n) => hogql(key, QUERIES[n]))),
      admobConfigured()
        ? admobStats().then((data) => ({ data }), (err) => { console.error(err); return { error: 'AdMob query failed' }; })
        : Promise.resolve({ error: 'AdMob not connected' }),
      rcConfigured()
        ? revenuecatStats().then((data) => ({ data }), (err) => { console.error(err); return { error: 'RevenueCat query failed' }; })
        : Promise.resolve({ error: 'RevenueCat not connected' }),
    ]);
    const data = {
      generatedAt: new Date(now).toISOString(),
      ...shape(Object.fromEntries(names.map((n, i) => [n, rows[i]]))),
      admob: admob.data ?? null,
      admobError: admob.error ?? null,
      revenuecat: rc.data ?? null,
      revenuecatError: rc.error ?? null,
    };
    cache = { at: now, data };
    return res.status(200).json(data);
  } catch (err) {
    console.error(err);
    return res.status(502).json({ error: 'PostHog query failed' });
  }
}
