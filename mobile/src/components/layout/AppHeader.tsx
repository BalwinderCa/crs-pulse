import React, { useEffect, useState } from 'react';
import { StyleSheet, TouchableOpacity, View } from 'react-native';
import { Text } from '@/components/common/AppText';
import { Ionicons, MaterialCommunityIcons } from '@expo/vector-icons';
import { useTranslation } from 'react-i18next';
import { useNavigation } from '@react-navigation/native';
import type { NativeStackNavigationProp } from '@react-navigation/native-stack';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Logo } from '@/components/common/Logo';
import { ProCrown } from '@/features/pro/components/ProCrown';
import { SideMenu } from '@/features/dashboard/components/SideMenu';
import { useNotificationsStore } from '@/features/notifications/store/notificationsStore';
import { useHasUnseenDraw } from '@/features/notifications/useHasUnseenDraw';
import { useProcessingTimesBadge } from '@/hooks/useProcessingTimesBadge';
import { useDrawsStore } from '@/store/drawsStore';
import { spacing, typography } from '@/theme';
import { useColors } from '@/hooks/useColors';
import { palette } from '@/theme';
import { useAccentColor } from '@/hooks/useAccentColor';
import { purchasesAvailable, useProStore } from '@/store/proStore';
import type { RootStackParamList } from '@/types';

type Props = {
  /** Page name shown under the wordmark, e.g. "Home". */
  title: string;
  /**
   * 'tab'   — used inside a SafeAreaView: shows the side-menu hamburger
   * 'stack' — pushed screen: adds top inset, bottom border and a back button
   */
  variant?: 'tab' | 'stack';
  /** Override the stack back action (e.g. wizard step-back). */
  onBackPress?: () => void;
  right?: React.ReactNode;
};

export function AppHeader({ title, variant = 'tab', onBackPress, right }: Props) {
  const c = useColors();
  const accent = useAccentColor();
  const proPaid = useProStore((st) => st.active);
  const insets = useSafeAreaInsets();
  const { t } = useTranslation();
  const navigation = useNavigation<NativeStackNavigationProp<RootStackParamList>>();
  const [menuOpen, setMenuOpen] = useState(false);
  const isStack = variant === 'stack';

  const latestDraw = useDrawsStore((s) => s.draws[0]);
  const { seenDraw, loaded, markSeen } = useNotificationsStore();
  const hasProcessingUpdate = useProcessingTimesBadge();

  // First run: initialize quietly so a fresh install doesn't start with a badge
  useEffect(() => {
    if (loaded && seenDraw === null && latestDraw) {
      markSeen(latestDraw.draw_number);
    }
  }, [loaded, seenDraw, latestDraw, markSeen]);

  const hasUnseen = useHasUnseenDraw();

  return (
    <View
      style={[
        s.container,
        isStack && {
          paddingTop: insets.top + spacing.sm,
          paddingHorizontal: spacing.base,
          borderBottomWidth: StyleSheet.hairlineWidth,
          borderBottomColor: c.border,
        },
      ]}
    >
      {isStack ? (
        /* Internal page: back chevron (left) · centered title (flex) · right slot */
        <>
          <TouchableOpacity ph-label="header-back"
            onPress={onBackPress ?? (() => navigation.goBack())}
            hitSlop={16}
            style={[s.iconBtn, s.stackSide]}
            accessibilityRole="button"
            accessibilityLabel={t('common.goBackFrom', { title })}
          >
            <Ionicons name="chevron-back" size={26} color={c.textPrimary} />
          </TouchableOpacity>
          <Text style={[s.stackTitle, { color: c.textPrimary }]} numberOfLines={1} maxFontSizeMultiplier={1.3}>
            {title}
          </Text>
          <View style={[s.stackSide, s.stackRight]}>{right}</View>
        </>
      ) : (
        /* Main tab page: menu + label (left) · brand lockup (center) · actions (right) */
        <>
          <View style={s.sideLeft}>
            <TouchableOpacity ph-label="header-menu"
              onPress={() => setMenuOpen(true)}
              hitSlop={12}
              style={s.iconBtn}
              accessibilityRole="button"
              accessibilityLabel={t('common.openMenu')}
            >
              <Ionicons name="menu" size={26} color={c.textPrimary} />
              {hasProcessingUpdate && (
                <View style={[s.badge, s.menuBadge, { backgroundColor: palette.danger }]} />
              )}
            </TouchableOpacity>
            <Text style={[s.titleText, { color: c.textMuted }]} numberOfLines={1} maxFontSizeMultiplier={1.1}>
              {t('common.menu')}
            </Text>
          </View>

          <View style={s.brandCenter}>
            <Logo size={15} />
            {/* Subscribers get a small crown on the wordmark instead of the PRO button. */}
            {proPaid && (
              <MaterialCommunityIcons name="crown" size={14} color={accent} style={s.brandCrown}
                accessibilityLabel={t('pro.activeHeadline')} />
            )}
          </View>

          <View style={s.sideRight}>
            {right}
            <TouchableOpacity ph-label="header-notifications"
              onPress={() => navigation.navigate('Notifications')}
              hitSlop={12}
              style={s.iconBtn}
              accessibilityRole="button"
              accessibilityLabel={t('notifications.title')}
            >
              <Ionicons name="notifications-outline" size={23} color={c.textPrimary} />
              {hasUnseen && <View style={[s.badge, { backgroundColor: palette.danger }]} />}
            </TouchableOpacity>
            {!proPaid && purchasesAvailable() && (
              <TouchableOpacity ph-label="header-go-pro" onPress={() => navigation.navigate('Pro', { source: 'header' })} hitSlop={8}
                style={[s.iconBtn, s.crownBtn]} accessibilityRole="button" accessibilityLabel={t('pro.goPro')}>
                <ProCrown color={accent} />
                <View style={[s.proTag, { backgroundColor: accent, borderColor: c.surfacePrimary }]}>
                  <Text style={s.proTagTxt} maxFontSizeMultiplier={1}>{t('pro.proBadge')}</Text>
                </View>
              </TouchableOpacity>
            )}
          </View>
        </>
      )}
      <SideMenu
        visible={menuOpen}
        onClose={() => setMenuOpen(false)}
        onOpen={() => setMenuOpen(true)}
      />
    </View>
  );
}

const s = StyleSheet.create({
  container: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingTop: spacing.base,
    paddingBottom: spacing.md,
  },
  sideLeft:    { flex: 1, flexDirection: 'row', alignItems: 'center', gap: spacing.xs, minWidth: 0 },
  stackTitle:  { flex: 1, textAlign: 'center', fontSize: typography.lg, fontWeight: typography.bold, letterSpacing: -0.3 },
  stackSide:   { minWidth: 40, flexDirection: 'row', alignItems: 'center' },
  stackRight:  { justifyContent: 'flex-end' },
  brandCenter: { flexDirection: 'row', alignItems: 'center' },
  sideRight:   { flex: 1, flexDirection: 'row', alignItems: 'center', justifyContent: 'flex-end', gap: spacing.md },
  iconBtn:     { padding: 2 },
  brandCrown:  { position: 'absolute', top: -9, right: -11, transform: [{ rotate: '18deg' }] },
  crownBtn:    { marginLeft: -9, marginRight: 12 },
  proTag:      { position: 'absolute', top: -8, left: 18, width: 28, alignItems: 'center', borderRadius: 6, borderWidth: 1.5, paddingVertical: 0 },
  proTagTxt:   { color: palette.white, fontSize: 8, fontWeight: '900', letterSpacing: 0.4 },
  badge: {
    position: 'absolute', top: 1, right: 1,
    width: 9, height: 9, borderRadius: 5,
  },
  // The hamburger's top bar reaches the icon's corner, so the dot sits just
  // outside it rather than on top of the glyph.
  menuBadge: { top: -3, right: -4, width: 8, height: 8, borderRadius: 4 },
  titleText: {
    flexShrink: 1,
    fontSize: typography.xs, fontWeight: typography.semibold,
    letterSpacing: 0.6, textTransform: 'uppercase',
  },
});
