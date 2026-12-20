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

// Both currencies come from RevenueCat itself (its own conversion), so the page can switch client-side.
// RevenueCat returns the last_updated fields empty here, so also report when we fetched.
export async function revenuecatStats(env = process.env, fetchImpl = fetch) {
  const [USD, CAD] = await Promise.all([overview(env, fetchImpl, 'USD'), overview(env, fetchImpl, 'CAD')]);
  // CAD per USD, as RevenueCat itself converts (used to show AdMob's CAD figures in USD).
  const pair = ['revenue', 'mrr'].map((k) => [CAD.metrics[k]?.value, USD.metrics[k]?.value]).find(([c, u]) => c > 0 && u > 0);
  return { fetchedAt: new Date().toISOString(), rate: pair ? pair[0] / pair[1] : null, currencies: { USD, CAD } };
}
