import React from 'react';
import { StyleSheet, View } from 'react-native';
import { Text } from '@/components/common/AppText';
import { palette, borderRadius, typography, spacing } from '@/theme';
import { useColors } from '@/hooks/useColors';
import { lightColors, type Colors } from '@/theme/colors';

type Variant = 'success' | 'warning' | 'danger' | 'info' | 'neutral';

// The vivid palette is too faint for small text on white, so light mode writes in a deeper shade.
const ON_LIGHT = { success: '#047857', warning: '#92400E', info: '#1D4ED8' };

function makeVariantColors(c: Colors): Record<Variant, { bg: string; text: string; border: string }> {
  const text = c === lightColors ? ON_LIGHT : { success: palette.success, warning: palette.warning, info: palette.blueLight };
  return {
    success: { bg: palette.successLight, text: text.success, border: palette.success + '30' },
    warning: { bg: palette.warningLight, text: text.warning, border: palette.warning + '30' },
    danger:  { bg: palette.dangerLight,  text: palette.danger,  border: palette.danger  + '30' },
    info:    { bg: palette.blueFaint,    text: text.info, border: palette.blue + '30' },
    neutral: { bg: c.surfaceTertiary,   text: c.textSecondary, border: c.border },
  };
}

const styles = StyleSheet.create({
  badge: {
    borderRadius: borderRadius.full,
    paddingHorizontal: spacing.sm + 2,
    paddingVertical: 4,
    alignSelf: 'flex-start',
    borderWidth: 1,
  },
  text: {
    fontSize: typography.xs,
    fontWeight: typography.bold,
    letterSpacing: 0.3,
  },
});

type Props = { label: string; variant?: Variant };

export function Badge({ label, variant = 'neutral' }: Props) {
  const colors = useColors();
  const vc = makeVariantColors(colors)[variant];
  return (
    <View style={[styles.badge, { backgroundColor: vc.bg, borderColor: vc.border }]}>
      <Text style={[styles.text, { color: vc.text }]} maxFontSizeMultiplier={1.3}>{label}</Text>
    </View>
  );
}
