import { create } from 'zustand';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { STORAGE_KEYS } from '@/constants';

/** The two Home cards a brand-new install is nudged to open. */
export type HomeDot = 'calc' | 'track';
type Seen = Record<HomeDot, boolean>;

type HomeDotsStore = {
  /** null: no dots (an existing install). */
  seen: Seen | null;
  loaded: boolean;
  /** `freshInstall` (onboarding not done yet) lights both dots; saved now so they survive a restart. */
  load: (freshInstall: boolean) => Promise<void>;
  markSeen: (dot: HomeDot) => Promise<void>;
};

export const useHomeDotsStore = create<HomeDotsStore>((set, get) => ({
  seen: null,
  loaded: false,

  load: async (freshInstall) => {
    try {
      const raw = await AsyncStorage.getItem(STORAGE_KEYS.HOME_DOTS);
      let seen: Seen | null = raw ? (JSON.parse(raw) as Seen) : null;
      if (!seen && freshInstall) {
        seen = { calc: false, track: false };
        await AsyncStorage.setItem(STORAGE_KEYS.HOME_DOTS, JSON.stringify(seen)).catch(() => {});
      }
      set({ seen, loaded: true });
    } catch {
      set({ loaded: true });
    }
  },

  markSeen: async (dot) => {
    const cur = get().seen;
    if (!cur || cur[dot]) return;
    const next = { ...cur, [dot]: true };
    set({ seen: next });
    await AsyncStorage.setItem(STORAGE_KEYS.HOME_DOTS, JSON.stringify(next)).catch(() => {});
  },
}));

/** True while a new install hasn't opened that Home card. */
export const useHomeDot = (dot: HomeDot): boolean =>
  useHomeDotsStore((st) => st.loaded && !!st.seen && !st.seen[dot]);
