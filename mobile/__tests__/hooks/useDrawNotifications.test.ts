import { Alert } from 'react-native';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { ALL_OFF, ALL_ON, usePushPrefs } from '@/hooks/useDrawNotifications';
import { registerForPushNotifications, unregisterPushNotifications } from '@/services/pushService';
import { STORAGE_KEYS } from '@/constants';

jest.mock('@/services/pushService', () => ({
  registerForPushNotifications: jest.fn(),
  unregisterPushNotifications: jest.fn(),
}));
jest.mock('@/services/analyticsService', () => ({ track: jest.fn(), setProFlag: jest.fn() }));

const register = registerForPushNotifications as jest.Mock;
const unregister = unregisterPushNotifications as jest.Mock;
const prefs = () => usePushPrefs.getState().prefs;
const set = (c: Parameters<ReturnType<typeof usePushPrefs.getState>['set']>[0]) => usePushPrefs.getState().set(c);

/** A promise the test resolves by hand, to observe state while the network call is in flight. */
function deferred<T>() {
  let resolve!: (v: T) => void;
  const promise = new Promise<T>((r) => { resolve = r; });
  return { promise, resolve };
}

describe('usePushPrefs', () => {
  beforeEach(async () => {
    jest.clearAllMocks();
    await AsyncStorage.clear();
    jest.spyOn(Alert, 'alert').mockImplementation(() => {});
    usePushPrefs.setState({ prefs: ALL_OFF, savedViews: null, loading: true });
  });

  it('carries a pre-1.0.19 single switch over to draws + processing times', async () => {
    await AsyncStorage.setItem(STORAGE_KEYS.DRAW_NOTIFICATIONS, 'true');
    register.mockResolvedValue({ ok: true });
    await usePushPrefs.getState().load();
    expect(prefs()).toEqual({ draws: true, times: true, timelines: false, views: true }); // the view alert joins alerts already on
    expect(register).toHaveBeenCalledWith({ draws: true, times: true, timelines: false, views: true, utcOffset: expect.any(Number) });
  });

  it('registers and saves the shared-timelines alert', async () => {
    register.mockResolvedValue({ ok: true });
    await set({ timelines: true });
    expect(register).toHaveBeenCalledWith({ draws: false, times: false, timelines: true, views: false, utcOffset: expect.any(Number) });
    expect(JSON.parse((await AsyncStorage.getItem(STORAGE_KEYS.PUSH_PREFS))!)).toEqual({ times: false, timelines: true, views: false });
  });

  it('turns every alert on, then off, in one tap each', async () => {
    register.mockResolvedValue({ ok: true });
    await set({ draws: true });
    await set(ALL_ON);
    expect(register).toHaveBeenLastCalledWith({ draws: true, times: true, timelines: true, views: true, utcOffset: expect.any(Number) });
    await set(ALL_OFF);
    expect(prefs()).toEqual(ALL_OFF);
    expect(unregister).toHaveBeenCalledTimes(1);
    expect(await AsyncStorage.getItem(STORAGE_KEYS.DRAW_NOTIFICATIONS)).toBe('false');
    expect(JSON.parse((await AsyncStorage.getItem(STORAGE_KEYS.PUSH_PREFS))!)).toEqual({ times: false, timelines: false, views: false });
  });

  it('carries the old same-AOR-month alert over', async () => {
    await AsyncStorage.setItem(STORAGE_KEYS.PUSH_PREFS, JSON.stringify({ times: false, aor: true }));
    register.mockResolvedValue({ ok: true });
    await usePushPrefs.getState().load();
    expect(prefs()).toEqual({ draws: false, times: false, timelines: true, views: true });
  });

  it('flips on immediately, before registration finishes', async () => {
    const pending = deferred<{ ok: true }>();
    register.mockReturnValue(pending.promise);
    const done = set({ draws: true });
    expect(prefs().draws).toBe(true); // no wait for the network
    pending.resolve({ ok: true });
    await done;
    expect(prefs().draws).toBe(true);
    expect(await AsyncStorage.getItem(STORAGE_KEYS.DRAW_NOTIFICATIONS)).toBe('true');
  });

  it('flips back and explains when enabling fails', async () => {
    register.mockResolvedValue({ ok: false, reason: 'permission_denied' });
    await set({ draws: true });
    expect(prefs().draws).toBe(false);
    expect(Alert.alert).toHaveBeenCalled();
    expect(await AsyncStorage.getItem(STORAGE_KEYS.DRAW_NOTIFICATIONS)).toBeNull();
  });

  it('revokes only when the last alert goes off', async () => {
    register.mockResolvedValue({ ok: true });
    unregister.mockResolvedValue(true);
    await set({ draws: true, times: true });
    await set({ draws: false });
    expect(unregister).not.toHaveBeenCalled();
    expect(register).toHaveBeenLastCalledWith({ draws: false, times: true, timelines: false, views: false });
    await set({ times: false });
    expect(unregister).toHaveBeenCalledTimes(1);
    expect(await AsyncStorage.getItem(STORAGE_KEYS.DRAW_NOTIFICATIONS)).toBe('false');
  });

  it('sends every switch tapped while the first is still in flight, together', async () => {
    const pending = deferred<{ ok: true }>();
    register.mockReturnValueOnce(pending.promise).mockResolvedValue({ ok: true });
    const done = set({ draws: true });
    void set({ times: true });
    void set({ timelines: true });
    expect(prefs()).toEqual({ draws: true, times: true, timelines: true, views: false });
    pending.resolve({ ok: true });
    await done;
    expect(register).toHaveBeenLastCalledWith(expect.objectContaining({ draws: true, times: true, timelines: true }));
    expect(JSON.parse((await AsyncStorage.getItem(STORAGE_KEYS.PUSH_PREFS))!)).toEqual({ times: true, timelines: true, views: false });
  });

  it('ends off when a switch is turned on and straight off again', async () => {
    register.mockResolvedValue({ ok: true });
    const done = set({ draws: true });
    void set({ draws: false });
    await done;
    expect(prefs()).toEqual(ALL_OFF);
    expect(await AsyncStorage.getItem(STORAGE_KEYS.DRAW_NOTIFICATIONS)).not.toBe('true');
  });

  it('tells the server at the next launch about a turn-off it missed', async () => {
    register.mockResolvedValue({ ok: true });
    await set(ALL_ON);
    unregister.mockResolvedValue(false); // offline
    await set(ALL_OFF);
    expect(prefs()).toEqual(ALL_OFF);
    unregister.mockClear();
    await usePushPrefs.getState().load();
    expect(unregister).toHaveBeenCalledTimes(1);
  });
});
