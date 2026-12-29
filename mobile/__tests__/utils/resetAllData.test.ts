import AsyncStorage from '@react-native-async-storage/async-storage';
import { STORAGE_KEYS } from '@/constants';
import { resetAllData } from '@/utils/resetAllData';
import { useProfileStore, DEFAULT_PROFILE } from '@/store/profileStore';
import { useApplicationStore } from '@/store/applicationStore';
import { usePushPrefs } from '@/hooks/useDrawNotifications';
import { useShareStore } from '@/features/community/shareStore';
import { useTimelineStore } from '@/store/timelineStore';
import { useNotificationsStore } from '@/features/notifications/store/notificationsStore';

jest.mock('@/services/pushService', () => ({
  registerForPushNotifications: jest.fn().mockResolvedValue({ ok: true }),
  unregisterPushNotifications: jest.fn().mockResolvedValue(true),
}));

const TIMELINE_KEY = 'timeline_milestones';

const PREFS = { draws: true, times: false, timelines: true, views: true };
const SAVED = JSON.stringify({ times: false, timelines: true, views: true });

describe('resetAllData (H1) — full on-device wipe', () => {
  beforeEach(async () => {
    await AsyncStorage.clear();
    // Seed every store/key a user could have populated.
    await AsyncStorage.multiSet([
      [STORAGE_KEYS.DOC_CHECKLIST, JSON.stringify({ docA: true })],
      [STORAGE_KEYS.LAST_SEEN_DRAW, '417'],
      [STORAGE_KEYS.DRAW_NOTIFICATIONS, 'true'],
      [STORAGE_KEYS.PUSH_PREFS, SAVED],
    ]);
    usePushPrefs.setState({ prefs: PREFS, savedViews: true, loading: false });
    await useApplicationStore.getState().save({ categoryId: 'cec', typeId: 'std', appliedDate: null });
    await useTimelineStore.getState().add({ type: 'ITA', date: '2026-01-01', note: 'secret note' });
    await useNotificationsStore.getState().markSeen(417);
  });

  it('clears every store and every personal AsyncStorage key', async () => {
    await resetAllData();

    // In-memory store state
    expect(useApplicationStore.getState().application).toBeNull();
    expect(useTimelineStore.getState().milestones).toHaveLength(0);
    expect(useNotificationsStore.getState().seenDraw).toBeNull();
    expect(useProfileStore.getState().profile).toEqual(DEFAULT_PROFILE);

    // Persisted keys
    const keys = [
      STORAGE_KEYS.TRACKED_APPLICATION,
      STORAGE_KEYS.NOTIFICATIONS_SEEN_DRAW,
      STORAGE_KEYS.DOC_CHECKLIST,
      STORAGE_KEYS.LAST_SEEN_DRAW,
      TIMELINE_KEY,
    ];
    for (const k of keys) {
      expect(await AsyncStorage.getItem(k)).toBeNull();
    }
  });

  it('leaves the alerts exactly as they were, now and after a restart', async () => {
    const { unregisterPushNotifications } = require('@/services/pushService');
    await resetAllData();
    expect(unregisterPushNotifications).not.toHaveBeenCalled();
    expect(usePushPrefs.getState().prefs).toEqual(PREFS);

    usePushPrefs.setState({ prefs: { draws: false, times: false, timelines: false, views: false } });
    await usePushPrefs.getState().load();
    expect(usePushPrefs.getState().prefs).toEqual(PREFS);
  });

  it('rejects when the shared timeline could not be removed, after wiping everything else', async () => {
    const stop = jest.spyOn(useShareStore.getState(), 'stop').mockResolvedValueOnce(false);

    await expect(resetAllData()).rejects.toThrow();
    stop.mockRestore();

    expect(useApplicationStore.getState().application).toBeNull();
    expect(useTimelineStore.getState().milestones).toHaveLength(0);
    expect(await AsyncStorage.getItem(STORAGE_KEYS.DOC_CHECKLIST)).toBeNull();
  });

  it('rejects when the raw keys cannot be removed', async () => {
    const spy = jest.spyOn(AsyncStorage, 'multiRemove').mockRejectedValue(new Error('disk'));
    await expect(resetAllData()).rejects.toThrow();
    spy.mockRestore();
  });
});
