import React, { useState } from 'react';
import { Animated, Image, StyleSheet, TouchableOpacity, View } from 'react-native';
import Svg, { Circle } from 'react-native-svg';
import { Ionicons } from '@expo/vector-icons';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useTranslation } from 'react-i18next';
import { Text } from '@/components/common/AppText';
import { palette, spacing, typography } from '@/theme';
import { useColors, useResolvedScheme } from '@/hooks/useColors';
import { useAccentColor } from '@/hooks/useAccentColor';
import { bobMotion, useLoops } from '../motion';
import { SoftGlow } from './SoftGlow';

type IconName = React.ComponentProps<typeof Ionicons>['name'];

const FEATURES: { icon: IconName; tint: string; labelKey: string }[] = [
  { icon: 'flash-outline', tint: palette.blueMid, labelKey: 'onboarding.welcomeFeat0' },
  { icon: 'calculator-outline', tint: palette.success, labelKey: 'onboarding.welcomeFeat1' },
  { icon: 'stats-chart-outline', tint: palette.warning, labelKey: 'onboarding.welcomeFeat2' },
];

/** The bright green and amber are too pale on white, so light mode uses deeper ones. */
const ON_WHITE: Record<string, string> = { [palette.success]: '#047857', [palette.warning]: '#B45309' };

/** The logo artwork is drawn on a square this size, then scaled down to the space the page has. */
const ART = 260;
const RING = 240;
/** Tool tiles around the logo: icon, colour, left, top, size and drift. */
const TILES: [icon: IconName, tint: string, left: number, top: number, size: number, dy: number][] = [
  ['flash-outline', palette.blueMid, 1, 28, 54, 5],
  ['calculator-outline', palette.success, 211, 44, 50, -5],
  ['people-outline', palette.purpleDeep, 15, 174, 48, -5],
  ['stats-chart-outline', palette.warning, 201, 172, 54, 5],
];

/** Onboarding's first page: the logo with the app's tools around it, what the app does, and Next. */
export function WelcomeSlide({ width, languageButton, onSkip, onNext }: {
  width: number;
  languageButton: React.ReactNode;
  onSkip: () => void;
  onNext: () => void;
}) {
  const c = useColors();
  const dark = useResolvedScheme() === 'dark';
  const accent = useAccentColor();
  const insets = useSafeAreaInsets();
  const { t } = useTranslation();
  const loops = useLoops();
  const [artRoom, setArtRoom] = useState(0);

  const page = dark ? c.surfacePrimary : palette.white;
  const cardBg = dark ? c.surfaceCard : palette.white;
  const ink = (tint: string) => (dark ? tint : ON_WHITE[tint] ?? tint);
  const cardEdge = dark && { borderWidth: 1, borderColor: c.border };

  return (
    <View style={{ width, backgroundColor: page }}>
      <View style={s.glow}><SoftGlow /></View>

      <View style={[s.topRow, { paddingTop: insets.top + spacing.xs, minHeight: insets.top + spacing.xs + 44 }]}>
        {languageButton}
        <TouchableOpacity ph-label="onboarding-skip" onPress={onSkip} hitSlop={12} accessibilityRole="button">
          <Text style={[s.skip, { color: c.textSecondary }]} maxFontSizeMultiplier={1.2}>{t('onboarding.skip')}</Text>
        </TouchableOpacity>
      </View>

      <View
        style={s.artRoom}
        onLayout={(e) => setArtRoom(e.nativeEvent.layout.height)}
        accessibilityElementsHidden
        importantForAccessibility="no-hide-descendants"
      >
        {artRoom > 0 && (
          <View style={[s.art, { transform: [{ scale: Math.min(1, artRoom / (ART + 10)) }] }]}>
            <Svg style={StyleSheet.absoluteFill} width={ART} height={ART}>
              <Circle cx={ART / 2} cy={ART / 2} r={RING / 2} fill="none" stroke={accent} strokeOpacity={0.4} strokeWidth={1.5} strokeDasharray="5 5" />
              <Circle cx={ART / 2} cy={ART / 2} r={80} fill={cardBg} fillOpacity={0.65} />
            </Svg>
            <View style={s.logoShadow}>
              <Image source={require('../../../../assets/logo.png')} style={s.logo} />
            </View>
            {TILES.map(([icon, tint, left, top, size, dy]) => (
              <Animated.View
                key={icon}
                style={[s.tile, { left, top, width: size, height: size, borderRadius: size / 3, backgroundColor: cardBg }, cardEdge,
                  loops && bobMotion(loops.bob, dy)]}
              >
                <Ionicons name={icon} size={size / 2} color={ink(tint)} />
              </Animated.View>
            ))}
          </View>
        )}
      </View>

      <View style={[s.bottom, { paddingBottom: insets.bottom + spacing.sm }]}>
        <Text style={[s.title, { color: c.textPrimary }]} accessibilityRole="header" numberOfLines={1} adjustsFontSizeToFit maxFontSizeMultiplier={1.2}>
          {t('onboarding.slide0Title')}
        </Text>
        <Text style={[s.sub, { color: c.textSecondary }]} maxFontSizeMultiplier={1.2}>{t('onboarding.welcomeSub')}</Text>

        <View style={[s.card, { backgroundColor: cardBg }, cardEdge]}>
          {FEATURES.map((f, i) => (
            <View key={f.labelKey} style={[s.row, i > 0 && { borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: c.border }]}>
              <View style={[s.rowIcon, { backgroundColor: f.tint + '22' }]}><Ionicons name={f.icon} size={19} color={ink(f.tint)} /></View>
              <Text style={[s.rowText, { color: c.textPrimary }]} maxFontSizeMultiplier={1.2}>{t(f.labelKey)}</Text>
              <Ionicons name="checkmark" size={20} color={palette.success} />
            </View>
          ))}
        </View>

        <View style={s.dots}>
          <View style={[s.dot, s.dotActive, { backgroundColor: accent }]} />
          <View style={[s.dot, { backgroundColor: c.surfaceTertiary }]} />
        </View>
        <TouchableOpacity ph-label="onboarding-next" style={[s.cta, { backgroundColor: accent }]} onPress={onNext} activeOpacity={0.8} accessibilityRole="button">
          <Text style={s.ctaText} maxFontSizeMultiplier={1.2}>{t('onboarding.next')}</Text>
          <Ionicons name="arrow-forward" size={20} color={palette.white} />
        </TouchableOpacity>
        <Text style={[s.disclaimer, { color: c.textSecondary }]} maxFontSizeMultiplier={1.2}>{t('onboarding.disclaimer')}</Text>
      </View>
    </View>
  );
}

const s = StyleSheet.create({
  glow: { position: 'absolute', left: 0, right: 0, top: 0, height: '62%' },
  topRow: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', paddingHorizontal: spacing.base },
  skip: { fontSize: typography.base, fontWeight: typography.semibold, padding: spacing.xs },
  artRoom: { flex: 1, alignItems: 'center', justifyContent: 'center' },
  art: { position: 'absolute', width: ART, height: ART },
  logoShadow: {
    position: 'absolute', left: 74, top: 74, width: 112, height: 112, borderRadius: 32, backgroundColor: '#DC2626',
    shadowColor: '#BE141E', shadowOpacity: 0.32, shadowRadius: 15, shadowOffset: { width: 0, height: 12 }, elevation: 8,
  },
  logo: { width: 112, height: 112, borderRadius: 32 },
  tile: {
    position: 'absolute', alignItems: 'center', justifyContent: 'center',
    shadowColor: '#781428', shadowOpacity: 0.13, shadowRadius: 11, shadowOffset: { width: 0, height: 8 }, elevation: 4,
  },
  bottom: { alignItems: 'center', paddingHorizontal: spacing.xl },
  title: { fontSize: 28, lineHeight: 34, fontWeight: typography.extrabold, letterSpacing: -0.5, textAlign: 'center' },
  sub: { fontSize: typography.base, lineHeight: 21, textAlign: 'center', marginTop: spacing.xs },
  card: {
    alignSelf: 'stretch', marginTop: spacing.base, borderRadius: 20,
    shadowColor: '#781428', shadowOpacity: 0.13, shadowRadius: 11, shadowOffset: { width: 0, height: 8 }, elevation: 4,
  },
  row: { flexDirection: 'row', alignItems: 'center', gap: 12, paddingHorizontal: 14, paddingVertical: 11 },
  rowIcon: { width: 34, height: 34, borderRadius: 11, alignItems: 'center', justifyContent: 'center' },
  rowText: { flex: 1, fontSize: 14, lineHeight: 18, fontWeight: typography.semibold },
  dots: { flexDirection: 'row', gap: spacing.xs, marginTop: 18, marginBottom: 14 },
  dot: { width: 8, height: 8, borderRadius: 4 },
  dotActive: { width: 22 },
  cta: {
    minWidth: 280, minHeight: 56, paddingHorizontal: spacing.xl, borderRadius: 28,
    flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: spacing.sm,
  },
  ctaText: { color: palette.white, fontSize: 17, fontWeight: typography.bold },
  disclaimer: { fontSize: 11.5, lineHeight: 15, textAlign: 'center', marginTop: 12 },
});
