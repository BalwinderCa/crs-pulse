import React, { useEffect, useRef } from 'react';
import { Animated, Modal, Pressable, ScrollView, StyleSheet, TouchableOpacity, useWindowDimensions, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useTranslation } from 'react-i18next';
import { Ionicons, MaterialCommunityIcons } from '@expo/vector-icons';
import { Text } from '@/components/common/AppText';
import { Button } from '@/components/common/Button';
import { borderRadius, palette, spacing, typography } from '@/theme';
import { useColors, useResolvedScheme } from '@/hooks/useColors';
import { useAccentColor } from '@/hooks/useAccentColor';

const BENEFITS = [
  { icon: 'ban', title: 'pro.benefitAds' },
  { icon: 'time', title: 'pro.benefitTimes' },
  { icon: 'people', title: 'pro.benefitAor' },
  { icon: 'color-palette', title: 'pro.benefitLook' },
] as const;

type Props = {
  title: string;
  subtitle: string;
  /** Marks each Pro feature as open (the free week) or locked (after it). */
  locked?: boolean;
  /** Extra content under the feature list. */
  children?: React.ReactNode;
  primary: { label: string; phLabel: string; onPress: () => void };
  secondary: { label: string; phLabel: string; onPress: () => void };
  footnote: string;
  /** Backdrop tap and Android back. */
  onClose: () => void;
};

/** Bottom sheet used to talk about Pro: a crown, a headline, the four features and two actions. */
export function ProSheet({ title, subtitle, locked = false, children, primary, secondary, footnote, onClose }: Props) {
  const { t } = useTranslation();
  const c = useColors();
  const dark = useResolvedScheme() === 'dark';
  const accent = useAccentColor();
  const insets = useSafeAreaInsets();
  const { height } = useWindowDimensions();
  const card = dark ? c.surfaceSecondary : c.surfaceCard;
  const rise = useRef(new Animated.Value(0)).current;

  useEffect(() => {
    Animated.spring(rise, { toValue: 1, useNativeDriver: true, bounciness: 4, speed: 12 }).start();
  }, [rise]);

  return (
    <Modal visible transparent animationType="fade" onRequestClose={onClose} statusBarTranslucent>
      <View style={s.backdrop}>
        <Pressable style={StyleSheet.absoluteFill} onPress={onClose} accessibilityLabel={t('common.close')} />
        <Animated.View
          accessibilityViewIsModal
          style={[s.sheet, { backgroundColor: card, maxHeight: height - insets.top - spacing.base,
            transform: [{ translateY: rise.interpolate({ inputRange: [0, 1], outputRange: [420, 0] }) }] }]}
        >
          <ScrollView bounces={false} showsVerticalScrollIndicator={false}>
            <View style={[s.hero, { backgroundColor: accent + (dark ? '26' : '14') }]}>
              <View style={[s.grab, { backgroundColor: accent + '55' }]} />
              <View style={[s.ring, { backgroundColor: accent + (dark ? '2E' : '1C') }]}>
                <View style={[s.crown, { backgroundColor: accent }]}>
                  <MaterialCommunityIcons name="crown" size={38} color={palette.white} />
                </View>
              </View>
              <Text style={[s.title, { color: c.textPrimary }]} accessibilityRole="header">{title}</Text>
              <Text style={[s.sub, { color: c.textSecondary }]}>{subtitle}</Text>
            </View>

            <View style={s.body}>
              <View style={s.benefits}>
                {BENEFITS.map((b) => (
                  <View key={b.title} style={s.benefit}>
                    <View style={[s.benefitIcon, { backgroundColor: accent + (dark ? '26' : '14') }]}>
                      <Ionicons name={b.icon} size={18} color={accent} />
                    </View>
                    <Text style={[s.benefitTxt, { color: c.textPrimary }]}>{t(b.title)}</Text>
                    <Ionicons name={locked ? 'lock-closed' : 'checkmark-circle'} size={locked ? 17 : 20}
                      color={locked ? c.textMuted : accent} />
                  </View>
                ))}
              </View>
              {children}
            </View>
          </ScrollView>

          <View style={[s.actions, { paddingBottom: insets.bottom + spacing.xs }]}>
            <Button ph-label={primary.phLabel} title={primary.label} onPress={primary.onPress} size="lg" fullWidth />
            <TouchableOpacity ph-label={secondary.phLabel} onPress={secondary.onPress} hitSlop={8} style={s.secondary}
              accessibilityRole="button">
              <Text style={[s.secondaryTxt, { color: accent }]}>{secondary.label}</Text>
            </TouchableOpacity>
            <Text style={[s.after, { color: c.textMuted }]}>{footnote}</Text>
          </View>
        </Animated.View>
      </View>
    </Modal>
  );
}

const s = StyleSheet.create({
  backdrop: { flex: 1, backgroundColor: 'rgba(0,0,0,0.55)', justifyContent: 'flex-end', alignItems: 'center' },
  sheet: { width: '100%', maxWidth: 520, borderTopLeftRadius: 32, borderTopRightRadius: 32, overflow: 'hidden' },
  hero: { alignItems: 'center', paddingHorizontal: spacing.xl, paddingBottom: spacing.lg },
  grab: { width: 40, height: 5, borderRadius: 3, marginTop: spacing.sm, marginBottom: spacing.lg },
  ring: { width: 104, height: 104, borderRadius: 52, alignItems: 'center', justifyContent: 'center' },
  crown: { width: 74, height: 74, borderRadius: 24, alignItems: 'center', justifyContent: 'center', transform: [{ rotate: '-6deg' }] },
  title: { marginTop: spacing.md, fontSize: 26, lineHeight: 32, fontWeight: '800', textAlign: 'center', letterSpacing: -0.4 },
  sub: { marginTop: spacing.xs, fontSize: typography.base, lineHeight: 21, textAlign: 'center' },
  body: { paddingHorizontal: spacing.lg, paddingTop: spacing.base, gap: spacing.base },
  benefits: { gap: spacing.md },
  benefit: { flexDirection: 'row', alignItems: 'center', gap: spacing.md },
  benefitIcon: { width: 38, height: 38, borderRadius: borderRadius.md, alignItems: 'center', justifyContent: 'center' },
  benefitTxt: { flex: 1, fontSize: typography.base, fontWeight: typography.semibold },
  actions: { paddingHorizontal: spacing.lg, paddingTop: spacing.base, gap: spacing.sm },
  secondary: { alignSelf: 'center', paddingVertical: spacing.xs },
  secondaryTxt: { fontSize: typography.base, fontWeight: typography.bold },
  after: { fontSize: typography.xs, lineHeight: 16, textAlign: 'center' },
});
