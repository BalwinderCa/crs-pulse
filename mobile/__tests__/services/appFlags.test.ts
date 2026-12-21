const mockSet = jest.fn();
jest.mock('@/services/analyticsService', () => ({ setAppFlags: (...a: unknown[]) => mockSet(...a), track: jest.fn(), setProFlag: jest.fn() }));

import { currentFlags, startAppFlags } from '../../src/services/appFlags';
import { useProfileStore, DEFAULT_PROFILE } from '../../src/store/profileStore';
import { useTimelineStore } from '../../src/store/timelineStore';
import { useShareStore } from '../../src/features/community/shareStore';

describe('appFlags', () => {
  beforeEach(() => {
    useProfileStore.setState({ profile: DEFAULT_PROFILE });
    useTimelineStore.setState({ milestones: [] });
    useShareStore.setState({ settings: null });
  });

  it('describes a fresh install with enums and yes/no values only', () => {
    expect(currentFlags()).toEqual({
      theme: 'system', accent: DEFAULT_PROFILE.accent_color, font: 'system', language: 'en',
      push_on: true, has_application: false, has_milestone: false, shared_timeline: false,
    });
    for (const v of Object.values(currentFlags())) expect(['string', 'boolean']).toContain(typeof v);
  });

  it('follows the theme, language and sharing state', () => {
    useProfileStore.setState({ profile: { ...DEFAULT_PROFILE, theme: 'dark', language: 'fr' } });
    useShareStore.setState({ settings: { alias: 'x', program: 'cec', showMonths: true, sharedAt: 'now' } as never });
    expect(currentFlags()).toMatchObject({ theme: 'dark', language: 'fr', shared_timeline: true });
  });

  it('sends on start and again when a store changes', () => {
    mockSet.mockClear();
    startAppFlags();
    expect(mockSet).toHaveBeenCalledTimes(1);
    useProfileStore.setState({ profile: { ...DEFAULT_PROFILE, theme: 'light' } });
    expect(mockSet).toHaveBeenLastCalledWith(expect.objectContaining({ theme: 'light' }));
  });
});
