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

export type PushPrefs = { draws: boolean; times: boolean; timelines: boolean; views: boolean };
export const ALL_OFF: PushPrefs = { draws: false, times: false, timelines: false, views: false };
/** What onboarding and the main Settings switch turn on. */
export const ALL_ON: PushPrefs = { draws: true, times: true, timelines: true, views: true };
export const anyOn = (p: PushPrefs) => p.draws || p.times || p.timelines || p.views;

/** The saved choices, straight from storage. */
async function readPrefs(): Promise<PushPrefs> {
  const [draws, saved] = await Promise.all([
    AsyncStorage.getItem(STORAGE_KEYS.DRAW_NOTIFICATIONS),
    AsyncStorage.getItem(STORAGE_KEYS.PUSH_PREFS),
  ]);
  const d = draws === 'true';
  // Before 1.0.19 one switch sent draws and processing times together.
  const rest = saved ? (JSON.parse(saved) as Partial<PushPrefs> & { aor?: boolean }) : { times: d };
  const times = rest.times === true;
  // Up to 1.0.21 this alert was only for the same AOR month, saved as `aor`.
  const timelines = (rest.timelines ?? rest.aor) === true;
  // New in 1.0.22: on for anyone who already had an alert on.
  return { draws: d, times, timelines, views: rest.views ?? (d || times || timelines) };
}

/** Whether to link this phone to its shared timeline for view alerts. Read from storage, so it's right before `load`. */
export const wantsViewAlerts = (): Promise<boolean> => readPrefs().then((p) => p.views, () => false);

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
    draws: p.draws, times: p.times, timelines: p.timelines, views: p.views,
    // Minutes east of UTC, so the two Community alerts aren't sent at night. Only they need it.
    ...(p.timelines || p.views ? { utcOffset: -new Date().getTimezoneOffset() } : {}),
  });
}

type PushPrefsStore = {
  prefs: PushPrefs;
  /** The view alert as last saved (null until loaded); shareStore re-sends the shared timeline when it changes. */
  savedViews: boolean | null;
  loading: boolean;
  /** Reads saved prefs and re-registers so the server always has them. */
  load: () => Promise<void>;
  set: (change: Partial<PushPrefs>) => Promise<void>;
};

/** The change being sent, if any. */
let running: Promise<void> | null = null;
/** The launch-time sync. A change waits for it, so a late revoke can't undo a switch just turned on. */
let launchSync: Promise<unknown> = Promise.resolve();

/** Sends one set of choices to the server and saves it. False when it was refused, after saying why. */
async function apply(next: PushPrefs, prev: PushPrefs): Promise<boolean> {
  if (anyOn(next)) {
    const result = await register(next);
    if (!result.ok) {
      track('push_enable_failed', { reason: result.reason });
      if (result.reason === 'permission_denied') {
        Alert.alert(i18n.t('common.notificationsDisabled'), i18n.t('common.notifPermissionDenied'), [
          { text: i18n.t('common.cancel'), style: 'cancel' },
          { text: i18n.t('common.openSettings'), onPress: () => Linking.openSettings() },
        ]);
      } else {
        Alert.alert(i18n.t('common.notificationsUnavailable'), i18n.t(failureKey(result.reason)));
      }
      return false;
    }
  } else {
    // Off is always respected. If the server couldn't be told (offline), the token is kept and `load` tells it later.
    await unregisterPushNotifications();
  }
  if (anyOn(next) !== anyOn(prev)) track(anyOn(next) ? 'push_enabled' : 'push_disabled');
  await AsyncStorage.multiSet([
    [STORAGE_KEYS.DRAW_NOTIFICATIONS, next.draws ? 'true' : 'false'],
    [STORAGE_KEYS.PUSH_PREFS, JSON.stringify({ times: next.times, timelines: next.timelines, views: next.views })],
  ]);
  return true;
}

export const usePushPrefs = create<PushPrefsStore>((setState, get) => ({
  prefs: ALL_OFF,
  savedViews: null,
  loading: true,

  load: async () => {
    try {
      const prefs = await readPrefs();
      setState({ prefs, savedViews: prefs.views });
      // Off: finishes a turn-off the server never heard about. Does nothing when there is no token.
      launchSync = Promise.resolve(anyOn(prefs) ? register(prefs) : unregisterPushNotifications()).catch(() => {});
      await launchSync;
    } catch {
      // keep ALL_OFF
    } finally {
      setState({ loading: false });
    }
  },

  // Flip at once and do the push (un)registration behind it: the token fetch +
  // worker round trip took long enough that the toggle seemed to hang. Taps made
  // meanwhile are sent together afterwards. A failed enable flips back to what
  // the server last accepted and explains why.
  set: (change) => {
    let accepted = get().prefs;
    setState({ prefs: { ...accepted, ...change } });
    running ??= (async () => {
      try {
        await launchSync;
        let next: PushPrefs;
        do {
          next = get().prefs;
          if (!(await apply(next, accepted))) {
            setState({ prefs: accepted });
            return;
          }
          accepted = next;
          setState({ savedViews: next.views });
        } while (get().prefs !== next);
      } catch {
        setState({ prefs: accepted }); // unexpected throw: show the state we actually have
      } finally {
        running = null;
      }
    })();
    return running;
  },
}));

/** The new-draw alert alone (Notifications screen). */
export function useDrawNotifications() {
  const draws = usePushPrefs((s) => s.prefs.draws);
  const loading = usePushPrefs((s) => s.loading);
  const set = usePushPrefs((s) => s.set);
  return { enabled: draws, loading, toggle: () => set({ draws: !draws }) };
}
