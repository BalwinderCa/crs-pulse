import React from 'react';
import { AccessibilityInfo, Alert, Text } from 'react-native';
import { act, fireEvent, render, waitFor } from '@testing-library/react-native';
import { AlertsSlide } from '@/features/onboarding/components/AlertsSlide';
import { registerForPushNotifications } from '@/services/pushService';
import { usePushPrefs } from '@/hooks/useDrawNotifications';
import { useDrawsStore } from '@/store/drawsStore';

jest.mock('@/services/pushService', () => ({ registerForPushNotifications: jest.fn(), unregisterPushNotifications: jest.fn() }));
jest.mock('@/services/analyticsService', () => ({ track: jest.fn(), setProFlag: jest.fn() }));

const register = registerForPushNotifications as jest.Mock;
const onDone = jest.fn();
const show = async () => {
  const ui = render(<AlertsSlide width={390} languageButton={<Text>Français</Text>} onDone={onDone} />);
  await act(async () => {});
  return ui;
};

describe('AlertsSlide', () => {
  beforeEach(() => {
    jest.clearAllMocks();
    jest.spyOn(AccessibilityInfo, 'isReduceMotionEnabled').mockResolvedValue(true);
    usePushPrefs.setState({ prefs: { draws: false, times: false, timelines: false, views: false }, loading: false });
    useDrawsStore.setState({ draws: [] });
  });

  it('turns every alert on with one tap, then moves on by itself, once', async () => {
    register.mockResolvedValue({ ok: true });
    const ui = await show();
    fireEvent.press(ui.getByText('alertsTurnOn'));
    await waitFor(() => ui.getByText('alertsOn'));
    expect(usePushPrefs.getState().prefs).toEqual({ draws: true, times: true, timelines: true, views: true });
    expect(onDone).not.toHaveBeenCalled(); // "Notifications are on" gets a moment
    await waitFor(() => expect(onDone).toHaveBeenCalledTimes(1), { timeout: 5000 });
    fireEvent.press(ui.getByText('getStarted'));
    expect(onDone).toHaveBeenCalledTimes(1);
  }, 20000);

  it('stays on the page when the permission is refused', async () => {
    jest.spyOn(Alert, 'alert').mockImplementation(() => {});
    register.mockResolvedValue({ ok: false, reason: 'permission_denied' });
    const ui = await show();
    fireEvent.press(ui.getByText('alertsTurnOn'));
    await waitFor(() => expect(Alert.alert).toHaveBeenCalled());
    await act(async () => { await new Promise((r) => setTimeout(r, 1100)); });
    expect(onDone).not.toHaveBeenCalled();
    ui.getByText('alertsTurnOn');
  }, 20000);

  it('Not now leaves alerts off and moves on', async () => {
    const ui = await show();
    fireEvent.press(ui.getByText('alertsNotNow'));
    expect(onDone).toHaveBeenCalledTimes(1);
    expect(register).not.toHaveBeenCalled();
  }, 20000);

  it('shows the latest real draw, never a made-up one', async () => {
    const empty = await show();
    empty.getByText('alertDrawFallback');
    empty.unmount();
    useDrawsStore.setState({ draws: [{ id: 1, draw_number: 460, category: 'CEC', cutoff_score: 511 } as never] });
    const ui = await show();
    ui.getByText('alertDrawBody');
    expect(ui.queryByText('alertDrawFallback')).toBeNull();
  }, 20000);
});
