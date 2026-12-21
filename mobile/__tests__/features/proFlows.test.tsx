import React from 'react';
import { act, fireEvent, render, waitFor } from '@testing-library/react-native';
import AsyncStorage from '@react-native-async-storage/async-storage';
import Toast from 'react-native-toast-message';
import { STORAGE_KEYS } from '@/constants';
import { isProAdFree, isProOn, useProStore } from '@/store/proStore';
import { ProEnded, ProNotice } from '@/features/pro/components/ProNotice';
import ProScreen from '@/features/pro/screens/ProScreen';
import { track } from '@/services/analyticsService';

jest.setTimeout(20000); // the first render is slow on CI with coverage on

const mockNav = { navigate: jest.fn(), goBack: jest.fn() };
const mockBuy = jest.fn();

jest.mock('@react-navigation/native', () => ({
  useNavigation: () => mockNav,
  useRoute: () => ({ params: { source: 'ended' } }),
}));
jest.mock('react-native-safe-area-context', () => ({ useSafeAreaInsets: () => ({ top: 0, bottom: 0, left: 0, right: 0 }) }));
jest.mock('@expo/vector-icons', () => ({ Ionicons: () => null, MaterialCommunityIcons: () => null }));
jest.mock('@/services/analyticsService', () => ({ track: jest.fn(), setProFlag: jest.fn() }));
jest.mock('react-native-purchases', () => ({
  __esModule: true,
  default: {
    getOfferings: async () => ({ current: { availablePackages: [
      { identifier: '$rc_monthly', packageType: 'MONTHLY', product: { identifier: 'm', price: 3.99, priceString: 'CA$3.99' } },
      { identifier: '$rc_annual', packageType: 'ANNUAL', product: { identifier: 'y', price: 24.99, priceString: 'CA$24.99' } },
    ] } }),
    checkTrialOrIntroductoryPriceEligibility: async () => ({}),
    purchasePackage: (p: unknown) => mockBuy(p),
  },
}));

const DAY = 86_400_000;
const inWeek = () => ({ active: false, trialEnds: Date.now() + 3 * DAY, loaded: true });
const weekOver = () => ({ active: false, trialEnds: Date.now() - DAY, loaded: true });
const set = (st: object) => act(() => { useProStore.setState(st); });
const both = () => render(<><ProNotice /><ProEnded /></>);
const flush = () => act(async () => { await Promise.resolve(); });

beforeAll(() => { process.env.EXPO_PUBLIC_RC_IOS_KEY = 'test'; process.env.EXPO_PUBLIC_RC_ANDROID_KEY = 'test'; });
beforeEach(async () => {
  jest.clearAllMocks();
  await AsyncStorage.clear();
  useProStore.setState({ active: false, trialEnds: null, expires: null, productId: null, willRenew: false });
});

describe('buying during the free week', () => {
  it('closes the free-week sheet and never shows the ended one, even after a later lapse', async () => {
    useProStore.setState(inWeek());
    const ui = both();
    await waitFor(() => expect(ui.getByText('noticeGift')).toBeTruthy());
    expect(ui.queryByText('endedTitle')).toBeNull();

    set({ active: true });
    await flush();
    expect(ui.queryByText('noticeGift')).toBeNull();

    set({ trialEnds: Date.now() - DAY });
    await flush();
    expect(ui.queryByText('endedTitle')).toBeNull();
    expect(isProAdFree(useProStore.getState())).toBe(true);

    ui.unmount();
    set({ active: false });
    const later = both();
    await flush();
    expect(later.queryByText('endedTitle')).toBeNull();
    expect(isProOn(useProStore.getState())).toBe(false);
    expect(isProAdFree(useProStore.getState())).toBe(false);
  });
});

describe('after the free week', () => {
  it('shows the ended sheet once; See plans opens the paywall', async () => {
    useProStore.setState(weekOver());
    const ui = both();
    await waitFor(() => expect(ui.getByText('endedTitle')).toBeTruthy());
    expect(ui.queryByText('noticeGift')).toBeNull();
    fireEvent.press(ui.getByText('noticeSee'));
    expect(mockNav.navigate).toHaveBeenCalledWith('Pro', { source: 'ended' });
    expect(await AsyncStorage.getItem(STORAGE_KEYS.PRO_ENDED_SEEN)).toBe('true');
    ui.unmount();
    const again = both();
    await flush();
    expect(again.queryByText('endedTitle')).toBeNull();
  });

  it('Not now dismisses it without leaving Home', async () => {
    useProStore.setState(weekOver());
    const ui = both();
    await waitFor(() => expect(ui.getByText('endedLater')).toBeTruthy());
    fireEvent.press(ui.getByText('endedLater'));
    await flush();
    expect(ui.queryByText('endedTitle')).toBeNull();
    expect(mockNav.navigate).not.toHaveBeenCalled();
  });

  async function paywall() {
    useProStore.setState(weekOver());
    const ui = render(<ProScreen />);
    await waitFor(() => expect(ui.getByText('CA$24.99')).toBeTruthy());
    expect(ui.getByText('CA$3.99')).toBeTruthy();
    fireEvent.press(ui.getByText('yearly'));
    await act(async () => { fireEvent.press(ui.getByText('subscribe')); });
    return ui;
  }

  it('buys the chosen plan, records it, and Pro opens', async () => {
    mockBuy.mockResolvedValue({});
    await paywall();
    expect(mockBuy.mock.calls[0][0].identifier).toBe('$rc_annual');
    expect(track).toHaveBeenCalledWith('paywall_viewed', { source: 'ended' });
    expect(track).toHaveBeenCalledWith('purchase_started', { plan: 'yearly' });
    expect(track).toHaveBeenCalledWith('purchase_result', { plan: 'yearly', outcome: 'success' });
    expect(mockNav.goBack).toHaveBeenCalled();
    // RevenueCat's listener then marks Pro active.
    set({ active: true, productId: 'y' });
    expect(isProOn(useProStore.getState())).toBe(true);
    expect(isProAdFree(useProStore.getState())).toBe(true);
  });

  it('stays on the paywall quietly when the user backs out', async () => {
    mockBuy.mockRejectedValue({ userCancelled: true });
    await paywall();
    expect(track).toHaveBeenCalledWith('purchase_result', { plan: 'yearly', outcome: 'cancelled' });
    expect(mockNav.goBack).not.toHaveBeenCalled();
    expect(Toast.show).not.toHaveBeenCalled();
  });

  it('tells the user and records the error name when a purchase fails', async () => {
    mockBuy.mockRejectedValue({ code: '3', userInfo: { readableErrorCode: 'PURCHASE_NOT_ALLOWED_ERROR' } });
    await paywall();
    expect(track).toHaveBeenCalledWith('purchase_result', { plan: 'yearly', outcome: 'failed', code: 'PURCHASE_NOT_ALLOWED_ERROR' });
    expect(mockNav.goBack).not.toHaveBeenCalled();
    expect(Toast.show).toHaveBeenCalled();
  });

  it('drops an open ended sheet as soon as Pro becomes active', async () => {
    useProStore.setState(weekOver());
    const ui = both();
    await waitFor(() => expect(ui.getByText('endedTitle')).toBeTruthy());
    set({ active: true });
    await flush();
    expect(ui.queryByText('endedTitle')).toBeNull();
  });
});
