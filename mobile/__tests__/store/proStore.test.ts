import AsyncStorage from '@react-native-async-storage/async-storage';
import { STORAGE_KEYS } from '@/constants';
import { isProAdFree, isProOn, proFrom, useProStore, PRO_TRIAL_MS, trialDaysLeft, trialStartAfter } from '@/store/proStore';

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

  it('sets the 7-day, ad-free week to start tomorrow on the first load where Pro can be bought', async () => {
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
      expect(start).toBe(store.trialStartAfter(Date.now()));
      expect(store.isProAdFree(state)).toBe(false); // not on the install day
      expect(store.isProAdFree(state, start)).toBe(true);
      expect(store.isProAdFree(state, start + store.PRO_TRIAL_MS + 1)).toBe(false);
      expect(store.isProOn(state, start + store.PRO_TRIAL_MS + 1)).toBe(false);
    } finally {
      delete process.env.EXPO_PUBLIC_RC_IOS_KEY;
      delete process.env.EXPO_PUBLIC_RC_ANDROID_KEY;
    }
  });
});

describe('a start saved by the store build before the update applied', () => {
  const loadWith = async (saved: number) => {
    let store!: typeof import('@/store/proStore');
    let storage!: typeof AsyncStorage;
    jest.isolateModules(() => {
      jest.doMock('react-native-purchases', () => ({
        __esModule: true,
        default: {
          configure: jest.fn(), addCustomerInfoUpdateListener: jest.fn(),
          getCustomerInfo: jest.fn(async () => ({ entitlements: { active: {} } })), getAppUserID: jest.fn(async () => 'u'),
        },
      }));
      storage = require('@react-native-async-storage/async-storage').default ?? require('@react-native-async-storage/async-storage');
      store = require('@/store/proStore');
    });
    await storage.clear();
    await storage.setItem(STORAGE_KEYS.PRO_TRIAL_START, String(saved));
    await store.useProStore.getState().load();
    return Number(await storage.getItem(STORAGE_KEYS.PRO_TRIAL_START));
  };
  beforeAll(() => { process.env.EXPO_PUBLIC_RC_IOS_KEY = 'k'; process.env.EXPO_PUBLIC_RC_ANDROID_KEY = 'k'; });
  afterAll(() => { delete process.env.EXPO_PUBLIC_RC_IOS_KEY; delete process.env.EXPO_PUBLIC_RC_ANDROID_KEY; });

  it('moves one from earlier today to tomorrow', async () => {
    const now = new Date();
    const earlierToday = new Date(now.getFullYear(), now.getMonth(), now.getDate()).getTime() + 1;
    expect(await loadWith(earlierToday)).toBe(trialStartAfter(Date.now()));
  });

  it('leaves older starts, and a midnight written by this rule, alone', async () => {
    const now = new Date();
    const midnight = new Date(now.getFullYear(), now.getMonth(), now.getDate()).getTime();
    expect(await loadWith(midnight)).toBe(midnight);
    expect(await loadWith(midnight - 3_600_000)).toBe(midnight - 3_600_000);
  });
});

describe('free week dates', () => {
  it('counts 7 days from the day after install: install Dec 10, free Dec 11 to 17', () => {
    const start = trialStartAfter(new Date(2026, 11, 10, 15, 30).getTime());
    expect(start).toBe(new Date(2026, 11, 11).getTime());
    expect(start + PRO_TRIAL_MS).toBe(new Date(2026, 11, 18).getTime());
  });

  it('gives nothing on the install day: locked with ads until the week starts', () => {
    const ends = new Date(2026, 11, 18).getTime();
    const installDay = new Date(2026, 11, 10, 9).getTime();
    expect(isProOn({ active: false, trialEnds: ends }, installDay, true)).toBe(false);
    expect(isProAdFree({ active: false, trialEnds: ends }, installDay, true)).toBe(false);
    expect(isProAdFree({ active: false, trialEnds: ends }, new Date(2026, 11, 11).getTime(), true)).toBe(true);
    expect(trialDaysLeft(ends, installDay)).toBe(0);
    expect(trialDaysLeft(ends, new Date(2026, 11, 11, 9).getTime())).toBe(7);
    expect(trialDaysLeft(ends, new Date(2026, 11, 17, 9).getTime())).toBe(1);
    expect(trialDaysLeft(ends, ends)).toBe(0);
  });
});
