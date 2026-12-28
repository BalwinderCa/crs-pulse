import { differenceInCalendarDays, format, isValid, parseISO } from 'date-fns';
import type { Milestone, MilestoneType } from '@/store/timelineStore';

/**
 * Community timelines: what a shared timeline looks like, how the user's own
 * milestones become one, and the "typical pace" figures the feed shows.
 *
 * Privacy by construction: a shared timeline holds only milestone *types* and
 * day offsets from its first step, plus the month of the AOR (always, so
 * people can find others from the same month), plus, if the user allows it,
 * the month and year of each step. Exact dates go in unless the owner ticks Hide
 * exact dates (shares made before the tickbox stay without them). Notes and custom milestones never go in.
 */

/** Go live with a server behind it. Until then real users see the waitlist. */
export const COMMUNITY_LIVE = true;

/**
 * Whether Community shows at all: the Timeline tabs, the Share card and the
 * feed. Release builds keep the plain timeline until COMMUNITY_LIVE; dev
 * builds show it so the work can continue.
 */
export const communityVisible = (isDev: boolean = __DEV__): boolean => COMMUNITY_LIVE || isDev;

export type ProgramId = 'cec' | 'fsw' | 'fst' | 'pnp_ee' | 'pnp' | 'aip' | 'other';

/** Short program codes shown on cards; `other` is translated. */
export const PROGRAMS: { id: ProgramId; code: string }[] = [
  { id: 'cec', code: 'CEC' },
  { id: 'fsw', code: 'FSW' },
  { id: 'fst', code: 'FST' },
  { id: 'pnp_ee', code: 'PNP (EE)' },
  { id: 'pnp', code: 'PNP' },
  { id: 'aip', code: 'AIP' },
  { id: 'other', code: '' },
];

/** The tracker's application type → community program. */
export function programFromTypeId(typeId: string | undefined): ProgramId {
  switch (typeId) {
    case 'ee_cec': return 'cec';
    case 'ee_fsw': return 'fsw';
    case 'ee_fst': return 'fst';
    case 'ee_pnp': return 'pnp_ee';
    case 'pnp_paper': return 'pnp';
    case 'aip': return 'aip';
    default: return 'other';
  }
}

export type SharedStep = {
  type: Exclude<MilestoneType, 'Custom'>;
  /** Days since the timeline's first step. */
  day: number;
  /** "2026-03" when the owner chose to show months; absent otherwise. */
  month?: string;
  /** "2026-03-14", only when the owner didn't hide exact dates. */
  date?: string;
};

export type SharedTimeline = {
  id: string;
  alias: string;
  program: ProgramId;
  steps: SharedStep[];
  /** Days since the owner last updated it. */
  updatedDaysAgo: number;
  /** "2026-08": the month of the AOR, always shared once there is one. Never the day. */
  aorMonth?: string;
  /** A preset avatar id (see BuddyAvatar); the initial shows when absent. */
  avatar?: string;
  /** Added by CRS Pulse from the dashboard, not shared by its owner from the app. */
  byAdmin?: boolean;
  /** How many people opened it; the server sends it only from 10 up. */
  views?: number;
  isMine?: boolean;
};

// The journey every card draws as a track, in order. Each milestone type maps
// onto one of these stops; ADR has no stop of its own (it can come any time).
export const STOPS = ['ita', 'aor', 'bio', 'medical', 'ppr', 'decision'] as const;
export type Stop = (typeof STOPS)[number];

const STOP_OF: Partial<Record<MilestoneType, Stop>> = {
  'ITA': 'ita',
  'Application Submitted': 'ita',
  'AOR Received': 'aor',
  'Biometrics Requested': 'bio',
  'Biometrics Completed': 'bio',
  'Medical Requested': 'medical',
  'Medical Passed': 'medical',
  'Passport Requested': 'ppr',
  'Passport Submitted': 'ppr',
  'Passport Collected': 'ppr',
  'Portal 1': 'decision',
  'Portal 2': 'decision',
  'Final Decision': 'decision',
  'COPR': 'decision',
};

export const stopOf = (type: MilestoneType): Stop | undefined => STOP_OF[type];

/** Index into STOPS of the furthest stop reached, or -1. */
export function reachedIndex(t: SharedTimeline): number {
  return t.steps.reduce((max, s) => {
    const stop = stopOf(s.type);
    return stop ? Math.max(max, STOPS.indexOf(stop)) : max;
  }, -1);
}

/** The step the owner is at now: the latest one. */
export const currentStep = (t: SharedTimeline): SharedStep | undefined => t.steps[t.steps.length - 1];

export type Wait = { from: SharedStep; to: SharedStep; days: number };

/**
 * The waits between stages, oldest first: from the first day of each stop to the
 * first day of the next one reached, plus the time to the current step when that
 * is later (an ADR, or a passport already sent). Same-day stages leave no wait.
 */
export function stageWaits(t: SharedTimeline): Wait[] {
  const seen = new Set<Stop>();
  const last = currentStep(t);
  const points = t.steps.filter((step) => {
    const stop = stopOf(step.type);
    if (!stop || seen.has(stop)) return step === last;
    seen.add(stop);
    return true;
  });
  return points.slice(1)
    .map((to, i) => ({ from: points[i]!, to, days: to.day - points[i]!.day }))
    .filter((w) => w.days > 0);
}

/** The longest of those waits (the earlier one on a tie). */
export const longestWait = (waits: Wait[]): Wait | undefined =>
  waits.reduce<Wait | undefined>((max, w) => (!max || w.days > max.days ? w : max), undefined);

/**
 * The user's milestones as a shareable timeline. Custom milestones and notes are
 * dropped, future-dated steps are left out, and days count from the first step
 * (normally the ITA).
 */
export function toSharedSteps(
  milestones: Milestone[], showMonths: boolean, today: Date = new Date(), showDates = false,
): SharedStep[] {
  const dated = milestones
    .filter((m) => m.type !== 'Custom')
    .map((m) => ({ type: m.type as SharedStep['type'], date: parseISO(m.date) }))
    .filter((m) => isValid(m.date) && differenceInCalendarDays(today, m.date) >= 0)
    .sort((a, b) => a.date.getTime() - b.date.getTime());
  const first = dated[0];
  if (!first) return [];
  return dated.map((m) => {
    const step: SharedStep = { type: m.type, day: differenceInCalendarDays(m.date, first.date) };
    if (showMonths) step.month = format(m.date, 'yyyy-MM');
    // Local calendar day; toISOString() would shift an evening pick to the next day.
    if (showDates) step.date = format(m.date, 'yyyy-MM-dd');
    return step;
  });
}

// Same word lists as the worker's randomIdentity() (workers/push/src/community.ts); keep them in step.
const NAME_ADJ = ['Calm', 'Bright', 'Brave', 'Patient', 'Hopeful', 'Sunny', 'Quiet', 'Steady', 'Kind', 'Lucky', 'Gentle', 'Bold', 'Cheerful', 'Swift', 'Clever', 'Happy'];
const NAME_NOUN = ['Maple', 'Moose', 'Loon', 'Beaver', 'Otter', 'Pine', 'Lynx', 'Heron', 'Aurora', 'Cedar', 'Falcon', 'River', 'Birch', 'Puffin', 'Caribou', 'Lake'];
// The worker's name filter reads 0 1 3 4 5 7 as letters (look-alikes), so only these digits are used.
const NAME_DIGITS = '2689';

/** A handle like "CalmMaple2869" for Share my timeline's "Surprise me". */
export function randomAlias(rand: () => number = Math.random): string {
  const pick = <T,>(a: readonly T[]) => a[Math.floor(rand() * a.length)]!;
  let n = '';
  for (let i = 0; i < 4; i++) n += pick(NAME_DIGITS.split(''));
  return `${pick(NAME_ADJ)}${pick(NAME_NOUN)}${n}`;
}

/** The month ("2026-08") of the user's AOR, if it has happened. Never the day. */
export function sharedAorMonth(milestones: Milestone[], today: Date = new Date()): string | undefined {
  const aor = milestones
    .filter((m) => m.type === 'AOR Received')
    .map((m) => parseISO(m.date))
    .filter((d) => isValid(d) && differenceInCalendarDays(today, d) >= 0)
    .sort((a, b) => a.getTime() - b.getTime())[0];
  return aor ? format(aor, 'yyyy-MM') : undefined;
}

/** Median of the first day each stop was reached, over the timelines that reached it. */
export function typicalPace(timelines: SharedTimeline[]): { stop: Stop; day: number; n: number }[] {
  return STOPS.slice(1).flatMap((stop) => {
    const days = timelines
      .map((t) => t.steps.find((s) => stopOf(s.type) === stop)?.day)
      .filter((d): d is number => d !== undefined)
      .sort((a, b) => a - b);
    if (days.length === 0) return [];
    const mid = Math.floor(days.length / 2);
    const median = days.length % 2 ? days[mid]! : Math.round((days[mid - 1]! + days[mid]!) / 2);
    return [{ stop, day: median, n: days.length }];
  });
}
