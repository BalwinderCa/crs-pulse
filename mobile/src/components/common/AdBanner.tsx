import { useEffect, useRef, useState } from 'react';
import { Dimensions, Image, Platform, StyleSheet, View } from 'react-native';
import { Text } from '@/components/common/AppText';
import { useIsFocused } from '@react-navigation/native';
import { useTranslation } from 'react-i18next';
import {
  ADMOB_BANNER_AD_UNIT,
  ADMOB_NATIVE_AD_UNIT,
  MONETIZATION_ENABLED,
} from '@/constants';
import { borderRadius, palette, spacing, typography } from '@/theme';
import { useColors } from '@/hooks/useColors';
import { track } from '@/services/analyticsService';
import { isAdFree, useAdFreeStore } from '@/store/adFreeStore';
import { useIsProAdFree } from '@/store/proStore';

// `require` is provided by the Metro runtime; declare it for the TS compiler
// (the project's tsconfig pulls no node types).
declare const require: (module: string) => unknown;

// react-native-google-mobile-ads is a NATIVE module — it only exists in a
// custom dev/EAS build, never in Expo Go or a JS-only client. Require it lazily
// and swallow the failure so those environments render nothing rather than
// crash. Until the app is rebuilt with the new native module, AdBanner no-ops.
interface LoadedNativeAd {
  headline: string;
  body: string;
  callToAction: string;
  advertiser: string | null;
  icon: { url: string } | null;
  destroy: () => void;
}

interface AdsModule {
  BannerAd: React.ComponentType<{
    unitId: string;
    size: string;
    onAdLoaded?: () => void;
    onAdFailedToLoad?: () => void;
  }>;
  BannerAdSize: { ANCHORED_ADAPTIVE_BANNER: string };
  TestIds: { ADAPTIVE_BANNER?: string; BANNER?: string; NATIVE?: string };
  NativeAd?: { createForAdRequest: (unitId: string) => Promise<LoadedNativeAd> };
  NativeAdView?: React.ComponentType<{
    nativeAd: LoadedNativeAd;
    style?: object;
    children: React.ReactNode;
  }>;
  NativeAsset?: React.ComponentType<{ assetType: string; children: React.ReactElement }>;
  NativeAssetType?: Record<string, string>;
}

let ads: AdsModule | null = null;
try {
  ads = require('react-native-google-mobile-ads') as AdsModule;
} catch {
  ads = null;
}

const BANNER_UNIT_ID =
  __DEV__ && ads?.TestIds
    ? ads.TestIds.ADAPTIVE_BANNER ?? ads.TestIds.BANNER ?? ''
    : Platform.OS === 'ios'
      ? ADMOB_BANNER_AD_UNIT.ios
      : ADMOB_BANNER_AD_UNIT.android;

// Native ads only run when a native-format unit id is configured for the
// platform; otherwise we keep serving the plain banner. In __DEV__ the SDK's
// test native unit is used, but only if a real one is configured for release —
// so an unconfigured platform behaves the same in dev and prod.
const NATIVE_CONFIGURED =
  Platform.OS === 'ios' ? !!ADMOB_NATIVE_AD_UNIT.ios : !!ADMOB_NATIVE_AD_UNIT.android;
const NATIVE_UNIT_ID = !NATIVE_CONFIGURED
  ? ''
  : __DEV__
    ? ads?.TestIds?.NATIVE ?? ''
    : Platform.OS === 'ios'
      ? ADMOB_NATIVE_AD_UNIT.ios
      : ADMOB_NATIVE_AD_UNIT.android;

const VISIBILITY_POLL_MS = 500;
// Start loading just before the slot scrolls in, so the ad is usually there by
// the time the user reaches it instead of pushing rows down in front of them.
const PRELOAD_MARGIN = 200;

/**
 * True once the referenced view has been on screen (or within PRELOAD_MARGIN
 * below it) while its screen was focused. A list mounts slots many screens
 * ahead of the viewport; requesting an ad for each on mount meant only ~17% of
 * loaded native ads were ever shown (AdMob show rate, 2026-10-13).
 */
function useSeenOnScreen(enabled: boolean): [React.RefObject<View | null>, boolean] {
  const ref = useRef<View>(null);
  const focused = useIsFocused();
  const [seen, setSeen] = useState(false);

  useEffect(() => {
    if (!enabled || seen || !focused) return undefined;
    const check = () =>
      ref.current?.measureInWindow((_x, y, width, height) => {
        const windowHeight = Dimensions.get('window').height;
        // width is 0 (or undefined) until the view is laid out and attached.
        if (width > 0 && y + height > 0 && y < windowHeight + PRELOAD_MARGIN) setSeen(true);
      });
    check();
    const id = setInterval(check, VISIBILITY_POLL_MS);
    return () => clearInterval(id);
  }, [enabled, seen, focused]);

  return [ref, seen];
}

/**
 * A single AdMob ad slot — a native ad rendered in our own card when a native
 * ad unit is configured for the platform, otherwise an anchored-adaptive
 * banner. The ad is requested only once the slot reaches the screen. Renders
 * nothing when monetization is off, when the native module is unavailable,
 * when the ad fails to fill, or while the user has earned ad-free time.
 *
 * `reserve` holds the card's height while it loads. Use it above other content, so a late ad can't
 * push a row away from under someone's finger (and turn that tap into an ad click).
 */
export function AdBanner({ reserve = false }: { reserve?: boolean }) {
  const [failed, setFailed] = useState(false);
  // Off for Pro, and while a rewarded ad's "3 days without ads" reward is running.
  const rewarded = useAdFreeStore((st) => isAdFree(st.until));
  const adFree = useIsProAdFree() || rewarded;
  const enabled = MONETIZATION_ENABLED && !!ads && !failed && !adFree;
  const [ref, seen] = useSeenOnScreen(enabled);

  if (!enabled || !ads) return null;
  // collapsable={false} keeps this a real native view, so it can be measured.
  if (!seen) return <View ref={ref} collapsable={false} style={reserve ? s.reserved : s.sentinel} />;
  if (NATIVE_UNIT_ID && ads.NativeAd && ads.NativeAdView) return <NativeAdCard reserve={reserve} />;

  if (!BANNER_UNIT_ID || !ads.BannerAd || !ads.BannerAdSize) return null;
  const { BannerAd, BannerAdSize } = ads;
  return (
    <View style={s.wrap}>
      <BannerAd
        unitId={BANNER_UNIT_ID}
        size={BannerAdSize.ANCHORED_ADAPTIVE_BANNER}
        onAdLoaded={() => track('ad_shown', { format: 'banner' })}
        onAdFailedToLoad={() => setFailed(true)}
      />
    </View>
  );
}

function NativeAdCard({ reserve }: { reserve: boolean }) {
  const { t } = useTranslation();
  const colors = useColors();
  const [ad, setAd] = useState<LoadedNativeAd | null>(null);
  const [noFill, setNoFill] = useState(false);

  useEffect(() => {
    let loaded: LoadedNativeAd | null = null;
    let cancelled = false;
    ads!.NativeAd!.createForAdRequest(NATIVE_UNIT_ID)
      .then((next) => {
        loaded = next;
        if (cancelled) {
          next.destroy();
        } else {
          setAd(next);
          track('ad_shown', { format: 'native' });
        }
      })
      .catch(() => { if (!cancelled) setNoFill(true); }); // no fill: the slot stays empty
    return () => {
      cancelled = true;
      loaded?.destroy();
    };
  }, []);

  if (!ad) return reserve && !noFill ? <View style={s.reserved} /> : null;

  const AdView = ads!.NativeAdView!;
  const Asset = ads!.NativeAsset!;
  const assetTypes = ads!.NativeAssetType ?? {};
  return (
    <View style={s.wrap}>
      <AdView
        nativeAd={ad}
        style={[s.card, { backgroundColor: colors.surfaceCard, borderColor: colors.border }]}
      >
        {/* Padding lives on this inner view, not on NativeAdView: padding on the
            native view shifted its children right without shrinking them, so the
            badge and button overflowed the ad's bounds (AdMob validator:
            "Advertiser assets outside native ad view"). */}
        <View style={s.inner}>
        <View style={s.row}>
          {ad.icon ? (
            <Asset assetType={assetTypes.ICON ?? 'icon'}>
              <Image source={{ uri: ad.icon.url }} style={s.icon} />
            </Asset>
          ) : null}
          <View style={s.copy}>
            <Asset assetType={assetTypes.HEADLINE ?? 'headline'}>
              <Text numberOfLines={1} style={[s.headline, { color: colors.textPrimary }]}>
                {ad.headline}
              </Text>
            </Asset>
            <Asset assetType={assetTypes.BODY ?? 'body'}>
              <Text numberOfLines={2} style={[s.body, { color: colors.textSecondary }]}>
                {ad.body}
              </Text>
            </Asset>
          </View>
          {/* AdMob policy: the ad must always carry a visible "Sponsored" label. */}
          <Text style={[s.badge, { color: colors.textMuted, borderColor: colors.border }]}>
            {t('common.sponsored')}
          </Text>
        </View>
        {ad.callToAction ? (
          <Asset assetType={assetTypes.CALL_TO_ACTION ?? 'callToAction'}>
            <Text style={s.cta}>{ad.callToAction}</Text>
          </Asset>
        ) : null}
        </View>
      </AdView>
    </View>
  );
}

const s = StyleSheet.create({
  sentinel: { height: 1 },
  // The native card's usual height (two-line body and a button).
  reserved: { height: 128, marginVertical: spacing.sm },
  wrap: { alignItems: 'center', justifyContent: 'center', marginVertical: spacing.sm },
  card: {
    width: '100%',
    borderRadius: borderRadius.md,
    borderWidth: 0.3,
    overflow: 'hidden',
  },
  inner: { padding: spacing.md, gap: spacing.sm },
  row: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm },
  icon: { width: 40, height: 40, borderRadius: borderRadius.sm },
  copy: { flex: 1 },
  headline: { fontSize: typography.base, fontWeight: typography.semibold },
  body: { fontSize: typography.sm },
  badge: {
    fontSize: typography.xs,
    borderWidth: 0.5,
    borderRadius: borderRadius.xs,
    paddingHorizontal: spacing.xs,
    paddingVertical: 1,
  },
  cta: {
    color: palette.white,
    backgroundColor: palette.blueMid,
    fontSize: typography.sm,
    fontWeight: typography.semibold,
    textAlign: 'center',
    paddingVertical: spacing.sm,
    borderRadius: borderRadius.sm,
    overflow: 'hidden',
  },
});
