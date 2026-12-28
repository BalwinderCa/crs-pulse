/** Just the parts of a RevenueCat package the paywall reads (kept loose so tests can build them). */
export type PlanPackage = {
  identifier: string;
  packageType: string;
  product: {
    identifier: string;
    price: number;
    priceString: string;
    pricePerMonthString?: string | null;
    introPrice?: { price: number; periodUnit: string; periodNumberOfUnits: number } | null;
    defaultOption?: { freePhase?: { billingPeriod: { unit: string; value: number } } | null } | null;
  };
};

export type PlanKind = 'monthly' | 'yearly' | 'lifetime';

export type Plan = {
  id: string;
  /** `lifetime` is a one-time purchase: it never renews or ends. */
  kind: PlanKind;
  price: string;
  /** "CA$2.08" for a yearly plan, so it compares with monthly. */
  perMonth: string | null;
  /** Length of the store's free trial in days, or null when there isn't one. */
  trialDays: number | null;
  productId: string;
};

/** RevenueCat's package types we sell, in the order the paywall shows them. */
const KINDS: Record<string, PlanKind> = { LIFETIME: 'lifetime', ANNUAL: 'yearly', MONTHLY: 'monthly' };
const ORDER = Object.keys(KINDS);

const DAYS: Record<string, number> = { DAY: 1, WEEK: 7, MONTH: 30, YEAR: 365 };

/** Free-trial length: iOS reports an intro price of 0, Android a free pricing phase. */
export function trialDays(p: PlanPackage['product']): number | null {
  const intro = p.introPrice;
  if (intro && intro.price === 0) return (DAYS[intro.periodUnit] ?? 0) * intro.periodNumberOfUnits || null;
  const free = p.defaultOption?.freePhase?.billingPeriod;
  if (free) return (DAYS[free.unit] ?? 0) * free.value || null;
  return null;
}

/** The one-time purchase first (the default choice), then yearly with its per-month price, then monthly. */
export function toPlans(packages: PlanPackage[]): Plan[] {
  return packages
    .filter((p) => p.packageType in KINDS)
    .sort((a, b) => ORDER.indexOf(a.packageType) - ORDER.indexOf(b.packageType))
    .map((p) => {
      const kind = KINDS[p.packageType]!;
      const yearly = kind === 'yearly';
      return {
        id: p.identifier,
        kind,
        price: p.product.priceString,
        perMonth: yearly ? p.product.pricePerMonthString ?? null : null,
        trialDays: kind === 'lifetime' ? null : trialDays(p.product),
        productId: p.product.identifier,
      };
    });
}

/** How a failed `purchasePackage` call should be reported: the user backing out, or an error name. */
export function purchaseFailure(e: unknown): { outcome: 'cancelled' } | { outcome: 'failed'; code: string } {
  const err = (e ?? {}) as { userCancelled?: boolean | null; code?: string; userInfo?: { readableErrorCode?: string } };
  if (err.userCancelled) return { outcome: 'cancelled' };
  return { outcome: 'failed', code: String(err.userInfo?.readableErrorCode ?? err.code ?? 'unknown') };
}
