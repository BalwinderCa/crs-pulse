import { toPlans, trialDays, type PlanPackage } from '@/features/pro/plans';

const monthly: PlanPackage = { identifier: '$rc_monthly', packageType: 'MONTHLY',
  product: { identifier: 'crspulse_pro_monthly', price: 3.99, priceString: 'CA$3.99',
    introPrice: { price: 0, periodUnit: 'WEEK', periodNumberOfUnits: 1 } } };
const yearly: PlanPackage = { identifier: '$rc_annual', packageType: 'ANNUAL',
  product: { identifier: 'crspulse_pro_yearly', price: 24.99, priceString: 'CA$24.99', pricePerMonthString: 'CA$2.08',
    defaultOption: { freePhase: { billingPeriod: { unit: 'DAY', value: 7 } } } } };

describe('Pro plans', () => {
  it('puts monthly first, then yearly with its per-month price and saving', () => {
    const [m, y] = toPlans([yearly, monthly]);
    expect(y).toMatchObject({ kind: 'yearly', price: 'CA$24.99', perMonth: 'CA$2.08', savePct: 48, trialDays: 7 });
    expect(m).toMatchObject({ kind: 'monthly', price: 'CA$3.99', perMonth: null, savePct: null, trialDays: 7 });
  });

  it('reads free trials from iOS intro prices and Android free phases, and ignores paid intros', () => {
    expect(trialDays(monthly.product)).toBe(7);
    expect(trialDays(yearly.product)).toBe(7);
    expect(trialDays({ ...monthly.product, introPrice: { price: 0.99, periodUnit: 'MONTH', periodNumberOfUnits: 1 } })).toBeNull();
    expect(trialDays({ ...monthly.product, introPrice: null })).toBeNull();
  });

  it('puts the one-time purchase last, with no trial, and skips package types it does not know', () => {
    const life: PlanPackage = { identifier: '$rc_lifetime', packageType: 'LIFETIME',
      product: { identifier: 'crspulse_pro_lifetime', price: 54.99, priceString: 'CA$54.99' } };
    const plans = toPlans([life, { ...life, packageType: 'CUSTOM' }, yearly, monthly]);
    expect(plans.map((p) => p.kind)).toEqual(['monthly', 'yearly', 'lifetime']);
    expect(plans[2]).toMatchObject({ price: 'CA$54.99', perMonth: null, savePct: null, trialDays: null });
  });

  it('shows no saving when yearly costs as much as 12 months, or there is no monthly plan', () => {
    expect(toPlans([{ ...monthly, product: { ...monthly.product, price: 2 } }, yearly])[1]!.savePct).toBeNull();
    expect(toPlans([yearly])[0]!.savePct).toBeNull();
  });
});

describe('purchaseFailure', () => {
  const { purchaseFailure } = jest.requireActual('@/features/pro/plans') as typeof import('@/features/pro/plans');

  it('reports a backed-out purchase as cancelled', () => {
    expect(purchaseFailure({ userCancelled: true, code: '1' })).toEqual({ outcome: 'cancelled' });
  });

  it('reports only the error name of a failure', () => {
    expect(purchaseFailure({ code: '3', userInfo: { readableErrorCode: 'PURCHASE_NOT_ALLOWED_ERROR' }, message: 'private' }))
      .toEqual({ outcome: 'failed', code: 'PURCHASE_NOT_ALLOWED_ERROR' });
    expect(purchaseFailure(null)).toEqual({ outcome: 'failed', code: 'unknown' });
  });
});
