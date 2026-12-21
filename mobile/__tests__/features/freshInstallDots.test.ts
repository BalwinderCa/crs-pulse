import AsyncStorage from '@react-native-async-storage/async-storage';
import { useNotificationsStore } from '@/features/notifications/store/notificationsStore';
import { useHomeDotsStore } from '@/features/home/homeDotsStore';

const reset = () => {
  useNotificationsStore.setState({ seenDraw: null, seenProcessing: null, loaded: false });
  useHomeDotsStore.setState({ seen: null, loaded: false });
};

describe('fresh install red dots', () => {
  beforeEach(async () => { await AsyncStorage.clear(); reset(); });

  it('lights the draw and processing-times markers, and keeps them across a restart', async () => {
    await useNotificationsStore.getState().load(true);
    expect(useNotificationsStore.getState()).toMatchObject({ seenDraw: 0, seenProcessing: '', loaded: true });
    reset();
    await useNotificationsStore.getState().load(false);
    expect(useNotificationsStore.getState().seenDraw).toBe(0);
  });

  it('an existing install gets no markers', async () => {
    await useNotificationsStore.getState().load(false);
    expect(useNotificationsStore.getState().seenDraw).toBeNull();
  });

  it('home card dots start lit and clear one at a time, persistently', async () => {
    await useHomeDotsStore.getState().load(true);
    expect(useHomeDotsStore.getState().seen).toEqual({ calc: false, track: false });
    await useHomeDotsStore.getState().markSeen('calc');
    reset();
    await useHomeDotsStore.getState().load(false);
    expect(useHomeDotsStore.getState().seen).toEqual({ calc: true, track: false });
  });

  it('an existing install gets no home dots', async () => {
    await useHomeDotsStore.getState().load(false);
    expect(useHomeDotsStore.getState().seen).toBeNull();
    await useHomeDotsStore.getState().markSeen('calc');
    expect(useHomeDotsStore.getState().seen).toBeNull();
  });
});
