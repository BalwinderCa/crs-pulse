import React, { useEffect, useState } from 'react';
import { StyleSheet, View } from 'react-native';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { useNavigation } from '@react-navigation/native';
import type { NativeStackNavigationProp } from '@react-navigation/native-stack';
import { useTranslation } from 'react-i18next';
import { Ionicons } from '@expo/vector-icons';
import { format } from 'date-fns';
import { enUS, fr } from 'date-fns/locale';
import { Text } from '@/components/common/AppText';
import { STORAGE_KEYS } from '@/constants';
import { PRO_TRIAL_MS, purchasesAvailable, useProStore, trialDaysLeft, inFreeWeek } from '@/store/proStore';
import { borderRadius, spacing, typography } from '@/theme';
import { useColors } from '@/hooks/useColors';
import { useAccentColor } from '@/hooks/useAccentColor';
import type { RootStackParamList } from '@/types';
import { ProSheet } from './ProSheet';


/** On the install day, which isn't free: says the free week is coming. */
export function ProStartsTomorrow() {
  const { t } = useTranslation();
  const c = useColors();
  const accent = useAccentColor();
  const active = useProStore((st) => st.active);
  const trialEnds = useProStore((st) => st.trialEnds);
  const due = purchasesAvailable() && !active && trialEnds !== null && Date.now() < trialEnds - PRO_TRIAL_MS;
  if (!due) return null;
  return (
    <View style={[s.soon, { backgroundColor: accent + '14', borderColor: accent + '30' }]}>
      <Ionicons name="gift-outline" size={18} color={accent} />
      <Text style={[s.soonTxt, { color: c.textPrimary }]}>{t('pro.startsTomorrow')}</Text>
    </View>
  );
}

/** True until the flag under `key` is saved; false while it's being read. */
function useUnseen(key: string, due: boolean): [boolean, () => void] {
  const [unseen, setUnseen] = useState(false);
  useEffect(() => {
    if (!due) return;
    AsyncStorage.getItem(key)
      .then((v) => setUnseen(v !== 'true'))
      .catch(() => {});
  }, [key, due]);
  const dismiss = () => {
    setUnseen(false);
    void AsyncStorage.setItem(key, 'true').catch(() => {});
  };
  return [due && unseen, dismiss];
}

/**
 * Shown once, during the free week: what's unlocked, until when, and what
 * changes afterwards. Never shown to subscribers or where Pro can't be bought.
 */
export function ProNotice() {
  const { t, i18n } = useTranslation();
  const navigation = useNavigation<NativeStackNavigationProp<RootStackParamList>>();
  const c = useColors();
  const accent = useAccentColor();
  const active = useProStore((st) => st.active);
  const trialEnds = useProStore((st) => st.trialEnds);
  const due = purchasesAvailable() && !active && inFreeWeek(trialEnds);
  const [visible, close] = useUnseen(STORAGE_KEYS.PRO_NOTICE_SEEN, due);

  if (!visible || trialEnds === null) return null;

  const french = i18n.language === 'fr';
  const date = format(trialEnds - 1, french ? 'd MMMM' : 'MMMM d', { locale: french ? fr : enUS });
  const left = trialEnds - Date.now();
  const used = Math.min(1, Math.max(0.04, 1 - left / PRO_TRIAL_MS));

  return (
    <ProSheet
      title={t('pro.noticeGift')}
      subtitle={t('pro.noticeUnlocked', { date })}
      primary={{ label: t('pro.noticeStart'), phLabel: 'pro-notice-cancel', onPress: close }}
      secondary={{ label: t('pro.noticeSee'), phLabel: 'pro-notice-confirm',
        onPress: () => { close(); navigation.navigate('Pro', { source: 'notice' }); } }}
      footnote={t('pro.noticeAfter', { date })}
      onClose={close}
    >
      <View style={[s.week, { borderColor: c.border }]}>
        <View style={s.weekRow}>
          <Text style={[s.weekEdge, { color: c.textMuted }]}>{t('pro.today')}</Text>
          <Text style={[s.weekLeft, { color: accent }]}>{t('pro.noticeDays', { count: trialDaysLeft(trialEnds) })}</Text>
          <Text style={[s.weekEdge, { color: c.textMuted }]}>{date}</Text>
        </View>
        <View style={[s.track, { backgroundColor: accent + '22' }]}>
          <View style={[s.fill, { backgroundColor: accent, width: `${used * 100}%` }]} />
        </View>
        <View style={s.free}>
          <Ionicons name="shield-checkmark" size={15} color={accent} />
          <Text style={[s.freeTxt, { color: c.textPrimary }]}>{t('pro.noticeNoPay')}</Text>
        </View>
      </View>
    </ProSheet>
  );
}

/**
 * Shown once after the free week, so locked alerts and returning ads don't come
 * as a surprise. Someone who has subscribed never sees it, even if they later stop.
 */
export function ProEnded() {
  const { t } = useTranslation();
  const navigation = useNavigation<NativeStackNavigationProp<RootStackParamList>>();
  const active = useProStore((st) => st.active);
  const trialEnds = useProStore((st) => st.trialEnds);
  const due = purchasesAvailable() && !active && trialEnds !== null && Date.now() >= trialEnds;
  const [visible, close] = useUnseen(STORAGE_KEYS.PRO_ENDED_SEEN, due);

  useEffect(() => {
    if (active) void AsyncStorage.setItem(STORAGE_KEYS.PRO_ENDED_SEEN, 'true').catch(() => {});
  }, [active]);

  if (!visible) return null;

  return (
    <ProSheet
      locked
      title={t('pro.endedTitle')}
      subtitle={t('pro.endedSub')}
      primary={{ label: t('pro.noticeSee'), phLabel: 'pro-ended-confirm',
        onPress: () => { close(); navigation.navigate('Pro', { source: 'ended' }); } }}
      secondary={{ label: t('pro.endedLater'), phLabel: 'pro-ended-cancel', onPress: close }}
      footnote={t('pro.endedNote')}
      onClose={close}
    />
  );
}

const s = StyleSheet.create({
  soon: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm, borderWidth: 1, borderRadius: borderRadius.md,
          paddingVertical: spacing.md, paddingHorizontal: spacing.base, marginBottom: spacing.sm },
  soonTxt: { flex: 1, fontSize: typography.sm, fontWeight: typography.medium },
  week: { borderWidth: 1, borderRadius: borderRadius.lg, padding: spacing.md, gap: spacing.sm },
  weekRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: spacing.sm },
  weekEdge: { fontSize: typography.xs, fontWeight: typography.semibold },
  weekLeft: { flexShrink: 1, fontSize: typography.xs, fontWeight: typography.bold, textAlign: 'center' },
  track: { height: 8, borderRadius: 4, overflow: 'hidden' },
  fill: { height: 8, borderRadius: 4 },
  free: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 6 },
  freeTxt: { flexShrink: 1, fontSize: typography.sm, fontWeight: typography.semibold },
});
