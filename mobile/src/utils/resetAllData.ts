import AsyncStorage from '@react-native-async-storage/async-storage';
import { STORAGE_KEYS } from '@/constants';
import { useProfileStore } from '@/store/profileStore';
import { useApplicationStore } from '@/store/applicationStore';
import { useCalculatorsStore } from '@/store/calculatorsStore';
import { useTimelineStore } from '@/store/timelineStore';
import { useNotificationsStore } from '@/features/notifications/store/notificationsStore';
import { useShareStore } from '@/features/community/shareStore';

/**
 * Wipes everything the user entered, on-device and off:
 *   - profile, calculator inputs, tracked application, timeline milestones,
 *     document-checklist progress, seen-draw markers (on-device);
 *   - a shared Community timeline (deleted server-side). Its key lives only on
 *     this device, so wiping the key without the delete would orphan the row.
 *
 * Alerts stay exactly as they were (choices and push registration): the main
 * switch in Settings is what turns them off.
 *
 * Each step is independently guarded — one failure must not abort the rest.
 * Every step still runs, and the promise then rejects if removing the shared
 * timeline or the raw keys failed, so the caller can tell the user to retry.
 */
export async function resetAllData(): Promise<void> {
  // In-memory store state (also persists defaults / removes keys).
  const results = await Promise.allSettled([
    // Deletes the shared timeline first; resolves false (key kept, retry possible) if the server didn't confirm.
    useShareStore.getState().stop(),
    useProfileStore.getState().reset(),
    useApplicationStore.getState().clear(),
    useCalculatorsStore.getState().clear(),
    useTimelineStore.getState().clearAll(),
    useNotificationsStore.getState().clear(),
  ]);
  const unshare = results[0];
  let failed = results.some((r) => r.status === 'rejected')
    || (unshare?.status === 'fulfilled' && unshare.value === false);

  // Remaining raw AsyncStorage keys with no dedicated store action.
  await AsyncStorage.multiRemove([
    STORAGE_KEYS.DOC_CHECKLIST,
    STORAGE_KEYS.LAST_SEEN_DRAW,
    STORAGE_KEYS.COMMUNITY_BLOCKED,
    STORAGE_KEYS.COMMUNITY_VIEWED,
  ]).catch(() => { failed = true; });

  if (failed) throw new Error('resetAllData: some steps failed');
}
