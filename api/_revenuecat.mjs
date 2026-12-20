// Subscription numbers for the ops dashboard, from RevenueCat's v2 "overview metrics" endpoint.
// Needs a v2 *secret* API key with the "Charts & metrics: read" permission (read-only), created in
// RevenueCat → Project settings → API keys, and the project ID (proj…): REVENUECAT_API_KEY and
// REVENUECAT_PROJECT_ID, stored by scripts/revenuecat-setup.mjs. Totals include the developer's own
// purchases, which can't be told apart here.

export const configured = (env = process.env) => Boolean(env.REVENUECAT_API_KEY && env.REVENUECAT_PROJECT_ID);

const ORDER = ['mrr', 'revenue', 'active_subscriptions', 'active_trials', 'new_customers', 'active_users'];

async function overview(env, fetchImpl, currency) {
  const url = `https://api.revenuecat.com/v2/projects/${encodeURIComponent(env.REVENUECAT_PROJECT_ID)}/metrics/overview?currency=${currency}`;
  const r = await fetchImpl(url, { headers: { Authorization: `Bearer ${env.REVENUECAT_API_KEY}`, Accept: 'application/json' } });
  if (!r.ok) throw new Error(`RevenueCat ${r.status}: ${(await r.text()).slice(0, 200)}`);
  const j = await r.json();
  const metrics = Object.fromEntries((j.metrics ?? []).map((m) => [m.id, {
    name: m.name, description: m.description, unit: m.unit, period: m.period, value: Number(m.value ?? 0),
    updated: m.last_updated_at_iso8601 ?? (m.last_updated_at ? new Date(Number(m.last_updated_at)).toISOString() : null),
  }]));
  return { metrics, order: ORDER.filter((k) => metrics[k]).concat(Object.keys(metrics).filter((k) => !ORDER.includes(k))) };
}

/** Daily revenue since `start` from the v2 charts API: [{ date: 'YYYY-MM-DD', value }]. Null if the chart isn't available. */
async function revenueSeries(env, fetchImpl, currency, start, end) {
  const url = `https://api.revenuecat.com/v2/projects/${encodeURIComponent(env.REVENUECAT_PROJECT_ID)}/charts/revenue?resolution=day&start_date=${start}&end_date=${end}&currency=${currency}`;
  const r = await fetchImpl(url, { headers: { Authorization: `Bearer ${env.REVENUECAT_API_KEY}`, Accept: 'application/json' } });
  if (!r.ok) throw new Error(`RevenueCat chart ${r.status}: ${(await r.text()).slice(0, 200)}`);
  const j = await r.json();
  return (j.values ?? []).filter((v) => (v.measure ?? 0) === 0)
    .map((v) => ({ date: new Date((v.cohort < 1e12 ? v.cohort * 1000 : v.cohort)).toISOString().slice(0, 10), value: Number(v.value ?? 0) }));
}

/** Revenue totals for the dashboard's periods (UTC days). */
export function periods(series, nowMs = Date.now()) {
  const day = (n) => new Date(nowMs + n * 864e5).toISOString().slice(0, 10);
  const today = day(0), month = today.slice(0, 7);
  const lm = new Date(Date.UTC(Number(today.slice(0, 4)), Number(today.slice(5, 7)) - 2, 1)).toISOString().slice(0, 7);
  const sum = (f) => Math.round(series.filter((x) => f(x.date)).reduce((a, x) => a + x.value, 0) * 100) / 100;
  return {
    today: sum((d) => d === today), yesterday: sum((d) => d === day(-1)), prev7: sum((d) => d >= day(-13) && d <= day(-7)), d7: sum((d) => d >= day(-6)), d30: sum((d) => d >= day(-29)),
    month: sum((d) => d.startsWith(month)), lastMonth: sum((d) => d.startsWith(lm)), lifetime: sum(() => true),
  };
}

// Both currencies come from RevenueCat itself (its own conversion), so the page can switch client-side.
// RevenueCat returns the last_updated fields empty here, so also report when we fetched.
export async function revenuecatStats(env = process.env, fetchImpl = fetch) {
  const [USD, CAD] = await Promise.all([overview(env, fetchImpl, 'USD'), overview(env, fetchImpl, 'CAD')]);
  // CAD per USD, as RevenueCat itself converts (used to show AdMob's CAD figures in USD).
  const pair = ['revenue', 'mrr'].map((k) => [CAD.metrics[k]?.value, USD.metrics[k]?.value]).find(([c, u]) => c > 0 && u > 0);
  const now = Date.now(), end = new Date(now).toISOString().slice(0, 10);
  const [pu, pc] = await Promise.allSettled(['USD', 'CAD'].map((c) => revenueSeries(env, fetchImpl, c, '2025-01-01', end)));
  const per = pu.status === 'fulfilled' && pc.status === 'fulfilled' ? { USD: periods(pu.value, now), CAD: periods(pc.value, now) } : null;
  if (!per) console.error(pu.reason ?? pc.reason);
  return { fetchedAt: new Date().toISOString(), periods: per, rate: pair ? pair[0] / pair[1] : null, currencies: { USD, CAD } };
}
