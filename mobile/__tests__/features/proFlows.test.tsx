import React from 'react';
import { act, fireEvent, render, waitFor } from '@testing-library/react-native';
import AsyncStorage from '@react-native-async-storage/async-storage';
import Toast from 'react-native-toast-message';
import { isProAdFree, useProStore } from '@/store/proStore';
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
      { identifier: '$rc_lifetime', packageType: 'LIFETIME', product: { identifier: 'l', price: 54.99, priceString: 'CA$54.99' } },
    ] } }),
    checkTrialOrIntroductoryPriceEligibility: async () => ({}),
    purchasePackage: (p: unknown) => mockBuy(p),
  },
}));

const unpaid = () => ({ active: false, loaded: true });
const set = (st: object) => act(() => { useProStore.setState(st); });

beforeAll(() => { process.env.EXPO_PUBLIC_RC_IOS_KEY = 'test'; process.env.EXPO_PUBLIC_RC_ANDROID_KEY = 'test'; });
beforeEach(async () => {
  jest.clearAllMocks();
  await AsyncStorage.clear();
  useProStore.setState({ active: false, expires: null, productId: null, willRenew: false });
});

describe('buying Pro', () => {
  async function paywall() {
    useProStore.setState(unpaid());
    const ui = render(<ProScreen />);
    await waitFor(() => expect(ui.getByText('CA$24.99')).toBeTruthy());
    expect(ui.getByText('CA$3.99')).toBeTruthy();
    fireEvent.press(ui.getByText('yearly'));
    await act(async () => { fireEvent.press(ui.getByText('buyYear')); });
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
    expect(isProAdFree(useProStore.getState())).toBe(true);
  });

  it('sells the one-time purchase without renewal wording, then has nothing to manage', async () => {
    mockBuy.mockResolvedValue({});
    useProStore.setState(unpaid());
    const ui = render(<ProScreen />);
    await waitFor(() => expect(ui.getByText('CA$54.99')).toBeTruthy());
    // Lifetime is chosen until another plan is tapped, and the renewal line follows the plan.
    expect(ui.getByText('noRenewal')).toBeTruthy();
    fireEvent.press(ui.getByText('monthly'));
    expect(ui.getByText('renewsMonthly')).toBeTruthy();
    expect(ui.queryByText('noRenewal')).toBeNull();
    fireEvent.press(ui.getByText('lifetime'));
    await act(async () => { fireEvent.press(ui.getByText('buyOnce')); });
    expect(mockBuy.mock.calls[0][0].identifier).toBe('$rc_lifetime');
    expect(track).toHaveBeenCalledWith('purchase_result', { plan: 'lifetime', outcome: 'success' });
    set({ active: true, expires: null, productId: 'l' });
    expect(ui.queryByText('manage')).toBeNull();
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
});
