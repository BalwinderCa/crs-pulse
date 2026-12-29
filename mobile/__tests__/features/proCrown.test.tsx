import React from 'react';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { AccessibilityInfo, Animated } from 'react-native';
import { act, render } from '@testing-library/react-native';
import { STORAGE_KEYS } from '@/constants';
import { ProCrown } from '@/features/pro/components/ProCrown';
import { useProSeenStore } from '@/features/pro/proSeenStore';

let mockFocused = true;
jest.mock('@react-navigation/native', () => ({ useIsFocused: () => mockFocused }));
jest.mock('@expo/vector-icons', () => ({ MaterialCommunityIcons: () => null }));

const stop = jest.fn();
const start = jest.fn();
let loop: jest.SpyInstance;

const show = async (reduceMotion = false) => {
  jest.spyOn(AccessibilityInfo, 'isReduceMotionEnabled').mockResolvedValue(reduceMotion);
  const view = render(<ProCrown color="#DC2626" />);
  await act(async () => { await Promise.resolve(); });
  await act(async () => { await Promise.resolve(); });
  return view;
};

beforeEach(async () => {
  jest.clearAllMocks();
  mockFocused = true;
  await AsyncStorage.clear();
  useProSeenStore.setState({ seen: null });
  loop = jest.spyOn(Animated, 'loop').mockReturnValue({ start, stop, reset: jest.fn() } as unknown as Animated.CompositeAnimation);
});
afterEach(() => { loop.mockRestore(); });

describe('header crown', () => {
  it('moves until the Pro page is opened, and never again after a restart', async () => {
    await show();
    expect(start).toHaveBeenCalledTimes(1);

    await act(async () => { await useProSeenStore.getState().markSeen(); });
    expect(stop).toHaveBeenCalled();
    expect(await AsyncStorage.getItem(STORAGE_KEYS.PRO_SEEN)).toBe('true');

    useProSeenStore.setState({ seen: null });
    start.mockClear();
    await show();
    expect(useProSeenStore.getState().seen).toBe(true);
    expect(start).not.toHaveBeenCalled();
  });

  it('stays still with Reduce Motion on', async () => {
    await show(true);
    expect(start).not.toHaveBeenCalled();
  });

  it('stays still on a tab that is not showing', async () => {
    mockFocused = false;
    await show();
    expect(start).not.toHaveBeenCalled();
  });
});
