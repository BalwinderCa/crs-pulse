import AsyncStorage from '@react-native-async-storage/async-storage';
import { STORAGE_KEYS } from '@/constants';
import { buildPushHeaders, unregisterPushNotifications } from '../../src/services/pushService';

describe('buildPushHeaders', () => {
  const original = process.env.EXPO_PUBLIC_PUSH_API_KEY;

  afterEach(() => {
    if (original === undefined) {
      delete process.env.EXPO_PUBLIC_PUSH_API_KEY;
    } else {
      process.env.EXPO_PUBLIC_PUSH_API_KEY = original;
    }
  });

  it('includes JSON content headers without API key', () => {
    delete process.env.EXPO_PUBLIC_PUSH_API_KEY;
    expect(buildPushHeaders()).toEqual({
      'Content-Type': 'application/json',
      Accept: 'application/json',
    });
  });

  it('adds Bearer auth when API key is provided', () => {
    expect(buildPushHeaders('test-secret-key').Authorization).toBe('Bearer test-secret-key');
  });
});

describe('unregisterPushNotifications', () => {
  const url = process.env.EXPO_PUBLIC_PUSH_URL;
  beforeEach(async () => {
    process.env.EXPO_PUBLIC_PUSH_URL = 'https://push.test';
    await AsyncStorage.setItem(STORAGE_KEYS.PUSH_TOKEN, 'ExpoPushToken[x]');
  });
  afterEach(() => {
    jest.restoreAllMocks();
    if (url === undefined) delete process.env.EXPO_PUBLIC_PUSH_URL; else process.env.EXPO_PUBLIC_PUSH_URL = url;
  });

  it('forgets the token once the server has', async () => {
    jest.spyOn(global, 'fetch').mockResolvedValue({ ok: true, status: 200 } as Response);
    expect(await unregisterPushNotifications()).toBe(true);
    expect(await AsyncStorage.getItem(STORAGE_KEYS.PUSH_TOKEN)).toBeNull();
  });

  it('keeps the token to try again when the server refuses', async () => {
    jest.spyOn(global, 'fetch').mockResolvedValue({ ok: false, status: 503 } as Response);
    expect(await unregisterPushNotifications()).toBe(false);
    expect(await AsyncStorage.getItem(STORAGE_KEYS.PUSH_TOKEN)).toBe('ExpoPushToken[x]');
  });
});
