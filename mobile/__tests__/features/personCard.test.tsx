import React from 'react';
import { render } from '@testing-library/react-native';
import { PersonCard } from '@/features/community/components/TimelineCards';
import { longestWait, stageWaits, type SharedStep, type SharedTimeline } from '@/features/community/model';

const tl = (steps: [SharedStep['type'], number][]): SharedTimeline => ({
  id: 'x', alias: 'Calm Moose 26', program: 'cec', updatedDaysAgo: 0, steps: steps.map(([type, day]) => ({ type, day })),
});
const brief = (t: SharedTimeline) => stageWaits(t).map((w) => [w.from.type, w.to.type, w.days]);

describe('stageWaits', () => {
  it('measures from the first day of each stage to the next', () => {
    const t = tl([['ITA', 0], ['Application Submitted', 21], ['AOR Received', 24], ['Biometrics Completed', 33], ['Medical Passed', 41], ['Passport Requested', 152]]);
    expect(brief(t)).toEqual([
      ['ITA', 'AOR Received', 24], ['AOR Received', 'Biometrics Completed', 9],
      ['Biometrics Completed', 'Medical Passed', 8], ['Medical Passed', 'Passport Requested', 111],
    ]);
    expect(longestWait(stageWaits(t))?.days).toBe(111);
  });

  it('ends at the current step, even an ADR or a later step of the same stage', () => {
    expect(brief(tl([['ITA', 0], ['Medical Passed', 82], ['ADR', 160]]))).toEqual([['ITA', 'Medical Passed', 82], ['Medical Passed', 'ADR', 78]]);
    expect(brief(tl([['ITA', 0], ['Application Submitted', 30]]))).toEqual([['ITA', 'Application Submitted', 30]]);
  });

  it('skips an ADR in the middle, handles stages out of order and same-day stages', () => {
    expect(brief(tl([['ITA', 0], ['Medical Passed', 10], ['AOR Received', 30], ['Biometrics Completed', 30], ['ADR', 60], ['Passport Requested', 90]])))
      .toEqual([['ITA', 'Medical Passed', 10], ['Medical Passed', 'AOR Received', 20], ['Biometrics Completed', 'Passport Requested', 60]]);
  });

  it('has no wait with a single step', () => {
    expect(longestWait(stageWaits(tl([['ITA', 0]])))).toBeUndefined();
  });
});

describe('PersonCard', () => {
  it('shows the day, the latest step and the longest wait, but not the name', () => {
    const { getByText, queryByText, queryByLabelText } = render(<PersonCard timeline={tl([['ITA', 0], ['AOR Received', 24], ['Passport Requested', 352]])} />);
    for (const text of ['352', 'passportRequested', 'longestWait', 'waitDays']) expect(getByText(text)).toBeTruthy();
    // The name shows only once the timeline is opened.
    expect(queryByText('Calm Moose 26')).toBeNull();
    expect(queryByLabelText(/Calm Moose/)).toBeNull();
  });

  it('leaves the view count to the timeline page', () => {
    const t = tl([['ITA', 0], ['AOR Received', 24]]);
    expect(render(<PersonCard timeline={{ ...t, views: 40 }} />).queryByText(/40/)).toBeNull();
  });

  it('leaves the wait out when only one step is shared', () => {
    const { getByText, queryByText } = render(<PersonCard timeline={tl([['ITA', 0]])} />);
    expect(getByText('ita')).toBeTruthy();
    expect(queryByText('longestWait')).toBeNull();
  });

  it('draws nothing for a timeline without steps', () => {
    expect(render(<PersonCard timeline={tl([])} />).toJSON()).toBeNull();
  });
});
