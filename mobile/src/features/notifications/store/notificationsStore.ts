import { create } from 'zustand';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { STORAGE_KEYS } from '@/constants';

/**
 * Tracks what the user has already SEEN, so the app can badge what's new:
 *  • `seenDraw`       — latest draw number seen on the notifications page
 *    (separate from LAST_SEEN_DRAW, which the draws store syncs on every fetch
 *    for push de-duplication). Also marked by the Draws tab. Drives the bell and
 *    Draws tab dots (useHasUnseenDraw).
 *  • `seenProcessing` — IRCC processing-times `updated` label seen on the
 *    processing-times page. Drives the hamburger + menu-row badge.
 */

const FRESH_DRAW = '0';
const FRESH_PROCESSING = '';

type NotificationsStore = {
  seenDraw: number | null;
  seenProcessing: string | null;
  loaded: boolean;
  /** `freshInstall` (onboarding not done yet) starts the Draws, bell and processing-times dots lit, to nudge a look around. */
  load: (freshInstall?: boolean) => Promise<void>;
  markSeen: (drawNumber: number) => Promise<void>;
  markProcessingSeen: (updated: string) => Promise<void>;
  /** Resets the seen markers (used by "Reset All Data"). */
  clear: () => Promise<void>;
};

export const useNotificationsStore = create<NotificationsStore>((set) => ({
  seenDraw: null,
  seenProcessing: null,
  loaded: false,

  load: async (freshInstall = false) => {
    try {
      let [raw, proc] = await Promise.all([
        AsyncStorage.getItem(STORAGE_KEYS.NOTIFICATIONS_SEEN_DRAW),
        AsyncStorage.getItem(STORAGE_KEYS.NOTIFICATIONS_SEEN_PROCESSING),
      ]);
      if (freshInstall && raw === null && proc === null) {
        // Nothing seen yet: draw 0 and an empty label are older than anything real, so the dots show until
        // the person opens Draws / Notifications / Processing Times. Saved now so they survive a restart.
        [raw, proc] = [FRESH_DRAW, FRESH_PROCESSING];
        await AsyncStorage.multiSet([
          [STORAGE_KEYS.NOTIFICATIONS_SEEN_DRAW, raw],
          [STORAGE_KEYS.NOTIFICATIONS_SEEN_PROCESSING, proc],
        ]).catch(() => {});
      }
      set({ seenDraw: raw !== null ? parseInt(raw, 10) : null, seenProcessing: proc, loaded: true });
    } catch {
      set({ loaded: true });
    }
  },

  markSeen: async (drawNumber) => {
    set({ seenDraw: drawNumber });
    try {
      await AsyncStorage.setItem(STORAGE_KEYS.NOTIFICATIONS_SEEN_DRAW, String(drawNumber));
    } catch {}
  },

  markProcessingSeen: async (updated) => {
    set({ seenProcessing: updated });
    try {
      await AsyncStorage.setItem(STORAGE_KEYS.NOTIFICATIONS_SEEN_PROCESSING, updated);
    } catch {}
  },

  clear: async () => {
    set({ seenDraw: null, seenProcessing: null });
    try {
      await AsyncStorage.multiRemove([
        STORAGE_KEYS.NOTIFICATIONS_SEEN_DRAW,
        STORAGE_KEYS.NOTIFICATIONS_SEEN_PROCESSING,
      ]);
    } catch {}
  },
}));
