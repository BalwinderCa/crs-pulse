import { create } from 'zustand';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { STORAGE_KEYS } from '@/constants';

type ProSeenStore = {
  /** Has this install ever opened the Pro page? null until read, so the crown never moves by mistake. */
  seen: boolean | null;
  load: () => Promise<void>;
  markSeen: () => Promise<void>;
};

/** Drives the header crown's animation, which stops for good once the Pro page has been opened. */
export const useProSeenStore = create<ProSeenStore>((set, get) => ({
  seen: null,

  load: async () => {
    if (get().seen !== null) return;
    const raw = await AsyncStorage.getItem(STORAGE_KEYS.PRO_SEEN).catch(() => 'true');
    // Opened while this was being read: that wins.
    if (get().seen === null) set({ seen: raw === 'true' });
  },

  markSeen: async () => {
    if (get().seen) return;
    set({ seen: true });
    await AsyncStorage.setItem(STORAGE_KEYS.PRO_SEEN, 'true').catch(() => {});
  },
}));
