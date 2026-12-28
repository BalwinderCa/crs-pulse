import { AppState, Platform } from 'react-native';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { ADMOB_APP_OPEN_AD_UNIT, ADMOB_INTERSTITIAL_AD_UNIT, MONETIZATION_ENABLED, STORAGE_KEYS } from '@/constants';
import { isAdFree, useAdFreeStore } from '@/store/adFreeStore';
import { isProAdFree, useProStore } from '@/store/proStore';
import { track } from '@/services/analyticsService';

// `require` is provided by the Metro runtime; declare it for the TS compiler.
declare const require: (module: string) => unknown;

interface AppOpenAdHandle {
  addAdEventListener: (type: string, listener: (err?: unknown) => void) => () => void;
  load: () => void;
  show: () => void;
}

interface AdsModule {
  default: () => { initialize: () => Promise<unknown> };
  AppOpenAd?: { createForAdRequest: (unitId: string) => AppOpenAdHandle };
  InterstitialAd?: { createForAdRequest: (unitId: string) => AppOpenAdHandle };
  AdEventType?: { LOADED: string; ERROR: string; CLOSED: string; OPENED: string };
  TestIds?: { APP_OPEN?: string; INTERSTITIAL?: string };
}

/**
 * react-native-google-mobile-ads is a NATIVE module — it only exists in a
 * custom dev/EAS build, never in Expo Go or a JS-only client.
 */
function loadAdsModule(): AdsModule | null {
  try {
    return require('react-native-google-mobile-ads') as AdsModule;
  } catch {
    return null;
  }
}

/**
 * Resolves once the app is in the foreground ('active'). iOS only presents the
 * App Tracking Transparency prompt while the app is active — requesting it
 * during launch/splash (a non-active state) makes the system silently skip the
 * dialog, leaving the status 'undetermined' and no IDFA ever granted. We wait
 * for the active state (resolving immediately if already active) before asking.
 */
function whenAppActive(): Promise<void> {
  if (AppState.currentState === 'active') return Promise.resolve();
  return new Promise((resolve) => {
    const sub = AppState.addEventListener('change', (state) => {
      if (state === 'active') {
        sub.remove();
        resolve();
      }
    });
  });
}

/**
 * Initializes the Google Mobile Ads SDK WITHOUT the ATT prompt — the
 * splash-screen app-open ad needs the SDK before the app is 'active', which is
 * the state ATT waits for. The native SDK's own initialize() is idempotent, so
 * this is safe to call from both entry points. Never rejects: when the native
 * module is missing or init fails, ads simply never render.
 */
function initSdk(): Promise<void> {
  const mod = loadAdsModule();
  if (!mod) return Promise.resolve();
  try {
    return mod
      .default()
      .initialize()
      .then(() => undefined)
      .catch(() => undefined);
  } catch {
    return Promise.resolve(); // native module present but unusable
  }
}

/**
 * Initializes the Google Mobile Ads SDK at app boot and, on iOS, requests the
 * ATT permission first (once the app is active) so ad attribution is in place.
 * Safe to call repeatedly — the SDK is only initialized once.
 */
export async function initAds(): Promise<void> {
  try {
    if (Platform.OS === 'ios') {
      // Defer until the app is foreground-active so the ATT dialog actually shows.
      await whenAppActive();

      const { getTrackingPermissionsAsync, requestTrackingPermissionsAsync } = require(
        'expo-tracking-transparency',
      ) as {
        getTrackingPermissionsAsync: () => Promise<{ status: string; canAskAgain: boolean }>;
        requestTrackingPermissionsAsync: () => Promise<{ status: string }>;
      };

      // Only prompt when the system will actually present the dialog; re-asking
      // after a decision is a no-op that the OS ignores.
      const current = await getTrackingPermissionsAsync();
      if (current.status === 'undetermined' && current.canAskAgain) {
        await requestTrackingPermissionsAsync();
      }
    }

    await initSdk();
  } catch {
    // Native module unavailable or init failed — ads will stay hidden.
  }
}

/** Show the splash ad on every Nth cold launch, not every one. */
const APP_OPEN_EVERY_N_LAUNCHES = 2;

/**
 * Counts this cold launch and reports whether it is an ad launch — true on
 * every 2nd, so odd-numbered launches boot straight through with no splash hold.
 *
 * Consumes the turn, so call it exactly once per launch. Fails CLOSED: if
 * storage is unavailable we skip the ad rather than risk holding the splash on
 * every single launch.
 */
export async function takeAppOpenAdTurn(): Promise<boolean> {
  try {
    const raw = await AsyncStorage.getItem(STORAGE_KEYS.APP_OPEN_LAUNCHES);
    const count = (parseInt(raw ?? '0', 10) || 0) + 1;
    await AsyncStorage.setItem(STORAGE_KEYS.APP_OPEN_LAUNCHES, String(count));
    return count % APP_OPEN_EVERY_N_LAUNCHES === 0;
  } catch {
    return false;
  }
}

/** Absolute ceiling on a *displayed* ad — see showAppOpenAd. */
const SHOW_CEILING_MS = 60_000;

/** Google treats a loaded app open ad as stale after 4 hours; never show one older. */
const LATE_AD_TTL_MS = 4 * 60 * 60 * 1000;

function appOpenUnitId(mod: AdsModule): string {
  // Debug builds always serve Google's test unit, never a live one.
  if (__DEV__) return mod.TestIds?.APP_OPEN ?? '';
  return Platform.OS === 'ios' ? ADMOB_APP_OPEN_AD_UNIT.ios : ADMOB_APP_OPEN_AD_UNIT.android;
}

/**
 * An app open ad that loaded after the splash had already given up on it. AdMob
 * counts it as a matched request either way, so dropping it wastes the fill;
 * instead it is held and shown the next time the user returns to the app.
 */
let lateAd: { ad: AppOpenAdHandle; loadedAt: number } | null = null;
let resumeSub: { remove: () => void } | null = null;

function holdLateAd(ad: AppOpenAdHandle, loadMs: number): void {
  track('ad_late', { format: 'app_open', load_ms: Math.round(loadMs) });
  lateAd = { ad, loadedAt: Date.now() };
  if (resumeSub) return;
  // Only a return from 'background' counts. 'inactive' → 'active' also happens
  // when the ATT dialog or a system sheet closes, and an ad there would land on
  // a user who never left the app.
  let prev = AppState.currentState;
  resumeSub = AppState.addEventListener('change', (state) => {
    const from = prev;
    prev = state;
    if (state === 'active' && from === 'background') showLateAd();
  });
}

function showLateAd(): void {
  const held = lateAd;
  lateAd = null;
  resumeSub?.remove();
  resumeSub = null;
  if (!held || Date.now() - held.loadedAt > LATE_AD_TTL_MS) return;
  try {
    held.ad.show();
    track('ad_shown', { format: 'app_open', placement: 'resume' });
  } catch {
    // A stale or already-used ad: nothing to show.
  }
}

/**
 * Loads and shows a full-screen AdMob *app open* ad over the splash screen, and
 * resolves once it is dismissed. This is the only ad format Google allows on a
 * launch screen.
 *
 * Resolves `false` — immediately or at `timeoutMs` — whenever there is nothing
 * to show: no native module, no configured unit id, no fill, or a slow load.
 * The caller hides the splash the moment this resolves, so the timeout is the
 * hard cap on how long a user can be held on the logo. A request still in
 * flight at the cap keeps running: if it loads, the ad is held for the user's
 * next return to the app (see holdLateAd) instead of being thrown away.
 */
export function showAppOpenAd(timeoutMs: number): Promise<boolean> {
  const mod = loadAdsModule();
  const unitId = mod ? appOpenUnitId(mod) : '';
  if (!mod?.AppOpenAd || !mod.AdEventType || !unitId) return Promise.resolve(false);
  const { AdEventType } = mod;

  return new Promise<boolean>((resolve) => {
    let settled = false;
    // ponytail: one guard for every exit (timeout, error, close) — an app-open
    // ad that resolves twice, or never, strands the user on the splash.
    const finish = (shown: boolean) => {
      if (settled) return;
      settled = true;
      clearTimeout(timer);
      resolve(shown);
    };

    let timer = setTimeout(() => finish(false), timeoutMs);
    const unsubscribe: (() => void)[] = [];
    const detach = () => unsubscribe.splice(0).forEach((off) => off());

    initSdk()
      .then(() => {
        if (settled) return; // timed out while the SDK was starting
        const ad = mod.AppOpenAd!.createForAdRequest(unitId);
        const requestedAt = Date.now();
        unsubscribe.push(
          ad.addAdEventListener(AdEventType.LOADED, () => {
            if (settled) {
              // The splash already gave up on this request.
              detach();
              holdLateAd(ad, Date.now() - requestedAt);
              return;
            }
            // Past this point the ad owns the screen, so the load cap no longer
            // applies — only CLOSED (or an error) releases the splash. The much
            // longer ceiling is the backstop for an ad that shows but never
            // reports CLOSED: losing the splash mid-ad beats hanging on it.
            clearTimeout(timer);
            timer = setTimeout(() => finish(false), SHOW_CEILING_MS);
            try {
              ad.show();
              track('ad_shown', { format: 'app_open', placement: 'launch' });
            } catch {
              finish(false);
            }
          }),
          ad.addAdEventListener(AdEventType.ERROR, () => {
            detach();
            finish(false);
          }),
          ad.addAdEventListener(AdEventType.CLOSED, () => {
            detach();
            finish(true);
          }),
        );
        ad.load();
      })
      .catch(() => finish(false));
  });
}


/** Every this-many-th Community timeline a user opens shows an interstitial. */
export const INTERSTITIAL_EVERY = 3;
let interstitial: AppOpenAdHandle | null = null;
let interstitialAt = 0;
/** AdMob drops a loaded interstitial after an hour; stop just short of that. */
const INTERSTITIAL_MAX_AGE_MS = 55 * 60 * 1000;
let interstitialLoading = false;

function interstitialUnitId(mod: AdsModule): string {
  if (__DEV__) return mod.TestIds?.INTERSTITIAL ?? '';
  return Platform.OS === 'ios' ? ADMOB_INTERSTITIAL_AD_UNIT.ios : ADMOB_INTERSTITIAL_AD_UNIT.android;
}

function preloadInterstitial(mod: AdsModule, unitId: string): void {
  if (interstitial && Date.now() - interstitialAt > INTERSTITIAL_MAX_AGE_MS) interstitial = null;
  if (interstitial || interstitialLoading || !mod.InterstitialAd || !mod.AdEventType) return;
  interstitialLoading = true;
  const { AdEventType } = mod;
  initSdk()
    .then(() => {
      const ad = mod.InterstitialAd!.createForAdRequest(unitId);
      const offs = [
        ad.addAdEventListener(AdEventType.LOADED, () => { interstitialLoading = false; interstitial = ad; interstitialAt = Date.now(); }),
        ad.addAdEventListener(AdEventType.ERROR, () => { interstitialLoading = false; offs.forEach((off) => off()); }),
      ];
      ad.load();
    })
    .catch(() => { interstitialLoading = false; });
}

/** The unit to use if this user gets full-screen ads inside the app, else null. */
function interstitialAds(): { mod: AdsModule; unitId: string } | null {
  if (!MONETIZATION_ENABLED || isAdFree(useAdFreeStore.getState().until) || isProAdFree(useProStore.getState())) return null;
  const mod = loadAdsModule();
  const unitId = mod ? interstitialUnitId(mod) : '';
  return mod?.InterstitialAd && mod.AdEventType && unitId ? { mod, unitId } : null;
}

/** Load the next interstitial, so it is ready by the time it is due. */
function prepareInterstitial(): void {
  const ads = interstitialAds();
  if (ads) preloadInterstitial(ads.mod, ads.unitId);
}

/** Call when Analytics gets focus, so the ad is ready by the time Your Plan is tapped. */
export const preparePlanAd = prepareInterstitial;

/** Call when the Reset All Data dialog opens. */
export const prepareResetAd = prepareInterstitial;

/**
 * Call once a reset has finished and its dialog is off screen (iOS can't present an
 * ad over a closing modal). Shows an interstitial if one is ready and resolves when
 * it is closed, or straight away without one, so the result message comes after it.
 */
export function showResetAd(): Promise<void> {
  const ads = interstitialAds();
  const ad = interstitial && Date.now() - interstitialAt <= INTERSTITIAL_MAX_AGE_MS ? interstitial : null;
  if (!ads || !ad) return Promise.resolve();
  interstitial = null;
  return new Promise((resolve) => {
    try {
      // Counted when it opens: a refused ad reports ERROR and may not reject show().
      ad.addAdEventListener(ads.mod.AdEventType!.OPENED, () => track('ad_shown', { format: 'interstitial', placement: 'reset' }));
      ad.addAdEventListener(ads.mod.AdEventType!.CLOSED, () => resolve());
      ad.addAdEventListener(ads.mod.AdEventType!.ERROR, () => resolve());
      Promise.resolve(ad.show()).catch(() => resolve());
    } catch { resolve(); }
  });
}

/**
 * Call each time the user switches to Your Plan (not when it is already open):
 * shows an interstitial every time one is ready, and never makes the user wait.
 * Switching back to Draws must stay ad-free: AdMob allows at most one
 * interstitial per two user actions.
 */
export function showPlanAd(): void {
  const ads = interstitialAds();
  if (!ads) return;
  const ad = interstitial && Date.now() - interstitialAt <= INTERSTITIAL_MAX_AGE_MS ? interstitial : null;
  if (ad) {
    interstitial = null;
    try {
      ad.show();
      track('ad_shown', { format: 'interstitial', placement: 'plan' });
    } catch {}
  }
  preloadInterstitial(ads.mod, ads.unitId);
}

/** Timelines opened since the last interstitial; saved, so closing the app doesn't start over. */
const openedCount = async (): Promise<number> =>
  parseInt((await AsyncStorage.getItem(STORAGE_KEYS.COMMUNITY_VIEWS)) ?? '0', 10) || 0;

/**
 * Call when the Community feed opens: if the next timeline is due an ad, load it
 * now, or someone who opens one timeline per visit would never have it ready.
 */
export async function prepareCommunityAd(): Promise<void> {
  const ads = interstitialAds();
  if (ads && (await openedCount().catch(() => 0)) >= INTERSTITIAL_EVERY - 1) preloadInterstitial(ads.mod, ads.unitId);
}

// One open at a time, so two quick ones can't both read the same count.
let counting: Promise<unknown> = Promise.resolve();

/**
 * Call each time the user opens someone else's Community timeline. Every 3rd one
 * shows a full-screen interstitial and starts the count again. The ad is preloaded
 * one open ahead; if it isn't ready, the user isn't kept waiting and the next open
 * tries again. Fails closed: without storage there's no ad.
 */
export function countCommunityView(): Promise<void> {
  const next = counting.then(async () => {
    const ads = interstitialAds();
    if (!ads) return;
    let count = (await openedCount()) + 1;
    if (count >= INTERSTITIAL_EVERY && interstitial) {
      const ad = interstitial;
      interstitial = null;
      count = 0;
      try {
        ad.show();
        track('ad_shown', { format: 'interstitial' });
      } catch {}
    }
    await AsyncStorage.setItem(STORAGE_KEYS.COMMUNITY_VIEWS, String(count));
    if (count >= INTERSTITIAL_EVERY - 1) preloadInterstitial(ads.mod, ads.unitId);
  }).catch(() => {});
  counting = next;
  return next;
}
