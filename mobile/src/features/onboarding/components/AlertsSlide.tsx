import React, { useEffect, useRef } from 'react';
import { Animated, Image, Platform, StyleSheet, TouchableOpacity, View, useWindowDimensions } from 'react-native';
import Svg, { Defs, LinearGradient, Rect, Stop } from 'react-native-svg';
import { Ionicons } from '@expo/vector-icons';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useTranslation } from 'react-i18next';
import { Text } from '@/components/common/AppText';
import { palette, spacing, typography } from '@/theme';
import { useColors, useResolvedScheme } from '@/hooks/useColors';
import { useAccentColor } from '@/hooks/useAccentColor';
import { ALL_ON, anyOn, usePushPrefs } from '@/hooks/useDrawNotifications';
import { useDrawsStore } from '@/store/drawsStore';
import { BuddyAvatar } from '@/features/community/components/BuddyAvatar';
import { CARD_LOOP_MS, bobMotion, useLoops } from '../motion';
import { SoftGlow } from './SoftGlow';

/** Decorative Community avatars: id, distance from the centre line, top and size. */
const FACES: [id: string, dx: number, top: number, size: number][] = [
  ['b74030', -166, 29, 34], ['b20040', -105, 6, 29], ['b16022', -93, 56, 28], ['b31151', -28, 20, 56],
  ['b52071', 62, 7, 32], ['b01593', 72, 59, 25], ['b83380', 134, 31, 31],
];
const CARD_STAGGER_MS = 800;
const CARD_IN_MS = 540;
const CARD_OUT_MS = 8300;
const CLOCK = '9:41';
/** Long enough to read "Notifications are on" before Home opens by itself. */
const ON_PAUSE_MS = 900;

/** Onboarding's second page: sample alerts landing on a lock screen, and one button that turns every alert on. */
export function AlertsSlide({ width, languageButton, onDone }: {
  width: number;
  languageButton: React.ReactNode;
  onDone: () => void;
}) {
  const c = useColors();
  const dark = useResolvedScheme() === 'dark';
  const accent = useAccentColor();
  const insets = useSafeAreaInsets();
  const { height } = useWindowDimensions();
  const { t, i18n } = useTranslation();
  const on = usePushPrefs((st) => anyOn(st.prefs));
  const setPush = usePushPrefs((st) => st.set);
  const latest = useDrawsStore((st) => st.draws[0]);
  const loops = useLoops();

  // Leaves once, whether by a tap or by itself.
  const left = useRef(false);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  useEffect(() => () => { if (timer.current) clearTimeout(timer.current); left.current = true; }, []);
  const leave = () => {
    if (left.current) return;
    left.current = true;
    onDone();
  };
  /** Turns every alert on, then opens Home. If it was refused, the page stays, so they can retry or pick Not now. */
  const turnOn = async () => {
    await setPush(ALL_ON);
    if (left.current || !anyOn(usePushPrefs.getState().prefs)) return;
    timer.current = setTimeout(leave, ON_PAUSE_MS);
  };

  // Smaller phones drop the faces, then the date, so the alerts and the buttons always fit.
  const room = height - insets.top - insets.bottom;
  const showFaces = room >= 750;
  const small = room < 690;

  const page = dark ? c.surfacePrimary : palette.white;
  const cardBg = dark ? c.surfaceCard : palette.white;

  const cards = [
    { key: 'draw', badge: 'flash-outline', tint: palette.blueMid, title: t('onboarding.alertDraw'), when: t('onboarding.alertNow'),
      body: latest
        ? t('onboarding.alertDrawBody', { score: latest.cutoff_score, category: t(`categoryLabels.${latest.category}`) })
        : t('onboarding.alertDrawFallback') },
    { key: 'times', badge: 'time-outline', tint: '#B45309', title: t('onboarding.alertTimes'), when: t('onboarding.alertHours'),
      body: t('onboarding.alertTimesBody') },
    { key: 'timeline', badge: 'people-outline', tint: palette.purpleDeep, title: t('onboarding.alertTimeline'), when: t('onboarding.alertDay'),
      body: t('onboarding.alertTimelineBody') },
  ] as const;

  const cardMotion = (i: number) => {
    if (!loops) return null;
    const at = (ms: number) => ms / CARD_LOOP_MS;
    const start = i * CARD_STAGGER_MS + 1; // +1: an interpolation range has to increase
    const inputRange = [0, at(start), at(start + CARD_IN_MS), 1];
    return {
      opacity: loops.cards.interpolate({
        inputRange: [0, at(start), at(start + CARD_IN_MS), at(CARD_OUT_MS), at(CARD_OUT_MS + 400), 1],
        outputRange: [0, 0, 1, 1, 0, 0],
      }),
      transform: [
        { translateY: loops.cards.interpolate({ inputRange, outputRange: [-28, -28, 0, 0] }) },
        { scale: loops.cards.interpolate({ inputRange, outputRange: [0.94, 0.94, 1, 1] }) },
      ],
    };
  };

  const today = new Date().toLocaleDateString(i18n.language === 'fr' ? 'fr-CA' : 'en-CA', { weekday: 'long', month: 'long', day: 'numeric' });

  return (
    <View style={{ width, backgroundColor: page }}>
      {/* A picture of the alerts, so it is one described image to a screen reader. */}
      <View style={s.hero} accessible accessibilityRole="image" accessibilityLabel={cards.map((k) => k.title).join(', ')}>
        <SoftGlow />

        <View style={[s.phone, { top: insets.top + 46, backgroundColor: accent + '99' }]}>
          <View style={[s.screen, { backgroundColor: page }]}>
          <Svg style={StyleSheet.absoluteFill} width="100%" height="100%">
            <Defs>
              <LinearGradient id="screen" x1="0" y1="0" x2="1" y2="0.6">
                <Stop offset="0" stopColor="#FF9A56" stopOpacity={0.45} /><Stop offset="1" stopColor={accent} stopOpacity={0.4} />
              </LinearGradient>
            </Defs>
            <Rect width="100%" height="100%" fill="url(#screen)" />
          </Svg>
          <View style={[s.camera, Platform.OS === 'android' && s.cameraAndroid, { backgroundColor: accent + '99' }]} />
          {!small && <Text style={s.date} numberOfLines={1} maxFontSizeMultiplier={1.1}>{today}</Text>}
          <Text style={[s.clock, small && s.clockSmall]} allowFontScaling={false}>{CLOCK}</Text>
          </View>
        </View>

        {/* The phone and the glow fade into the page. */}
        <Svg style={s.fade} width="100%" height={130} pointerEvents="none">
          <Defs>
            <LinearGradient id="fade" x1="0" y1="0" x2="0" y2="1">
              <Stop offset="0" stopColor={page} stopOpacity={0} /><Stop offset="0.9" stopColor={page} stopOpacity={1} />
              <Stop offset="1" stopColor={page} stopOpacity={1} />
            </LinearGradient>
          </Defs>
          <Rect width="100%" height="100%" fill="url(#fade)" />
        </Svg>

        <View style={s.cards}>
          {cards.map((k, i) => (
            <Animated.View key={k.key} style={[s.card, small && s.cardSmall, { backgroundColor: cardBg }, dark && { borderWidth: 1, borderColor: c.border }, cardMotion(i)]}>
              <View>
                {k.key === 'timeline'
                  ? <BuddyAvatar id="b45160" size={46} />
                  : <Image source={require('../../../../assets/logo.png')} style={s.logo} />}
                <View style={[s.badge, { backgroundColor: cardBg }]}><Ionicons name={k.badge} size={14} color={k.tint} /></View>
              </View>
              <View style={s.cardText}>
                <View style={s.cardHead}>
                  <Text style={[s.cardTitle, { color: c.textPrimary }]} numberOfLines={1} maxFontSizeMultiplier={1.1}>{k.title}</Text>
                  <Text style={[s.when, { color: c.textSecondary }]} maxFontSizeMultiplier={1.1}>{k.when}</Text>
                </View>
                <Text style={[s.cardBody, { color: c.textSecondary }]} numberOfLines={1} maxFontSizeMultiplier={1.1}>{k.body}</Text>
              </View>
            </Animated.View>
          ))}
        </View>
      </View>

      <View style={[s.lang, { top: insets.top + spacing.xs }]}>{languageButton}</View>

      {showFaces && (
        <View style={s.faces} accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
          {FACES.map(([id, dx, top, size], i) => (
            <Animated.View key={id} style={[s.face, { left: width / 2 + dx, top }, loops && bobMotion(loops.bob, i % 2 ? -5 : 5)]}><BuddyAvatar id={id} size={size} /></Animated.View>
          ))}
        </View>
      )}

      <View style={[s.bottom, { paddingBottom: insets.bottom + spacing.sm }]}>
        <Text style={[s.headline, { color: c.textPrimary }]} accessibilityRole="header" maxFontSizeMultiplier={1.2}>{t('onboarding.alertsHeadline')}</Text>
        <Text style={[s.sub, { color: c.textSecondary }]} maxFontSizeMultiplier={1.2}>{t('onboarding.alertsSub')}</Text>
        <TouchableOpacity
          ph-label={on ? 'onboarding-get-started' : 'onboarding-notify-on'}
          style={[s.cta, { backgroundColor: accent }]}
          onPress={on ? leave : () => { void turnOn(); }}
          activeOpacity={0.8}
          accessibilityRole="button"
        >
          <Text style={s.ctaText} maxFontSizeMultiplier={1.2}>{t(on ? 'onboarding.getStarted' : 'onboarding.alertsTurnOn')}</Text>
          {on && <Ionicons name="checkmark" size={20} color={palette.white} />}
        </TouchableOpacity>
        {on ? (
          <View style={s.second} accessibilityLiveRegion="polite">
            <Ionicons name="checkmark-circle" size={18} color={dark ? palette.success : '#047857'} />
            <Text style={[s.secondText, { color: dark ? palette.success : '#047857' }]} maxFontSizeMultiplier={1.2}>{t('onboarding.alertsOn')}</Text>
          </View>
        ) : (
          <TouchableOpacity ph-label="onboarding-not-now" style={s.second} onPress={leave} accessibilityRole="button">
            <Text style={[s.secondText, { color: c.textSecondary }]} maxFontSizeMultiplier={1.2}>{t('onboarding.alertsNotNow')}</Text>
          </TouchableOpacity>
        )}
      </View>
    </View>
  );
}

const s = StyleSheet.create({
  hero: { flex: 1, overflow: 'hidden' },
  phone: { position: 'absolute', left: 50, right: 50, bottom: -60, padding: 8, borderRadius: 54 },
  screen: { flex: 1, borderRadius: 46, overflow: 'hidden', alignItems: 'center' },
  camera: { width: 88, height: 26, borderRadius: 13, marginTop: 12 },
  cameraAndroid: { width: 22, height: 22, borderRadius: 11 },
  date: { color: palette.white, fontSize: 14, lineHeight: 18, fontWeight: typography.semibold, marginTop: 8 },
  clock: { color: palette.white, fontSize: 54, lineHeight: 58, fontWeight: typography.bold, letterSpacing: -1 },
  clockSmall: { fontSize: 40, lineHeight: 44, marginTop: 2 },
  fade: { position: 'absolute', left: 0, bottom: 0 },
  cards: { position: 'absolute', left: spacing.xl, right: spacing.xl, bottom: 22, gap: 10 },
  card: {
    height: 70, flexDirection: 'row', alignItems: 'center', gap: 13, paddingLeft: 14, paddingRight: 16, borderRadius: 22,
    shadowColor: '#781428', shadowOpacity: 0.13, shadowRadius: 11, shadowOffset: { width: 0, height: 8 }, elevation: 4,
  },
  cardSmall: { height: 62 },
  logo: { width: 46, height: 46, borderRadius: 23 },
  badge: { position: 'absolute', right: -5, bottom: -4, width: 22, height: 22, borderRadius: 11, alignItems: 'center', justifyContent: 'center' },
  cardText: { flex: 1, minWidth: 0, gap: 2 },
  cardHead: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  cardTitle: { flex: 1, fontSize: 15, lineHeight: 19, fontWeight: typography.bold },
  when: { fontSize: 12, lineHeight: 19 },
  cardBody: { fontSize: 13.5, lineHeight: 18 },
  lang: { position: 'absolute', left: spacing.base, minHeight: 44, justifyContent: 'center' },
  faces: { height: 96 },
  face: { position: 'absolute' },
  bottom: { alignItems: 'center', paddingHorizontal: spacing.xl, paddingTop: spacing.sm },
  headline: { fontSize: 26, lineHeight: 32, fontWeight: typography.extrabold, letterSpacing: -0.5, textAlign: 'center' },
  sub: { fontSize: typography.base, lineHeight: 21, textAlign: 'center', marginTop: spacing.sm, marginBottom: spacing.lg },
  cta: {
    minWidth: 280, minHeight: 56, paddingHorizontal: spacing.xl, borderRadius: 28,
    flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: spacing.sm,
  },
  ctaText: { color: palette.white, fontSize: 17, fontWeight: typography.bold },
  second: { flexDirection: 'row', alignItems: 'center', gap: 6, minHeight: 44, marginTop: spacing.sm, paddingHorizontal: spacing.lg },
  secondText: { fontSize: typography.base, fontWeight: typography.semibold },
});
