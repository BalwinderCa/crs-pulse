import { Platform } from 'react-native';

/** Just the parts of a RevenueCat package the paywall reads (kept loose so tests can build them). */
export type PlanPackage = {
  identifier: string;
  packageType: string;
  product: {
    identifier: string;
    price: number;
    priceString: string;
    currencyCode?: string;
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
  /** The yearly plan's price cut, in whole percent, where the store charges less than it used to. */
  offPercent: number | null;
  /** How much less a year costs than 12 monthly payments, in whole percent, or null when it isn't worth saying. */
  savePercent: number | null;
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

/**
 * The yearly price cut of December 30, 2026 (Canada and the United States). Only a store charging exactly the new
 * price shows "% OFF", since many other countries are billed in US dollars at prices of their own. iOS only: nobody
 * on Android was ever charged the old price. Remove an entry once its old price is old news.
 */
const YEARLY_CUT: Record<string, { before: number; now: number }> = {
  CAD: { before: 24.99, now: 19.99 },
  USD: { before: 19.99, now: 15.99 },
};

function offPercent({ price, currencyCode }: PlanPackage['product']): number | null {
  const cut = YEARLY_CUT[currencyCode ?? ''];
  if (Platform.OS !== 'ios' || !cut || Math.abs(price - cut.now) > 0.001) return null;
  return Math.round((1 - cut.now / cut.before) * 100);
}

/** Always worked out from the store's own prices, so the badge can never claim a discount that isn't there. */
function savePercent(packages: PlanPackage[]): number | null {
  const price = (type: string) => packages.find((p) => p.packageType === type)?.product.price ?? 0;
  const twelveMonths = price('MONTHLY') * 12;
  const year = price('ANNUAL');
  if (twelveMonths <= 0 || year <= 0) return null;
  const percent = Math.floor((1 - year / twelveMonths) * 100);
  return percent >= 10 ? percent : null;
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
        offPercent: yearly ? offPercent(p.product) : null,
        savePercent: yearly ? savePercent(packages) : null,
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
