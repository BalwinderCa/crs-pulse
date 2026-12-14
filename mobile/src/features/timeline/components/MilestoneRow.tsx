import React from 'react';
import { StyleSheet, TouchableOpacity, View } from 'react-native';
import { Text } from '@/components/common/AppText';
import { spacing, typography, borderRadius } from '@/theme';
import { useColors } from '@/hooks/useColors';
import type { Meta } from '../milestoneMeta';
import { MilestoneIcon } from './MilestoneIcon';

type Props = {
  meta: Meta;
  title: string;
  subtitle: string;
  note?: string | undefined;
  /** Shown instead of the icon (custom milestones). */
  emoji?: string | undefined;
  value: string;
  valueSub?: string | undefined;
  valueColor: string;
  /** Without it the row is read-only. */
  onPress?: () => void;
};

/** One milestone as a row: My timeline and shared community timelines look the same. */
export function MilestoneRow({ meta, title, subtitle, note, emoji, value, valueSub, valueColor, onPress }: Props) {
  const c = useColors();
  const body = (
    <>
      <View style={[s.icon, { backgroundColor: meta.color + '20' }]}>
        {emoji
          ? <Text style={s.emoji}>{emoji}</Text>
          : <MilestoneIcon meta={meta} size={22} color={meta.color} />}
      </View>
      <View style={s.mid}>
        <Text style={[s.title, { color: c.textPrimary }]}>{title}</Text>
        {!!subtitle && <Text style={[s.subtitle, { color: c.textMuted }]}>{subtitle}</Text>}
        {!!note && <Text style={[s.note, { color: c.textSecondary }]} numberOfLines={1}>{note}</Text>}
      </View>
      <View style={s.right}>
        <Text style={[s.value, { color: valueColor }]}>{value}</Text>
        {!!valueSub && <Text style={[s.valueSub, { color: c.textMuted }]}>{valueSub}</Text>}
      </View>
    </>
  );
  const style = [s.row, { backgroundColor: c.surfaceCard, borderColor: c.border }];
  return onPress
    ? <TouchableOpacity ph-label="milestone-edit" style={style} onPress={onPress} activeOpacity={0.8}>{body}</TouchableOpacity>
    : <View style={style}>{body}</View>;
}

const s = StyleSheet.create({
  row: { flexDirection: 'row', alignItems: 'center', borderRadius: borderRadius.md,
         borderWidth: 0.3, padding: spacing.base, gap: spacing.md },
  icon: { width: 40, height: 40, borderRadius: borderRadius.md, alignItems: 'center', justifyContent: 'center' },
  emoji: { fontSize: 20 },
  mid: { flex: 1 },
  title: { fontSize: typography.base, fontWeight: typography.semibold },
  subtitle: { fontSize: typography.xs, marginTop: 2 },
  note: { fontSize: typography.xs, marginTop: 3 },
  right: { alignItems: 'flex-end' },
  value: { fontSize: typography.base, fontWeight: typography.bold, lineHeight: 22, fontVariant: ['tabular-nums'] },
  valueSub: { fontSize: typography.xs, marginTop: 1 },
});
