// ─── Categories ──────────────────────────────────────────────────────────────

// User-facing filter categories on the Draws screen.
export const CATEGORIES = [
  'CEC',
  'General',
  'Healthcare',
  'STEM',
  'Trades',
  'French',
] as const;

// Every category the IRCC feed mapper (drawsStore.mapCategory) can emit. The
// filter set above is a curated subset; this is the full runtime domain so the
// `as Category` cast is sound and labels resolve for PNP/Agriculture/Education.
export const DRAW_CATEGORIES = [
  ...CATEGORIES,
  'PNP',
  'Agriculture',
  'Education',
  'Managers',
  'Transport',
  'Researchers',
  'Military Recruits',
] as const;

export type Category = (typeof DRAW_CATEGORIES)[number];

// Program the user's local profile targets — includes programs that map onto
// draw categories (FSW → General, FST → Trades) plus PNP.
export type ProgramCategory = Category | 'FSW' | 'FST';

// ─── Draws ───────────────────────────────────────────────────────────────────

export type Draw = {
  id: number;
  draw_number: number;
  date: string;
  category: Category | 'General';
  cutoff_score: number;
  invitations_issued: number;
  tie_breaking_rule: string | null;
  notes: string | null;
  created_at: string;
};

export type DrawFilter = 'last_month' | 'this_year' | 'all';

// ─── Dashboard ───────────────────────────────────────────────────────────────

export type DashboardData = {
  user_score: number;
  user_category: ProgramCategory;
  latest_draw: Draw;
  score_difference: number;
  prediction: Prediction;
  recent_draws: Draw[];
};

// ─── Analytics ───────────────────────────────────────────────────────────────

export type Analytics = {
  category: Category | 'all';
  average_cutoff: number;
  highest_cutoff: number;
  lowest_cutoff: number;
  total_draws: number;
  total_invitations: number;
  trend: 'rising' | 'falling' | 'stable';
  trend_percentage: number;
  chart_data: ChartDataPoint[];
};

export type ChartDataPoint = {
  date: string;
  cutoff: number;
  invitations: number;
};

// ─── Prediction ──────────────────────────────────────────────────────────────

export type PredictionStrength = 'strong' | 'moderate' | 'weak';

export type Prediction = {
  strength: PredictionStrength;
  label: string;
  description: string;
  score_needed: number | null;
  estimated_draws: number | null;
};

// ─── Navigation ──────────────────────────────────────────────────────────────

export type RootStackParamList = {
  Onboarding: undefined;
  Main: import('@react-navigation/native').NavigatorScreenParams<MainTabParamList> | undefined;
  Faq:  undefined;
  ReportIssue: undefined;
  MyProfile: undefined;
  Pro: { source: import('@/services/analyticsService').ProSource } | undefined;
  SinpCalculator: undefined;
  CrsCalculator: undefined;
  Calculators: undefined;
  /** `next`: start tracking a new application and file the decided one into history. */
  ApplicationSetup: { next: true; decidedDate: string | null; coprDate: string | null } | undefined;
  DocumentChecklist: undefined;
  DocumentChecklistDetail: { programId: string };
  FswCalculator: undefined;
  BcSirsCalculator: undefined;
  Notifications: undefined;
  ProcessingTimes: undefined;
  /** One shared Community timeline; `id` is `mine` for the user's own. */
  /** `from: 'mine'` when opened from My timeline, so the back link names it. */
  CommunityTimeline: { id: string; from?: 'mine' };
};

export type MainTabParamList = {
  Dashboard: undefined;
  /** `community`: open that sub-tab filtered to an AOR month (from a tapped alert). */
  Timeline:  { community?: { aorMonth: string | null; at: number }; mine?: number } | undefined;
  Draws:     undefined;
  Analytics: undefined;
  Settings:  undefined;
};
