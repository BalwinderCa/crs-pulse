import { Platform } from 'react-native';
import Constants from 'expo-constants';

export const APP_NAME = 'CRS Pulse';
// Single source of truth: the version declared in app.config.js, so this never
// drifts from the built binary.
export const APP_VERSION = Constants.expoConfig?.version ?? '1.0.1';

/** Play package name (app.config.js `android.package`). */
export const ANDROID_PACKAGE = 'com.crspulse.app';

/** Public store listing for this platform — what "Share App" sends. iOS is live;
 *  the Play listing resolves once the Android build is published. */
export const STORE_URL = Platform.OS === 'ios'
  ? 'https://apps.apple.com/ca/app/crs-pulse-ircc-tracker/id6784619403'
  : `https://play.google.com/store/apps/details?id=${ANDROID_PACKAGE}`;

export const PRIVACY_POLICY_URL =
  'https://www.crspulse.com/privacy';
/** Terms of Use (EULA) — required link on the IAP purchase surface (Apple 3.1.2).
 *  Served from the canonical domain (web/ builds terms.html → /terms), matching
 *  the privacy-policy host so both legal links share one stable origin. */
export const TERMS_OF_USE_URL = 'https://www.crspulse.com/terms';

export const CATEGORIES = ['CEC', 'General', 'Healthcare', 'STEM', 'Trades', 'French'] as const;

export const CATEGORY_LABELS: Record<string, string> = {
  CEC: 'Canadian Experience Class',
  General: 'No Category (General)',
  Healthcare: 'Healthcare Occupations',
  STEM: 'STEM Occupations',
  Trades: 'Trade Occupations',
  French: 'French Language Proficiency',
  PNP: 'Provincial Nominee Program',
  Agriculture: 'Agriculture & Agri-food',
  Education: 'Education Occupations',
  Managers: 'Senior Managers (Canadian Experience)',
  Transport: 'Transport Occupations',
  Researchers: 'Researchers (Canadian Experience)',
  'Military Recruits': 'Skilled Military Recruits',
};

export const CRS_MIN = 0;
export const CRS_MAX = 1200;

export const DRAW_FILTERS = [
  { label: 'Last Month', value: 'last_month' },
  { label: 'This Year', value: 'this_year' },
  { label: 'All Time', value: 'all' },
] as const;

export const PREDICTION_LABELS = {
  strong: 'High Chance',
  moderate: 'Moderate Chance',
  weak: 'Long Wait',
} as const;

export const SCORE_STATUS = {
  above: 'above',
  near: 'near',
  below: 'below',
} as const;

export const NEAR_THRESHOLD = 10;

/** GitHub-mirrored IRCC permanent-residence processing times (built by the
 *  ircc-mirror Action; canada.ca blocks worker/bot egress, GitHub runners pass). */
export const PROCESSING_TIMES_URL =
  'https://raw.githubusercontent.com/BalwinderCa/crs-pulse/main/data/processing-times.json';

/** Official IRCC "rounds of invitations" feed. The app fetches this directly
 *  (device IPs are accepted by canada.ca/Akamai, unlike datacenter egress). It
 *  carries both the draws and the pool composition (dd1..dd18 per round), so the
 *  pool is derived from it. The Immigration Levels Plan (annual, not in the
 *  feed) ships bundled in features/analytics/data/eePool.ts. */
export const IRCC_ROUNDS_FEED_URL =
  'https://www.canada.ca/content/dam/ircc/documents/json/ee_rounds_123_en.json';

export const STORAGE_KEYS = {
  USER_PROFILE: 'crs_pulse.user_profile',
  DRAWS_CACHE: 'crs_pulse.draws_cache_v2',
  PROCESSING_TIMES_CACHE: 'crs_pulse.processing_times_cache',
  // v2: pool is now derived live from the IRCC rounds feed (not the GitHub
  // mirror). Bumping the key invalidates stale pre-migration caches so existing
  // users re-derive fresh data instead of waiting out the 7-day window.
  EE_POOL_CACHE: 'crs_pulse.ee_pool_cache_v2',
  DRAW_NOTIFICATIONS: 'crs_pulse.draw_notifications_enabled',
  /** { times, aor } — the other two alerts; draws stays in DRAW_NOTIFICATIONS. */
  PUSH_PREFS: 'crs_pulse.push_prefs',
  LAST_SEEN_DRAW: 'crs_pulse.last_seen_draw_number',
  PUSH_TOKEN: 'crs_pulse.push_token',
  ONBOARDING_SEEN: 'crs_pulse.onboarding_seen',
  /** Id of the over-the-air update the app last reloaded into at launch. */
  OTA_RELOADED: 'crs_pulse.ota_reloaded',
  /** How long the launch that reloaded had waited, until the next run reports it. */
  OTA_WAIT_MS: 'crs_pulse.ota_wait_ms',
  TRACKED_APPLICATION: 'crs_pulse.tracked_application',
  APPLICATION_HISTORY: 'crs_pulse.application_history',
  CALCULATOR_INPUTS: 'crs_pulse.calculator_inputs',
  DOC_CHECKLIST: 'crs_pulse.doc_checklist',
  NOTIFICATIONS_SEEN_DRAW: 'crs_pulse.notifications_seen_draw',
  NOTIFICATIONS_SEEN_PROCESSING: 'crs_pulse.notifications_seen_processing',
  REVIEW_PROMPTED: 'crs_pulse.review_prompted',
  REVIEW_MOMENTS: 'crs_pulse.review_moments',
  APP_OPEN_LAUNCHES: 'crs_pulse.app_open_launches',
  /** Set once the user tapped "I'm interested" on the Timeline Community tab. */
  COMMUNITY_INTEREST: 'crs_pulse.community_interest',
  /** Community share settings (alias, program, months on/off). Dev preview only until Community goes live. */
  COMMUNITY_SHARE: 'crs_pulse.community_share',
  /** This device's shared Community row: { id, key }. The key is what lets it update or delete the row. */
  COMMUNITY_OWNER: 'crs_pulse.community_owner',
  /** Community timeline ids this user blocked (hidden from their feed). */
  COMMUNITY_BLOCKED: 'crs_pulse.community_blocked',
  /** Timelines opened since the last Community interstitial. */
  COMMUNITY_VIEWS: 'crs_pulse.community_views',
  /** Ids of the Community timelines already counted as viewed by this device (each is sent once). */
  COMMUNITY_VIEWED: 'crs_pulse.community_viewed',
  /** Signature of the newest Community timeline seen on the Community tab (drives its red dot). */
  COMMUNITY_SEEN_TOP: 'crs_pulse.community_seen_top',
  /** Release mark of the Settings changes already seen (drives the one-time Settings tab dot). */
  SETTINGS_NEW_SEEN: 'crs_pulse.settings_new_seen',
  /** 'true' once the Pro page has been opened (stops the header crown's animation). */
  PRO_SEEN: 'crs_pulse.pro_seen',
  /** Epoch ms until which ads are off, earned by watching a rewarded ad in Settings. */
  AD_FREE_UNTIL: 'crs_pulse.ad_free_until',
  /** Home cards a new install hasn't opened yet ({calc, track}: true once opened); absent = no dots (existing installs). */
  HOME_DOTS: 'crs_pulse.home_dots',
  /** Cached Pro state { active, expires } so boot (and the launch ad) knows before RevenueCat answers. */
  PRO_STATE: 'crs_pulse.pro_state',
} as const;

/**
 * Master monetization kill-switch. While `false` the app ships fully FREE:
 *   • no ads — AdMob never initializes (so no ATT prompt) and AdBanner renders nothing
 *   • the "Your Plan" analytics tab is unlocked for everyone
 *   • the paywall and "Upgrade to Premium" banner are hidden
 *
 * Set EXPO_PUBLIC_MONETIZATION_ENABLED=true in your env to enable ads + IAP.
 * Defaults to false when unset.
 */
export const MONETIZATION_ENABLED = process.env.EXPO_PUBLIC_MONETIZATION_ENABLED === 'true';

/**
 * AdMob banner ad-unit IDs (shown to free users; Premium removes ads).
 *
 * Set the EXPO_PUBLIC_ADMOB_BANNER_* env vars (wired in eas.json's production
 * env) to your real ad-unit IDs. When UNSET these are intentionally EMPTY: a
 * release build must NEVER fall back to Google's public *test* ad units — that
 * is an AdMob policy violation (and earns no revenue). AdBanner renders nothing
 * when the unit id is empty. In __DEV__ the AdBanner component forces the SDK's
 * built-in TestIds regardless of these values, so debug builds always serve
 * test ads (never live ones) without needing these set.
 */
export const ADMOB_BANNER_AD_UNIT = {
  android: process.env.EXPO_PUBLIC_ADMOB_BANNER_ANDROID || '',
  ios: process.env.EXPO_PUBLIC_ADMOB_BANNER_IOS || '',
} as const;

/**
 * AdMob *native* ad-unit IDs. Native ads render inside our own card UI (see
 * `AdBanner`) instead of a fixed Google banner. These are a SEPARATE ad-unit
 * type in AdMob — a banner unit id will not serve here. When empty the app
 * falls back to the banner unit above, so this can be rolled out per-platform.
 */
export const ADMOB_NATIVE_AD_UNIT = {
  android: process.env.EXPO_PUBLIC_ADMOB_NATIVE_ANDROID || '',
  ios: process.env.EXPO_PUBLIC_ADMOB_NATIVE_IOS || '',
} as const;

/** How long one watched rewarded ad kept the app ad-free (the offer was removed on 2026-11-14; periods already earned still run out). */
export const AD_FREE_MS = 3 * 24 * 60 * 60 * 1000;

/**
 * AdMob *app open* ad-unit IDs — the ONLY ad format Google permits on a launch
 * / splash screen (a banner or interstitial painted over the splash is a policy
 * violation). Another SEPARATE ad-unit type in AdMob: a banner or native unit id
 * will not serve here. Empty means the splash never waits and no ad shows, so
 * this can be rolled out per-platform.
 */
// Full-screen ad between Community timelines (adsService.countCommunityView).
export const ADMOB_INTERSTITIAL_AD_UNIT = {
  android: process.env.EXPO_PUBLIC_ADMOB_INTERSTITIAL_ANDROID || '',
  ios: process.env.EXPO_PUBLIC_ADMOB_INTERSTITIAL_IOS || '',
} as const;

export const ADMOB_APP_OPEN_AD_UNIT = {
  android: process.env.EXPO_PUBLIC_ADMOB_APP_OPEN_ANDROID || '',
  ios: process.env.EXPO_PUBLIC_ADMOB_APP_OPEN_IOS || '',
} as const;
