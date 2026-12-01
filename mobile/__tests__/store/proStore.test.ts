import AsyncStorage from '@react-native-async-storage/async-storage';
import { STORAGE_KEYS } from '@/constants';
import { isProAdFree, isProOn, proFrom, useProStore } from '@/store/proStore';

describe('Pro', () => {
  const now = Date.UTC(2026, 11, 1);

  it('opens features while paid, in the free week, or where Pro cannot be bought', () => {
    expect(isProOn({ active: true, trialEnds: null }, now, true)).toBe(true);
    expect(isProOn({ active: false, trialEnds: now + 1 }, now, true)).toBe(true);
    expect(isProOn({ active: false, trialEnds: now - 1 }, now, true)).toBe(false);
    expect(isProOn({ active: false, trialEnds: null }, now, true)).toBe(false);
    expect(isProOn({ active: false, trialEnds: null }, now, false)).toBe(true);
  });

  it('removes ads while paid or in the free week, and keeps them where Pro cannot be bought', () => {
    expect(isProAdFree({ active: true, trialEnds: null }, now, true)).toBe(true);
    expect(isProAdFree({ active: false, trialEnds: now + 1 }, now, true)).toBe(true);
    expect(isProAdFree({ active: false, trialEnds: now - 1 }, now, true)).toBe(false);
    expect(isProAdFree({ active: false, trialEnds: null }, now, false)).toBe(false);
  });

  it('reads the pro entitlement from RevenueCat customer info', () => {
    expect(proFrom({ entitlements: { active: {} } })).toEqual({ active: false, expires: null, productId: null, willRenew: false });
    expect(proFrom({ entitlements: { active: { pro: { expirationDate: '2027-01-01T00:00:00Z', productIdentifier: 'crspulse_pro_monthly', willRenew: true } } } }))
      .toEqual({ active: true, expires: Date.parse('2027-01-01T00:00:00Z'), productId: 'crspulse_pro_monthly', willRenew: true });
    expect(proFrom({ entitlements: { active: { pro: { expirationDate: null } } } })).toEqual({ active: true, expires: null, productId: null, willRenew: false });
  });

  it('does not start the free week where Pro cannot be bought', async () => {
    await AsyncStorage.clear();
    await useProStore.getState().load();
    expect(await AsyncStorage.getItem(STORAGE_KEYS.PRO_TRIAL_START)).toBeNull();
    expect(useProStore.getState().trialEnds).toBeNull();
    expect(useProStore.getState().active).toBe(false);
  });

  it('starts the 7-day, ad-free week on the first load where Pro can be bought', async () => {
    process.env.EXPO_PUBLIC_RC_IOS_KEY = 'test_key';
    process.env.EXPO_PUBLIC_RC_ANDROID_KEY = 'test_key';
    try {
      let store!: typeof import('@/store/proStore');
      let storage!: typeof AsyncStorage;
      // A fresh module: load() only runs once per import.
      jest.isolateModules(() => {
        jest.doMock('react-native-purchases', () => ({
          __esModule: true,
          default: {
            configure: jest.fn(),
            addCustomerInfoUpdateListener: jest.fn(),
            getCustomerInfo: jest.fn(async () => ({ entitlements: { active: {} } })),
            getAppUserID: jest.fn(async () => 'user'),
          },
        }));
        storage = require('@react-native-async-storage/async-storage').default
          ?? require('@react-native-async-storage/async-storage');
        store = require('@/store/proStore');
      });
      await storage.clear();
      await store.useProStore.getState().load();
      const start = Number(await storage.getItem(STORAGE_KEYS.PRO_TRIAL_START));
      expect(start).toBeGreaterThan(0);
      const state = store.useProStore.getState();
      expect(state.trialEnds).toBe(start + store.PRO_TRIAL_MS);
      expect(store.isProAdFree(state)).toBe(true);
      expect(store.isProAdFree(state, start + store.PRO_TRIAL_MS + 1)).toBe(false);
      expect(store.isProOn(state, start + store.PRO_TRIAL_MS + 1)).toBe(false);
    } finally {
      delete process.env.EXPO_PUBLIC_RC_IOS_KEY;
      delete process.env.EXPO_PUBLIC_RC_ANDROID_KEY;
    }
  });
});
