import { create } from 'zustand';
import { Alert, Linking } from 'react-native';
import AsyncStorage from '@react-native-async-storage/async-storage';
import * as Notifications from 'expo-notifications';
import i18n from '@/i18n';
import { STORAGE_KEYS } from '@/constants';
import {
  registerForPushNotifications,
  unregisterPushNotifications,
  type PushRegisterFailure,
} from '@/services/pushService';
import { track } from '@/services/analyticsService';

Notifications.setNotificationHandler({
  handleNotification: async () => ({
    // `shouldShowAlert` is the SDK 52 field; `shouldShowBanner`/`shouldShowList`
    // are its SDK 53+ replacements. Setting all three keeps foreground display
    // working across the Expo upgrade without a behavioural change.
    shouldShowAlert:  true,
    shouldShowBanner: true,
    shouldShowList:   true,
    shouldPlaySound:  true,
    shouldSetBadge:   false,
  }),
});

// Track latest draw number so we don't duplicate alerts the server already sent
export async function syncLastSeenDraw(draws: { draw_number: number }[]) {
  try {
    const latestDraw = draws[0];
    if (!latestDraw) return;
    await AsyncStorage.setItem(STORAGE_KEYS.LAST_SEEN_DRAW, String(latestDraw.draw_number));
  } catch {}
}

export type PushPrefs = { draws: boolean; times: boolean; timelines: boolean };
export const ALL_OFF: PushPrefs = { draws: false, times: false, timelines: false };
/** What onboarding and the main Settings switch turn on. */
export const ALL_ON: PushPrefs = { draws: true, times: true, timelines: true };
export const anyOn = (p: PushPrefs) => p.draws || p.times || p.timelines;

function failureKey(reason: PushRegisterFailure): string {
  const map: Record<PushRegisterFailure, string> = {
    simulator: 'common.notifSimulator',
    expo_go: 'common.notifExpoGo',
    not_configured: 'common.notifNotConfigured',
    permission_denied: 'common.notifPermissionDenied',
    token_failed: 'common.notifTokenFailed',
    server_error: 'common.notifServerError',
  };
  return map[reason];
}

/** The device registers (with these prefs) while any alert is on, and revokes when all are off. */
async function register(p: PushPrefs) {
  // Every alert is free, so nothing about Pro is sent: a registration without it also lifts a limit
  // the worker stored for this token on an earlier version.
  return registerForPushNotifications({
    draws: p.draws, times: p.times, timelines: p.timelines,
    // Minutes east of UTC, so the timeline digest isn't sent at night. Only that alert needs it.
    ...(p.timelines ? { utcOffset: -new Date().getTimezoneOffset() } : {}),
  });
}

type PushPrefsStore = {
  prefs: PushPrefs;
  loading: boolean;
  /** Reads saved prefs and re-registers so the server always has them. */
  load: () => Promise<void>;
  set: (change: Partial<PushPrefs>) => Promise<void>;
};

let busy = false;

export const usePushPrefs = create<PushPrefsStore>((setState, get) => ({
  prefs: ALL_OFF,
  loading: true,

  load: async () => {
    try {
      const [draws, saved] = await Promise.all([
        AsyncStorage.getItem(STORAGE_KEYS.DRAW_NOTIFICATIONS),
        AsyncStorage.getItem(STORAGE_KEYS.PUSH_PREFS),
      ]);
      const d = draws === 'true';
      // Before 1.0.19 one switch sent draws and processing times together.
      const rest = saved ? (JSON.parse(saved) as Partial<PushPrefs> & { aor?: boolean }) : { times: d };
      const prefs = { draws: d, times: rest.times === true,
        // Up to 1.0.21 this alert was only for the same AOR month, saved as `aor`.
        timelines: (rest.timelines ?? rest.aor) === true };
      setState({ prefs });
      if (anyOn(prefs)) await register(prefs);
    } catch {
      // keep ALL_OFF
    } finally {
      setState({ loading: false });
    }
  },

  // Flip at once and do the push (un)registration behind it: the token fetch +
  // worker round trip took long enough that the toggle seemed to hang. A failed
  // enable flips back and explains why.
  set: async (change) => {
    if (busy) return;
    busy = true;
    const prev = get().prefs;
    const next = { ...prev, ...change };
    setState({ prefs: next });
    try {
      if (anyOn(next)) {
        const result = await register(next);
        if (!result.ok) {
          setState({ prefs: prev });
          track('push_enable_failed', { reason: result.reason });
          if (result.reason === 'permission_denied') {
            Alert.alert(i18n.t('common.notificationsDisabled'), i18n.t('common.notifPermissionDenied'), [
              { text: i18n.t('common.cancel'), style: 'cancel' },
              { text: i18n.t('common.openSettings'), onPress: () => Linking.openSettings() },
            ]);
          } else {
            Alert.alert(i18n.t('common.notificationsUnavailable'), i18n.t(failureKey(result.reason)));
          }
          return;
        }
      } else {
        await unregisterPushNotifications();
      }
      if (anyOn(next) !== anyOn(prev)) track(anyOn(next) ? 'push_enabled' : 'push_disabled');
      await AsyncStorage.multiSet([
        [STORAGE_KEYS.DRAW_NOTIFICATIONS, next.draws ? 'true' : 'false'],
        [STORAGE_KEYS.PUSH_PREFS, JSON.stringify({ times: next.times, timelines: next.timelines })],
      ]);
    } catch {
      setState({ prefs: prev }); // unexpected throw: show the state we actually have
    } finally {
      busy = false;
    }
  },
}));

/** The new-draw alert alone (Notifications screen). */
export function useDrawNotifications() {
  const draws = usePushPrefs((s) => s.prefs.draws);
  const loading = usePushPrefs((s) => s.loading);
  const set = usePushPrefs((s) => s.set);
  return { enabled: draws, loading, toggle: () => set({ draws: !draws }) };
}
