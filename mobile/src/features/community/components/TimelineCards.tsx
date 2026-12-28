import React from 'react';
import { useTranslation } from 'react-i18next';
import { StyleSheet, TouchableOpacity, View } from 'react-native';
import { Text } from '@/components/common/AppText';
import { Ionicons } from '@expo/vector-icons';
import { format, parseISO } from 'date-fns';
import { enUS, fr } from 'date-fns/locale';
import { spacing, typography, borderRadius } from '@/theme';
import { useColors, useResolvedScheme } from '@/hooks/useColors';
import { useAccentColor } from '@/hooks/useAccentColor';
import { MILESTONE_META } from '@/features/timeline/milestoneMeta';
import type { MilestoneType } from '@/store/timelineStore';
import { BuddyAvatar, isBuddyId } from './BuddyAvatar';
import {
  PROGRAMS, STOPS, currentStep, longestWait, reachedIndex, stageWaits, stopOf,
  type ProgramId, type SharedStep, type SharedTimeline, type Stop,
} from '../model';

export function useProgramLabel() {
  const { t } = useTranslation();
  return (id: ProgramId) => PROGRAMS.find((p) => p.id === id)?.code || t('community.programOther');
}

export type Tone = { tint: string; ink: string };
type ToneKey = 'start' | 'checks' | 'passport' | 'decision';

// Stage colours for pills, tiles and step icons. Light mode pairs a pale tint
// with a dark ink; dark mode a translucent tint with a light ink. Every pair
// keeps text at 4.5:1 or better.
const TONES: Record<'light' | 'dark', Record<ToneKey, Tone>> = {
  light: {
    start:    { tint: '#DBEAFE', ink: '#1E40AF' },
    checks:   { tint: '#DCFCE7', ink: '#166534' },
    passport: { tint: '#FEF3C7', ink: '#92400E' },
    decision: { tint: '#FEE2E2', ink: '#991B1B' },
  },
  dark: {
    start:    { tint: '#3B82F633', ink: '#93C5FD' },
    checks:   { tint: '#22C55E2E', ink: '#86EFAC' },
    passport: { tint: '#F59E0B2E', ink: '#FCD34D' },
    decision: { tint: '#EF44442E', ink: '#FCA5A5' },
  },
};

/** The tone for a milestone type: start (ITA → AOR), checks, passport, decision. */
export function useStageTone() {
  const scheme = useResolvedScheme();
  const set = TONES[scheme === 'dark' ? 'dark' : 'light'];
  return (type: MilestoneType): Tone => {
    const stop = stopOf(type);
    if (stop === 'bio' || stop === 'medical') return set.checks;
    if (stop === 'ppr') return set.passport;
    if (stop === 'decision') return set.decision;
    return set.start;
  };
}

export function Avatar({ alias, avatar, size = 42 }: { alias: string; avatar?: string | undefined; size?: number }) {
  const accent = useAccentColor();
  const { t } = useTranslation();
  if (isBuddyId(avatar)) return <BuddyAvatar id={avatar} size={size} />;
  const anon = !alias || alias === t('community.anonymous');
  return (
    <View style={[s.avatar, { width: size, height: size, borderRadius: size / 2, backgroundColor: accent + '1F' }]}>
      {anon
        ? <Ionicons name="person" size={size * 0.5} color={accent} />
        : <Text style={[s.avatarTxt, { color: accent, fontSize: size * 0.4 }]}>{alias.trim()[0]!.toUpperCase()}</Text>}
    </View>
  );
}

// Solid stage colours for the wait bar; they read on both light and dark cards.
const BAR: Record<Stop, string> = {
  ita: '#3B82F6', aor: '#3B82F6', bio: '#22A559', medical: '#22A559', ppr: '#E08A00', decision: '#DC2626',
};

/** Every card and the ruler above them share this scale; later days sit at its end. */
const SCALE_DAYS = 200;
const TICKS = [0, 50, 100, 150, 200];
const PIN = 34;
const CARD_PAD = 12;
const at = (day: number) => (Math.min(day, SCALE_DAYS) / SCALE_DAYS) * 100;

/** The day numbers above the cards, lined up with every card's bar. */
export function DayRuler() {
  const c = useColors();
  const { t } = useTranslation();
  return (
    <View style={[s.ruler, { backgroundColor: c.surfacePrimary }]} accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
      <View style={s.rulerTrack}>
        {TICKS.map((d) => (
          <Text key={d} style={[s.tickTxt, { left: `${at(d)}%`, color: c.textMuted }]} numberOfLines={1}>
            {d === 0 ? t('community.dayN', { n: 0 }) : d}
          </Text>
        ))}
      </View>
    </View>
  );
}

/**
 * One shared timeline as a card: the day they are on, their latest step and who they
 * are, then their waits on the shared day scale with the longest one picked out.
 */
export function PersonCard({ timeline, onPress }: { timeline: SharedTimeline; onPress?: () => void }) {
  const c = useColors();
  const { t, i18n } = useTranslation();
  const programLabel = useProgramLabel();
  const tone = useStageTone();
  const now = currentStep(timeline);
  if (!now) return null;

  const alias = timeline.alias || t('community.anonymous');
  const aor = timeline.aorMonth
    ? t('community.aorIn', { month: format(parseISO(`${timeline.aorMonth}-01`), 'MMM yyyy', { locale: i18n.language?.startsWith('fr') ? fr : enUS }) })
    : null;
  const meta = [programLabel(timeline.program), aor].filter(Boolean).join(' · ');
  const stages = reachedIndex(timeline) + 1;
  const title = t(MILESTONE_META[now.type].labelKey);
  // A step with no stage of its own (ADR) keeps the colour of the stage they are in.
  const st = tone(stopOf(now.type) ? now.type : [...timeline.steps].reverse().find((x) => stopOf(x.type))?.type ?? now.type);

  const waits = stageWaits(timeline);
  const longest = longestWait(waits);
  // Short stage names, unless both ends are in the same stage or one has none.
  const nameOf = (step: SharedStep, other: SharedStep) => {
    const stop = stopOf(step.type);
    return stop && stop !== stopOf(other.type) ? t(`community.stops.${stop}`) : t(MILESTONE_META[step.type].labelKey);
  };
  const waitText = longest
    ? t('community.longestWait', { from: nameOf(longest.from, longest.to), to: nameOf(longest.to, longest.from) }) : '';
  const waitDays = longest ? t('community.waitDays', { count: longest.days }) : '';
  const label = [title, t('community.dayN', { n: now.day }), alias, meta,
    stages > 0 ? t('community.stageOf', { n: stages, total: STOPS.length }) : '', waitText && `${waitText}, ${waitDays}`]
    .filter(Boolean).join(', ');

  return (
    <TouchableOpacity ph-label="community-row" activeOpacity={0.8} onPress={onPress} disabled={!onPress}
      style={[s.card, { backgroundColor: c.surfaceCard }]} accessibilityRole={onPress ? 'button' : undefined}
      accessible accessibilityLabel={label} accessibilityHint={onPress ? t('community.openTimelineHint') : undefined}>
      <View style={s.row}>
        <View style={[s.tile, { backgroundColor: st.tint }]}>
          <Text style={[s.tileUnit, { color: st.ink }]}>{t('community.dayCap')}</Text>
          <Text style={[s.tileDay, now.day > 999 && s.tileDayLong, { color: st.ink }]} numberOfLines={1} adjustsFontSizeToFit>{now.day}</Text>
        </View>
        <View style={s.mid}>
          <Text style={[s.title, { color: c.textPrimary }]} numberOfLines={1}>{title}</Text>
          <Text style={[s.name, { color: c.textPrimary }]} numberOfLines={1}>{alias}</Text>
          <Text style={[s.meta, { color: c.textMuted }]} numberOfLines={1}>{meta}</Text>
        </View>
        {/* With no wait to draw yet, the avatar has no bar to ride on. */}
        {!longest && <Avatar alias={alias} avatar={timeline.avatar} size={PIN} />}
      </View>
      {longest && (
        <>
          <View style={s.track}>
            {TICKS.map((d) => <View key={d} style={[s.tick, { left: `${at(d)}%`, backgroundColor: c.border }]} />)}
            {waits.map((w) => {
              const left = at(w.from.day);
              const stop = stopOf(w.to.type) ?? stopOf(w.from.type) ?? 'ita';
              return (
                <View key={`${w.from.type}-${w.to.type}`} style={[s.seg, { left: `${left}%`, width: `${at(w.to.day) - left}%`, backgroundColor: c.surfaceCard }]}>
                  <View style={[s.segFill, { backgroundColor: BAR[stop], opacity: w === longest ? 1 : 0.4 }]} />
                </View>
              );
            })}
            <View style={[s.pin, { left: `${at(now.day)}%`, backgroundColor: c.surfaceCard }]}>
              <Avatar alias={alias} avatar={timeline.avatar} size={PIN} />
            </View>
          </View>
          <View style={s.wait}>
            <Text style={[s.waitTxt, { color: c.textMuted }]} numberOfLines={1}>{waitText}</Text>
            <Text style={[s.waitDays, { color: c.textPrimary }]}>{waitDays}</Text>
          </View>
        </>
      )}
    </TouchableOpacity>
  );
}

const s = StyleSheet.create({
  avatar: { alignItems: 'center', justifyContent: 'center' },
  avatarTxt: { fontWeight: typography.bold },
  ruler: { paddingHorizontal: CARD_PAD + PIN / 2, paddingBottom: 6, paddingTop: 2 },
  rulerTrack: { height: 18 },
  tickTxt: { position: 'absolute', width: 56, marginLeft: -28, textAlign: 'center', fontSize: typography.xs, fontWeight: typography.semibold, fontVariant: ['tabular-nums'] },
  card: { borderRadius: borderRadius.lg, padding: CARD_PAD, gap: spacing.sm,
          shadowColor: '#0F172A', shadowOpacity: 0.05, shadowRadius: 3, shadowOffset: { width: 0, height: 1 }, elevation: 1 },
  row: { flexDirection: 'row', alignItems: 'center', gap: spacing.md },
  tile: { width: 76, minHeight: 62, borderRadius: borderRadius.md, paddingHorizontal: 6, paddingVertical: 5, alignItems: 'center', justifyContent: 'center' },
  tileUnit: { fontSize: typography.xs, lineHeight: 14, fontWeight: typography.bold },
  tileDay: { fontSize: 31, lineHeight: 36, fontWeight: typography.extrabold, letterSpacing: -1, fontVariant: ['tabular-nums'] },
  tileDayLong: { fontSize: 24 },
  mid: { flex: 1, minWidth: 0 },
  title: { fontSize: typography.md, fontWeight: typography.bold },
  name: { fontSize: typography.sm, fontWeight: typography.semibold, marginTop: 1 },
  meta: { fontSize: typography.xs, fontWeight: typography.medium },
  track: { height: PIN + 2, marginHorizontal: PIN / 2 },
  tick: { position: 'absolute', top: 0, bottom: 0, width: 1 },
  seg: { position: 'absolute', top: 12, height: 12, paddingRight: 2 },
  segFill: { flex: 1, borderRadius: 4 },
  pin: { position: 'absolute', top: -1, marginLeft: -(PIN / 2 + 2), padding: 2, borderRadius: PIN },
  wait: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm },
  waitTxt: { flex: 1, fontSize: typography.xs, fontWeight: typography.medium },
  waitDays: { fontSize: typography.xs, fontWeight: typography.bold, fontVariant: ['tabular-nums'] },
});
