import { Platform } from 'react-native';
import { toPlans, trialDays, type PlanPackage } from '@/features/pro/plans';

const monthly: PlanPackage = { identifier: '$rc_monthly', packageType: 'MONTHLY',
  product: { identifier: 'crspulse_pro_monthly', price: 3.99, priceString: 'CA$3.99',
    introPrice: { price: 0, periodUnit: 'WEEK', periodNumberOfUnits: 1 } } };
const yearly: PlanPackage = { identifier: '$rc_annual', packageType: 'ANNUAL',
  product: { identifier: 'crspulse_pro_yearly', price: 24.99, priceString: 'CA$24.99', pricePerMonthString: 'CA$2.08',
    defaultOption: { freePhase: { billingPeriod: { unit: 'DAY', value: 7 } } } } };

describe('Pro plans', () => {
  it('puts yearly with its per-month price before monthly', () => {
    const [y, m] = toPlans([monthly, yearly]);
    expect(y).toMatchObject({ kind: 'yearly', price: 'CA$24.99', perMonth: 'CA$2.08', trialDays: 7 });
    expect(m).toMatchObject({ kind: 'monthly', price: 'CA$3.99', perMonth: null, trialDays: 7 });
  });

  it('works out the yearly saving from the real prices, and says nothing when there is none', () => {
    const at = (price: number) => ({ ...yearly, product: { ...yearly.product, price } });
    expect(toPlans([monthly, at(19.99)]).map((p) => p.savePercent)).toEqual([58, null]);
    expect(toPlans([monthly, at(24.99)])[0]?.savePercent).toBe(47);
    expect(toPlans([monthly, at(47.88)])[0]?.savePercent).toBeNull();
    expect(toPlans([yearly])[0]?.savePercent).toBeNull();
  });

  it('says 20% off only where the yearly price was really cut', () => {
    const at = (price: number, currencyCode: string) =>
      toPlans([monthly, { ...yearly, product: { ...yearly.product, price, currencyCode } }])[0]?.offPercent;
    expect(at(19.99, 'CAD')).toBe(20);
    expect(at(24.99, 'CAD')).toBeNull(); // the old price, before December 30
    expect(at(15.99, 'USD')).toBe(20);
    expect(at(19.99, 'USD')).toBeNull(); // other countries billed in US dollars, where nothing changed
    expect(at(17.99, 'USD')).toBeNull();
    expect(at(15.99, 'EUR')).toBeNull();
    const os = jest.replaceProperty(Platform, 'OS', 'android'); // never sold at the old price there
    expect(at(19.99, 'CAD')).toBeNull();
    os.restore();
  });

  it('reads free trials from iOS intro prices and Android free phases, and ignores paid intros', () => {
    expect(trialDays(monthly.product)).toBe(7);
    expect(trialDays(yearly.product)).toBe(7);
    expect(trialDays({ ...monthly.product, introPrice: { price: 0.99, periodUnit: 'MONTH', periodNumberOfUnits: 1 } })).toBeNull();
    expect(trialDays({ ...monthly.product, introPrice: null })).toBeNull();
  });

  it('puts the one-time purchase first, with no trial, and skips package types it does not know', () => {
    const life: PlanPackage = { identifier: '$rc_lifetime', packageType: 'LIFETIME',
      product: { identifier: 'crspulse_pro_lifetime', price: 54.99, priceString: 'CA$54.99' } };
    const plans = toPlans([life, { ...life, packageType: 'CUSTOM' }, yearly, monthly]);
    expect(plans.map((p) => p.kind)).toEqual(['lifetime', 'yearly', 'monthly']);
    expect(plans[0]).toMatchObject({ price: 'CA$54.99', perMonth: null, trialDays: null });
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
