import * as Updates from 'expo-updates';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { STORAGE_KEYS } from '@/constants';
import { track } from '@/services/analyticsService';

/**
 * Applies an over-the-air update during the launch that finds it, while the
 * splash is still up. Native startup keeps `fallbackToCacheTimeout: 0`, so this
 * wait is bounded here: after `capMs` the app opens on the code it has, and a
 * download still running is applied on the next cold start, as before.
 */

/** The update fetched in time, or null if there is nothing to switch to. */
async function fetchNewUpdate(): Promise<string | null> {
  const check = await Updates.checkForUpdateAsync();
  if (!check.isAvailable) return null;
  const fetched = await Updates.fetchUpdateAsync();
  return fetched.isNew ? fetched.manifest.id : null;
}

/**
 * Resolves true when the app is reloading into a new update (the caller should
 * stop booting). `canReload` is asked after the download: a launch from a tapped
 * notification must not reload, which would lose the screen it opened.
 */
export async function applyUpdateAtLaunch(capMs: number, canReload: () => boolean): Promise<boolean> {
  if (__DEV__ || !Updates.isEnabled) return false;
  const started = Date.now();
  const waited = (outcome: 'updated' | 'none' | 'timeout' | 'error') =>
    track('update_wait', { outcome, wait_ms: Date.now() - started });
  let timer: ReturnType<typeof setTimeout> | undefined;
  try {
    const id = await Promise.race([
      fetchNewUpdate(),
      new Promise<'timeout'>((resolve) => { timer = setTimeout(() => resolve('timeout'), capMs); }),
    ]);
    waited(id === 'timeout' ? 'timeout' : id ? 'updated' : 'none');
    if (!id || id === 'timeout' || !canReload()) return false;
    // Reload into the same update only once, so one that fails to take can't loop.
    if ((await AsyncStorage.getItem(STORAGE_KEYS.OTA_RELOADED)) === id) return false;
    await AsyncStorage.setItem(STORAGE_KEYS.OTA_RELOADED, id);
    await Updates.reloadAsync();
    return true;
  } catch {
    waited('error');
    return false; // offline or the update server failed: boot normally
  } finally {
    clearTimeout(timer);
  }
}

export type ManualCheck = 'ready' | 'current';

/** The Settings button: look for an update and download it. Throws if either step fails. */
export async function downloadUpdate(): Promise<ManualCheck> {
  const check = await Updates.checkForUpdateAsync();
  if (!check.isAvailable && !check.isRollBackToEmbedded) return 'current';
  const fetched = await Updates.fetchUpdateAsync();
  return fetched.isNew || fetched.isRollBackToEmbedded ? 'ready' : 'current';
}
