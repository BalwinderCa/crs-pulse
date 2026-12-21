import AsyncStorage from '@react-native-async-storage/async-storage';
import { STORAGE_KEYS } from '@/constants';
import { isProAdFree, isProOn, proFrom, useProStore } from '@/store/proStore';

describe('Pro (paid only, no free week)', () => {
  it('opens features for subscribers, and where Pro cannot be bought', () => {
    expect(isProOn({ active: true }, Date.now(), true)).toBe(true);
    expect(isProOn({ active: false }, Date.now(), true)).toBe(false);
    expect(isProOn({ active: false }, Date.now(), false)).toBe(true);
  });

  it('removes ads only for subscribers', () => {
    expect(isProAdFree({ active: true }, Date.now(), true)).toBe(true);
    expect(isProAdFree({ active: false }, Date.now(), true)).toBe(false);
    expect(isProAdFree({ active: false }, Date.now(), false)).toBe(false);
  });

  it('reads the pro entitlement from RevenueCat customer info', () => {
    expect(proFrom({ entitlements: { active: {} } })).toEqual({ active: false, expires: null, productId: null, willRenew: false });
    expect(proFrom({ entitlements: { active: { pro: { expirationDate: '2027-01-01T00:00:00Z', productIdentifier: 'crspulse_pro_monthly', willRenew: true } } } }))
      .toEqual({ active: true, expires: Date.parse('2027-01-01T00:00:00Z'), productId: 'crspulse_pro_monthly', willRenew: true });
    expect(proFrom({ entitlements: { active: { pro: { expirationDate: null } } } })).toEqual({ active: true, expires: null, productId: null, willRenew: false });
  });

  it('starts unsubscribed with no trial state at all', async () => {
    await AsyncStorage.clear();
    await useProStore.getState().load();
    expect(useProStore.getState().active).toBe(false);
    expect('trialEnds' in useProStore.getState()).toBe(false);
    expect('startTrial' in useProStore.getState()).toBe(false);
  });

  it('an install with a free-week start saved by 1.0.20 gets no free week: it is just unsubscribed', async () => {
    await AsyncStorage.clear();
    await AsyncStorage.setItem(STORAGE_KEYS.PRO_STATE, JSON.stringify({ active: false }));
    await useProStore.getState().load();
    expect(isProAdFree(useProStore.getState(), Date.now(), true)).toBe(false);
    expect(isProOn(useProStore.getState(), Date.now(), true)).toBe(false);
  });

  it('a cached subscription still counts before RevenueCat answers', async () => {
    let store!: typeof import('@/store/proStore');
    let storage!: typeof AsyncStorage;
    jest.isolateModules(() => {
      storage = require('@react-native-async-storage/async-storage').default ?? require('@react-native-async-storage/async-storage');
      store = require('@/store/proStore');
    });
    await storage.clear();
    await storage.setItem(STORAGE_KEYS.PRO_STATE, JSON.stringify({ active: true, expires: null, productId: 'm', willRenew: true }));
    await store.useProStore.getState().load();
    expect(store.useProStore.getState().active).toBe(true);
    expect(store.isProAdFree(store.useProStore.getState())).toBe(true);
  });
});
