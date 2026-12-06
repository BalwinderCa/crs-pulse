import React from 'react';
import { StyleSheet, TouchableOpacity, View } from 'react-native';
import { useTranslation } from 'react-i18next';
import { Ionicons, MaterialCommunityIcons } from '@expo/vector-icons';
import { Text } from '@/components/common/AppText';
import { PRO_TRIAL_MS } from '@/store/proStore';
import { borderRadius, palette, spacing, typography } from '@/theme';

const POINTS = [
  { icon: 'ban', label: 'pro.pointAds' },
  { icon: 'time', label: 'pro.pointTimes' },
  { icon: 'people', label: 'pro.pointAor' },
  { icon: 'color-palette', label: 'pro.pointLook' },
] as const;

type Props = {
  accent: string;
  /** Days left in the free week; 0 once it is over. */
  trialDays: number;
  onPress: () => void;
};

/** The Profile screen's way into Pro, filled with the accent colour to match the free-week sheet. */
export function GoProCard({ accent, trialDays, onPress }: Props) {
  const { t } = useTranslation();
  const sub = trialDays > 0 ? t('pro.statusTrial', { count: trialDays }) : t('pro.goProSub');
  const week = PRO_TRIAL_MS / 86_400_000;
  return (
    <TouchableOpacity ph-label="profile-go-pro" onPress={onPress} activeOpacity={0.9} accessibilityRole="button"
      accessibilityLabel={`${t('pro.goPro')}. ${sub}`} style={[s.card, { backgroundColor: accent }]}>
      <View style={[s.bubble, s.bubbleBig]} />
      <View style={[s.bubble, s.bubbleSmall]} />
      <View style={s.head}>
        <View style={s.crown}>
          <MaterialCommunityIcons name="crown" size={28} color={accent} />
        </View>
        <View style={s.headText}>
          <Text style={s.title}>{t('pro.goPro')}</Text>
          <Text style={s.sub}>{sub}</Text>
        </View>
      </View>
      {trialDays > 0 && (
        // One bar per day of the free week; the lit ones are still to come.
        <View style={s.days}>
          {Array.from({ length: week }, (_, i) => <View key={i} style={[s.day, i < trialDays && s.dayLeft]} />)}
        </View>
      )}
      <View style={s.points}>
        {POINTS.map((p) => (
          <View key={p.label} style={s.point}>
            <Ionicons name={p.icon} size={15} color={palette.white} />
            <Text style={s.pointTxt}>{t(p.label)}</Text>
          </View>
        ))}
      </View>
      <View style={s.cta}>
        <Text style={[s.ctaTxt, { color: accent }]}>{t('pro.ctaShort')}</Text>
        <Ionicons name="arrow-forward" size={17} color={accent} />
      </View>
    </TouchableOpacity>
  );
}

const s = StyleSheet.create({
  card: { borderRadius: 22, padding: spacing.base, marginBottom: spacing.sm, gap: spacing.md, overflow: 'hidden' },
  bubble: { position: 'absolute', borderRadius: 999, backgroundColor: '#FFFFFF14' },
  bubbleBig: { width: 170, height: 170, top: -70, right: -40 },
  bubbleSmall: { width: 80, height: 80, top: 40, right: 70 },
  head: { flexDirection: 'row', alignItems: 'center', gap: spacing.md },
  headText: { flex: 1, minWidth: 0 },
  crown: { width: 50, height: 50, borderRadius: 16, backgroundColor: palette.white, alignItems: 'center', justifyContent: 'center',
           transform: [{ rotate: '-6deg' }] },
  title: { color: palette.white, fontSize: typography.xl, fontWeight: '800' },
  sub: { color: palette.white, fontSize: typography.sm, fontWeight: typography.medium, marginTop: 1 },
  days: { flexDirection: 'row', gap: 5 },
  day: { flex: 1, height: 6, borderRadius: 3, backgroundColor: '#FFFFFF40' },
  dayLeft: { backgroundColor: palette.white },
  points: { flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'space-between', rowGap: spacing.sm },
  point: { width: '48.5%', flexDirection: 'row', alignItems: 'center', gap: 6, backgroundColor: '#FFFFFF1F',
           borderRadius: borderRadius.md, paddingHorizontal: 10, paddingVertical: 9 },
  pointTxt: { flexShrink: 1, color: palette.white, fontSize: typography.xs, fontWeight: typography.bold },
  cta: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: spacing.sm, backgroundColor: palette.white,
         borderRadius: borderRadius.md, paddingVertical: 12 },
  ctaTxt: { fontSize: typography.base, fontWeight: '800' },
});
