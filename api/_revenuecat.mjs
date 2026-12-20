// Subscription numbers for the ops dashboard, from RevenueCat's v2 "overview metrics" endpoint.
// Needs a v2 *secret* API key with the "Charts & metrics: read" permission (read-only), created in
// RevenueCat → Project settings → API keys, and the project ID (proj…): REVENUECAT_API_KEY and
// REVENUECAT_PROJECT_ID, stored by scripts/revenuecat-setup.mjs. Totals include the developer's own
// purchases, which can't be told apart here.

export const configured = (env = process.env) => Boolean(env.REVENUECAT_API_KEY && env.REVENUECAT_PROJECT_ID);

const ORDER = ['mrr', 'revenue', 'active_subscriptions', 'active_trials', 'new_customers', 'active_users'];

export async function revenuecatStats(env = process.env, fetchImpl = fetch) {
  const url = `https://api.revenuecat.com/v2/projects/${encodeURIComponent(env.REVENUECAT_PROJECT_ID)}/metrics/overview?currency=CAD`;
  const r = await fetchImpl(url, { headers: { Authorization: `Bearer ${env.REVENUECAT_API_KEY}`, Accept: 'application/json' } });
  if (!r.ok) throw new Error(`RevenueCat ${r.status}: ${(await r.text()).slice(0, 200)}`);
  const j = await r.json();
  const metrics = Object.fromEntries((j.metrics ?? []).map((m) => [m.id, {
    name: m.name, description: m.description, unit: m.unit, period: m.period, value: Number(m.value ?? 0),
    updated: m.last_updated_at_iso8601 ?? m.last_updated_at ?? null,
  }]));
  return { currency: 'CAD', metrics, order: ORDER.filter((k) => metrics[k]).concat(Object.keys(metrics).filter((k) => !ORDER.includes(k))) };
}
