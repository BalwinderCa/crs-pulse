import PostHog from 'posthog-react-native';
import type { PostHogAutocaptureOptions } from 'posthog-react-native';
import type { PushRegisterFailure } from '@/services/pushService';

/**
 * Anonymous usage analytics (PostHog).
 *
 * What is sent: screen names, app lifecycle events (installed / opened /
 * backgrounded / updated), the custom events typed in `EventProperties`, and
 * taps described by component names and `ph-label` props only. Each
 * install gets a random PostHog ID, so DAU, retention and funnels work without
 * any account.
 *
 * Every event also carries `pro_active` (yes/no, see setProFlag) and a few app settings and progress
 * flags (theme, accent, language, font, notifications on, tracking an application, has milestones, has
 * shared a timeline) from services/appFlags. All are enums or yes/no, never content.
 *
 * What is never sent: calculator inputs, CRS scores, timeline or checklist
 * contents. There is no `identify()`, no person properties and no session
 * replay. Touch autocapture would by default record the tapped element's text
 * (`children`), which on the calculator screens is the user's own age, scores
 * or education, so `propsToCapture` is narrowed to explicit labels.
 *
 * Off in dev builds and when `EXPO_PUBLIC_POSTHOG_KEY` is unset.
 */

const API_KEY = process.env.EXPO_PUBLIC_POSTHOG_KEY?.trim() || null;
const HOST = process.env.EXPO_PUBLIC_POSTHOG_HOST?.trim() || 'https://us.i.posthog.com';

/** Exported for tests: babel-preset-expo inlines EXPO_PUBLIC_* at build time. */
export function createAnalytics(apiKey: string | null, dev: boolean): PostHog | null {
  if (dev || !apiKey) return null;
  return new PostHog(apiKey, {
    host: HOST,
    captureAppLifecycleEvents: true,
    enableSessionReplay: false,
    // Makes identify() a no-op, so no code path can attach data to a person.
    personProfiles: 'never',
    // PostHog reads these from expo-localization, which doesn't compile on
    // Xcode 26 at SDK 52 (non-exhaustive switch over calendar identifiers).
    // Hermes' Intl gives the same two values without a native module.
    customAppProperties: (properties) => {
      const { locale, timeZone } = Intl.DateTimeFormat().resolvedOptions();
      return { ...properties, $locale: locale, $timezone: timeZone };
    },
  });
}

export const analytics = createAnalytics(API_KEY, __DEV__);

export const ANALYTICS_AUTOCAPTURE: PostHogAutocaptureOptions = {
  // @react-navigation v7 isn't supported by PostHog's screen autocapture;
  // RootNavigator reports screens via trackScreen instead.
  captureScreens: false,
  captureTouches: true,
  propsToCapture: ['testID', 'ph-label'],
};

/**
 * Every custom event and the only properties it may carry. Adding one means
 * adding it here, which keeps profile data (scores, inputs, milestone or
 * checklist contents) from slipping in as an ad-hoc property.
 */
export type ReviewTrigger = 'checklist' | 'moments';
export type ProSource = 'header' | 'settings' | 'notice' | 'ended' | 'lock';
export type PlanKind = 'monthly' | 'yearly';

type EventProperties = {
  crs_calculated: undefined;
  push_enabled: undefined;
  push_disabled: undefined;
  push_enable_failed: { reason: PushRegisterFailure };
  milestone_added: undefined;
  checklist_item_checked: undefined;
  /** `placement` is set for app open ads only: at the splash, or held over to a resume. */
  ad_shown: { format: 'banner' | 'native' | 'app_open' | 'interstitial'; placement?: 'launch' | 'resume' };
  /** An app open ad that loaded after the splash cap; `load_ms` is its load time. */
  ad_late: { format: 'app_open'; load_ms: number };
  /** A tapped push. `draw_number` (public IRCC data) is set for new_draw pushes only. */
  push_opened: {
    type: 'new_draw' | 'processing_times' | 'app_update' | 'community' | 'other';
    draw_number?: number;
  };
  /**
   * The native rating sheet was requested: on a finished checklist, or on the
   * third good moment. The OS may still choose not to show it.
   */
  review_requested: { trigger: ReviewTrigger };
  /** "I'm interested" on the Timeline Community tab (waitlist for shared timelines). Once per install. */
  community_interest: undefined;
  paywall_viewed: { source: ProSource | 'other' };
  /** Subscribe was tapped and the store sheet requested. */
  purchase_started: { plan: PlanKind };
  /** How that purchase ended. `code` is RevenueCat's error name only: no price, receipt or ID. */
  purchase_result: { plan: PlanKind; outcome: 'success' | 'cancelled' | 'failed'; code?: string };
  restore_result: { outcome: 'restored' | 'none' | 'failed' };
  /** The paywall had no plans to sell. */
  plans_unavailable: { reason: 'empty' | 'error' };
  /** A locked control was tapped by someone without Pro. */
  pro_locked: { feature: 'times' | 'aor' | 'look' };
  onboarding_completed: { skipped: boolean };
  /** First input change on a visit. Which calculator only: never inputs or scores. */
  calculator_used: { calculator: 'fsw' | 'sinp' | 'bcpnp' };
  milestone_updated: undefined;
  milestone_removed: undefined;
  /** An application was saved in the tracker. No program or date. */
  application_saved: undefined;
  community_share_result: { action: 'share' | 'edit' | 'stop'; outcome: 'ok' | 'offline' | 'refused' | 'failed' };
  community_report_result: { outcome: 'sent' | 'failed' };
  /** How long a cold start waited under the splash for an over-the-air update. `held`: downloaded
   *  but not reloaded into (a notification launch). `updated` is sent after the reload. */
  update_wait: { outcome: 'updated' | 'held' | 'none' | 'timeout' | 'error'; wait_ms: number };
  /** The Settings "Check for updates" button. */
  update_check: { outcome: 'ready' | 'current' | 'failed' };
  /** A Draws row was tapped and the IRCC rounds page opened (fires only once the browser opens). Public draw data only. */
  draw_opened: { draw_number: number; category: string };
};

export type AnalyticsEvent = keyof EventProperties;

export function track<E extends AnalyticsEvent>(
  event: E,
  ...[properties]: EventProperties[E] extends undefined ? [] : [EventProperties[E]]
): void {
  if (!analytics) return;
  try {
    analytics.capture(event, properties);
  } catch {}
}

let lastPro: boolean | null = null;

/**
 * Marks every later event with `pro_active`: whether this install has an active Pro subscription.
 * It is a plain yes/no, so the dashboard can tell paid installs from free ones. It carries no
 * RevenueCat ID, price or plan, and nothing links the install to a person or a push token.
 */
export function setProFlag(active: boolean): void {
  if (!analytics || active === lastPro) return;
  lastPro = active;
  void Promise.resolve(analytics.register({ pro_active: active })).catch(() => {});
}

/** Plain settings and progress flags attached to every event (see services/appFlags). Values are enums or yes/no. */
export type AppFlags = Record<string, string | boolean>;
const flagState: AppFlags = {};

/** Merges `flags` into the properties every later event carries; sends nothing when none changed. */
export function setAppFlags(flags: AppFlags): void {
  if (!analytics) return;
  let changed = false;
  for (const [k, v] of Object.entries(flags)) {
    if (flagState[k] !== v) { flagState[k] = v; changed = true; }
  }
  if (changed) void Promise.resolve(analytics.register({ ...flagState })).catch(() => {});
}

let lastScreen: string | null = null;

/** Records a screen view. Route names only — params can carry user data. */
export function trackScreen(name: string | undefined): void {
  if (!analytics || !name || name === lastScreen) return;
  lastScreen = name;
  void analytics.screen(name).catch(() => {});
}
