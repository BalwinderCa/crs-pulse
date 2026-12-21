import React from 'react';
import { act, fireEvent, render } from '@testing-library/react-native';
import * as Updates from 'expo-updates';
import UpdatesCard from '@/features/profile/components/UpdatesCard';
import { track } from '@/services/analyticsService';

jest.mock('@/services/analyticsService', () => ({ track: jest.fn(), setProFlag: jest.fn() }));

const mock = Updates as unknown as {
  isEnabled: boolean;
  useUpdates: () => object;
  checkForUpdateAsync: jest.Mock;
  fetchUpdateAsync: jest.Mock;
  reloadAsync: jest.Mock;
};
const idle = { currentlyRunning: { isEmbeddedLaunch: true }, isChecking: false, isDownloading: false, isUpdatePending: false };
let state: object = idle;

describe('UpdatesCard', () => {
  beforeAll(() => { mock.useUpdates = () => state; });
  beforeEach(() => { jest.clearAllMocks(); state = idle; mock.isEnabled = true; mock.reloadAsync.mockResolvedValue(undefined); });
  const press = (el: Parameters<typeof fireEvent.press>[0]) => act(async () => { fireEvent.press(el); });

  it('has no check button where updates are off', () => {
    mock.isEnabled = false;
    const ui = render(<UpdatesCard />);
    expect(ui.getByText('unavailable')).toBeTruthy();
    expect(ui.queryByText('check')).toBeNull();
  });

  it('says up to date after a check that finds nothing', async () => {
    mock.checkForUpdateAsync.mockResolvedValue({ isAvailable: false });
    const ui = render(<UpdatesCard />);
    await press(ui.getByText('check'));
    expect(ui.getByText('current')).toBeTruthy();
    expect(track).toHaveBeenCalledWith('update_check', { outcome: 'current' });
  });

  it('downloads, then restarts only when asked', async () => {
    mock.checkForUpdateAsync.mockResolvedValue({ isAvailable: true });
    mock.fetchUpdateAsync.mockResolvedValue({ isNew: true });
    const ui = render(<UpdatesCard />);
    await press(ui.getByText('check'));
    expect(mock.reloadAsync).not.toHaveBeenCalled();
    await press(ui.getByText('restart'));
    expect(mock.reloadAsync).toHaveBeenCalledTimes(1);
  });

  it('shows a failure and lets the user try again', async () => {
    mock.checkForUpdateAsync.mockRejectedValue(new Error('offline'));
    const ui = render(<UpdatesCard />);
    await press(ui.getByText('check'));
    expect(ui.getByText('failed')).toBeTruthy();
    expect(ui.getByText('check')).toBeTruthy();
  });

  it('offers the restart for an update downloaded before any tap', () => {
    state = { ...idle, isUpdatePending: true };
    expect(render(<UpdatesCard />).getByText('restart')).toBeTruthy();
  });
});
