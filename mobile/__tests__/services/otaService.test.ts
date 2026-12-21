import { track } from '@/services/analyticsService';
import AsyncStorage from '@react-native-async-storage/async-storage';
import * as Updates from 'expo-updates';
import { applyUpdateAtLaunch, downloadUpdate } from '@/services/otaService';

jest.mock('expo-updates', () => ({
  isEnabled: true,
  checkForUpdateAsync: jest.fn(),
  fetchUpdateAsync: jest.fn(),
  reloadAsync: jest.fn(),
}));

jest.mock('@/services/analyticsService', () => ({ track: jest.fn(), setProFlag: jest.fn() }));
const tracked = () => (track as jest.Mock).mock.calls.map((c) => c[1].outcome);

const check = Updates.checkForUpdateAsync as jest.Mock;
const fetchUpdate = Updates.fetchUpdateAsync as jest.Mock;
const reload = Updates.reloadAsync as jest.Mock;
const yes = () => true;

describe('applyUpdateAtLaunch', () => {
  const dev = (global as { __DEV__?: boolean }).__DEV__;
  beforeAll(() => { (global as { __DEV__?: boolean }).__DEV__ = false; });
  afterAll(() => { (global as { __DEV__?: boolean }).__DEV__ = dev; });
  beforeEach(async () => {
    jest.clearAllMocks();
    await AsyncStorage.clear();
    check.mockResolvedValue({ isAvailable: true });
    fetchUpdate.mockResolvedValue({ isNew: true, manifest: { id: 'u1' } });
  });

  it('reloads into a new update, but only once for that update', async () => {
    expect(await applyUpdateAtLaunch(1000, yes)).toBe(true);
    expect(await applyUpdateAtLaunch(1000, yes)).toBe(false);
    expect(reload).toHaveBeenCalledTimes(1);
  });

  it('reports the reload from the run that follows it, since this one is torn down', async () => {
    await applyUpdateAtLaunch(1000, yes);
    expect(tracked()).toEqual([]);
    check.mockResolvedValue({ isAvailable: false });
    await applyUpdateAtLaunch(1000, yes);
    await applyUpdateAtLaunch(1000, yes);
    expect(tracked()).toEqual(['updated', 'none', 'none']);
  });

  it('reports an update it downloaded but held back', async () => {
    await applyUpdateAtLaunch(1000, () => false);
    expect(tracked()).toEqual(['held']);
  });

  it('boots normally with no update', async () => {
    check.mockResolvedValue({ isAvailable: false });
    expect(await applyUpdateAtLaunch(1000, yes)).toBe(false);
    expect(fetchUpdate).not.toHaveBeenCalled();
  });

  it('boots normally offline', async () => {
    check.mockRejectedValue(new Error('offline'));
    expect(await applyUpdateAtLaunch(1000, yes)).toBe(false);
  });

  it('gives up after the cap and never reloads later', async () => {
    let finish: (v: unknown) => void = () => {};
    fetchUpdate.mockReturnValue(new Promise((r) => { finish = r; }));
    expect(await applyUpdateAtLaunch(10, yes)).toBe(false);
    finish({ isNew: true, manifest: { id: 'u1' } });
    await new Promise((r) => setTimeout(r, 0));
    expect(reload).not.toHaveBeenCalled();
  });

  it('does not reload a launch that came from a notification', async () => {
    expect(await applyUpdateAtLaunch(1000, () => false)).toBe(false);
    expect(reload).not.toHaveBeenCalled();
  });
});

describe('downloadUpdate (the Settings button)', () => {
  beforeEach(() => jest.clearAllMocks());

  it('reports up to date without downloading', async () => {
    check.mockResolvedValue({ isAvailable: false });
    expect(await downloadUpdate()).toBe('current');
    expect(fetchUpdate).not.toHaveBeenCalled();
  });

  it('downloads a new update and leaves the restart to the user', async () => {
    check.mockResolvedValue({ isAvailable: true });
    fetchUpdate.mockResolvedValue({ isNew: true, manifest: { id: 'u2' } });
    expect(await downloadUpdate()).toBe('ready');
    expect(reload).not.toHaveBeenCalled();
  });

  it('applies a rollback to the built-in version', async () => {
    check.mockResolvedValue({ isAvailable: false, isRollBackToEmbedded: true });
    fetchUpdate.mockResolvedValue({ isNew: false, isRollBackToEmbedded: true });
    expect(await downloadUpdate()).toBe('ready');
  });

  it('throws when the check fails', async () => {
    check.mockRejectedValue(new Error('offline'));
    await expect(downloadUpdate()).rejects.toThrow('offline');
  });
});
