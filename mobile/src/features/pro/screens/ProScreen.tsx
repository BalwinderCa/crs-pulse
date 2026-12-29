import React, { useEffect, useMemo, useState } from 'react';
import { ActivityIndicator, Linking, Platform, ScrollView, StyleSheet, TouchableOpacity, useWindowDimensions, View } from 'react-native';
import { Text } from '@/components/common/AppText';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useTranslation } from 'react-i18next';
import { StatusBar } from 'expo-status-bar';
import { useNavigation, useRoute, type RouteProp } from '@react-navigation/native';
import { Ionicons } from '@expo/vector-icons';
import Toast from 'react-native-toast-message';
import type { PurchasesPackage } from 'react-native-purchases';
import { Button } from '@/components/common/Button';
import { palette, spacing, typography } from '@/theme';
import { useAccentColor } from '@/hooks/useAccentColor';
import { PRIVACY_POLICY_URL, TERMS_OF_USE_URL } from '@/constants';
import { MANAGE_SUBSCRIPTIONS_URL, purchasesAvailable, purchasesModule, restorePro, useProStore } from '@/store/proStore';
import * as Device from 'expo-device';
import { track } from '@/services/analyticsService';
import { useProSeenStore } from '../proSeenStore';
import { purchaseFailure, toPlans, type PlanPackage } from '../plans';
import type { RootStackParamList } from '@/types';

/** Always dark, in both themes: the giant "Ads OFF" switch is the page. The user's accent marks the plan and the button. */
const INK = { bg: '#18141A', card: '#262027', line: '#4A404B', close: '#352D36', muted: '#BDB2B9' };

// The real Canadian prices, for simulators and builds without a RevenueCat key. Never in a release build.
const SAMPLE: PlanPackage[] = [
  { identifier: '$rc_monthly', packageType: 'MONTHLY', product: { identifier: 'm', price: 3.99, priceString: 'CA$3.99' } },
  { identifier: '$rc_annual', packageType: 'ANNUAL', product: { identifier: 'y', price: 19.99, priceString: 'CA$19.99', currencyCode: 'CAD',
    pricePerMonthString: 'CA$1.67' } },
  { identifier: '$rc_lifetime', packageType: 'LIFETIME', product: { identifier: 'l', price: 29.99, priceString: 'CA$29.99' } },
];

/** Pro paywall: the switch, the plans, buy and restore. */
export default function ProScreen() {
  const accent = useAccentColor();
  const insets = useSafeAreaInsets();
  const { width, height } = useWindowDimensions();
  const navigation = useNavigation();
  const { t } = useTranslation();
  const { active, expires } = useProStore();
  const ownsForever = active && expires === null;

  const [packages, setPackages] = useState<PlanPackage[] | null>(null);
  const [ineligible, setIneligible] = useState<Set<string>>(new Set());
  const [chosen, setChosen] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const canBuy = purchasesAvailable();

  const source = useRoute<RouteProp<RootStackParamList, 'Pro'>>().params?.source ?? 'other';
  // Once per visit.
  useEffect(() => { track('paywall_viewed', { source }); void useProSeenStore.getState().markSeen(); }, []); // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => {
    if (active) return;
    const P = purchasesModule();
    // A simulator has no Apple account, so the App Store would quote it US prices.
    if (__DEV__ && (!P || !Device.isDevice)) { setPackages(SAMPLE); return; }
    if (!P) return;
    P.getOfferings()
      .then(async (o) => {
        const list = (o.current?.availablePackages ?? []) as unknown as PlanPackage[];
        setPackages(list.length || !__DEV__ ? list : SAMPLE);
        if (!list.length) track('plans_unavailable', { reason: 'empty' });
        // iOS only knows trial eligibility on request; someone who already had a free week sees the plain price.
        if (Platform.OS === 'ios' && list.length) {
          const res = await P.checkTrialOrIntroductoryPriceEligibility(list.map((p) => p.product.identifier)).catch(() => ({}));
          setIneligible(new Set(Object.entries(res).filter(([, v]) => (v as { status: number }).status === 1).map(([k]) => k)));
        }
      })
      // A dev build without the native module (or store products) still shows the design.
      .catch(() => {
        setPackages(__DEV__ ? SAMPLE : []);
        track('plans_unavailable', { reason: 'error' });
      });
  }, [active]);

  const plans = useMemo(() => toPlans(packages ?? []).map((p) => (ineligible.has(p.productId) ? { ...p, trialDays: null } : p)),
    [packages, ineligible]);
  useEffect(() => { if (!chosen && plans[0]) setChosen(plans[0].id); }, [plans, chosen]);
  const plan = plans.find((p) => p.id === chosen) ?? null;
  const trial = plan?.trialDays ?? null;
  const once = plan?.kind === 'lifetime';

  const buy = async () => {
    const P = purchasesModule();
    const pkg = (packages as unknown as PurchasesPackage[] | null)?.find((p) => p.identifier === chosen);
    if (!P || !pkg) return;
    setBusy(true);
    const kind = plan?.kind ?? 'monthly';
    track('purchase_started', { plan: kind });
    try {
      await P.purchasePackage(pkg);
      track('purchase_result', { plan: kind, outcome: 'success' });
      Toast.show({ type: 'success', text1: t('pro.welcome') });
      navigation.goBack();
    } catch (e) {
      const failure = purchaseFailure(e);
      track('purchase_result', { plan: kind, ...failure });
      if (failure.outcome === 'failed') Toast.show({ type: 'error', text1: t('pro.buyFailed') });
    } finally {
      setBusy(false);
    }
  };

  const restore = async () => {
    setBusy(true);
    const r = await restorePro();
    setBusy(false);
    Toast.show(r === 'restored' ? { type: 'success', text1: t('pro.restored') }
      : r === 'none' ? { type: 'info', text1: t('pro.nothingToRestore') }
      : { type: 'error', text1: t('pro.restoreFailed') });
  };

  const showPlans = !active && plans.length > 0;

  // The switch fills the width of a phone, and shrinks on short screens so the plans stay in view.
  const w = Math.min(width - 40, 350) * (height < 700 ? 0.62 : height < 830 ? 0.86 : 1);
  const h = w * 0.44;
  const knob = h - w * 0.063;

  const note = !plan ? '' : once ? t('pro.noRenewal')
    : t(plan.kind === 'yearly' ? 'pro.renewsYearly' : 'pro.renewsMonthly', { price: plan.price });

  return (
    <View style={[s.wrap, { paddingTop: insets.top }]}>
      <StatusBar style="light" />
      <TouchableOpacity ph-label="pro-close" onPress={() => navigation.goBack()} accessibilityRole="button"
        accessibilityLabel={t('common.close')} style={s.close}>
        <Ionicons name="close" size={22} color={palette.white} />
      </TouchableOpacity>

      <ScrollView contentContainerStyle={s.content} showsVerticalScrollIndicator={false}>
        <View>
          <View accessible accessibilityRole="header" accessibilityLabel={t('pro.switchLabel')}>
            <Text allowFontScaling={false} style={[s.ads, { fontSize: w * 0.262, lineHeight: w * 0.29 }]}>{t('pro.switchAds')}</Text>
            <View style={[s.track, { width: w, height: h, borderRadius: h / 2, paddingLeft: (h - knob) / 2 }]}>
              <View style={[s.knob, { width: knob, height: knob, borderRadius: knob / 2 }]} />
              <Text allowFontScaling={false} numberOfLines={1} adjustsFontSizeToFit
                style={[s.off, { fontSize: w * 0.205, lineHeight: w * 0.25 }]}>{t('pro.switchOff')}</Text>
            </View>
          </View>
          <Text style={s.lead}>{active ? t('pro.activeHeadline') : t('pro.headline')}</Text>
          <Text style={[s.lead, s.leadSecond]}>{active ? t('pro.statusActive') : t('pro.subhead')}</Text>
        </View>

        {showPlans && (
          <View style={s.plans}>
            {plans.map((p) => {
              const on = p.id === chosen;
              return (
                <TouchableOpacity key={p.id} ph-label={`pro-plan-${p.kind}`} activeOpacity={0.85}
                  onPress={() => setChosen(p.id)} accessibilityRole="radio" accessibilityState={{ selected: on }}
                  style={[s.plan, on && { backgroundColor: accent + '40', borderColor: accent }]}>
                  <View style={[s.radio, on && { borderColor: accent, backgroundColor: accent }]}>
                    {on && <View style={s.radioDot} />}
                  </View>
                  <View style={s.flex}>
                    <View style={s.nameRow}>
                      <Text style={s.planName}>{t(`pro.${p.kind}`)}</Text>
                      {p.offPercent !== null ? <Text style={s.save}>{t('pro.off', { percent: p.offPercent })}</Text>
                        : p.savePercent !== null && <Text style={s.save}>{t('pro.save', { percent: p.savePercent })}</Text>}
                    </View>
                    <Text style={s.planSub}>
                      {p.kind === 'lifetime' ? t('pro.lifetimeSub')
                        : p.kind === 'yearly' && p.perMonth ? t('pro.aMonth', { price: p.perMonth })
                        : t('pro.cancelAnytime')}
                    </Text>
                  </View>
                  <View style={s.planRight}>
                    <Text style={s.planPrice}>{p.price}</Text>
                    <Text style={s.planPer}>{t(p.kind === 'lifetime' ? 'pro.oneTime' : p.kind === 'yearly' ? 'pro.perYear' : 'pro.perMonth')}</Text>
                  </View>
                </TouchableOpacity>
              );
            })}
          </View>
        )}
        {!active && !showPlans && (
          packages === null && canBuy
            ? <ActivityIndicator color={palette.white} />
            : <Text style={s.note}>{t(canBuy ? 'pro.noPlans' : 'pro.unavailable')}</Text>
        )}
      </ScrollView>

      {/* Pinned action */}
      <View style={[s.bar, { paddingBottom: insets.bottom + spacing.xs }]}>
        {ownsForever ? null : active ? (
          <Button title={t('pro.manage')} fullWidth size="lg" style={s.buy} onPress={() => { void Linking.openURL(MANAGE_SUBSCRIPTIONS_URL); }} />
        ) : showPlans ? (
          <>
            <Button ph-label="pro-buy" fullWidth size="lg" style={s.buy} onPress={buy} disabled={busy || !chosen || !canBuy} loading={busy}
              title={trial !== null ? t('pro.startTrial', { count: trial })
                : t(once ? 'pro.buyOnce' : plan?.kind === 'yearly' ? 'pro.buyYear' : 'pro.buyMonth', { price: plan?.price ?? '' })} />
            <Text style={s.note}>{trial !== null ? `${t('pro.noPaymentNow')}\n${note}` : note}</Text>
          </>
        ) : null}
        <View style={s.links}>
          {canBuy && !active && (
            <TouchableOpacity ph-label="pro-restore" onPress={restore} disabled={busy} style={s.linkBtn} accessibilityRole="button">
              <Text style={s.link}>{t('pro.restore')}</Text>
            </TouchableOpacity>
          )}
          <TouchableOpacity onPress={() => { void Linking.openURL(TERMS_OF_USE_URL); }} style={s.linkBtn} accessibilityRole="link">
            <Text style={s.link}>{t('pro.terms')}</Text>
          </TouchableOpacity>
          <TouchableOpacity onPress={() => { void Linking.openURL(PRIVACY_POLICY_URL); }} style={s.linkBtn} accessibilityRole="link">
            <Text style={s.link}>{t('pro.privacy')}</Text>
          </TouchableOpacity>
        </View>
      </View>
    </View>
  );
}

const s = StyleSheet.create({
  wrap: { flex: 1, backgroundColor: INK.bg },
  flex: { flex: 1, minWidth: 0 },
  close: { width: 44, height: 44, borderRadius: 22, marginLeft: 20, marginTop: spacing.xs, alignItems: 'center', justifyContent: 'center',
           backgroundColor: INK.close },
  content: { flexGrow: 1, justifyContent: 'space-between', gap: spacing.lg, paddingHorizontal: 20, paddingTop: spacing.xs, paddingBottom: 14 },
  ads: { color: palette.white, fontWeight: '900', letterSpacing: -3 },
  track: { marginTop: spacing.sm, flexDirection: 'row', alignItems: 'center', backgroundColor: INK.line },
  knob: { backgroundColor: palette.white, shadowColor: '#000', shadowOpacity: 0.4, shadowRadius: 12, shadowOffset: { width: 0, height: 8 }, elevation: 8 },
  off: { flex: 1, marginLeft: spacing.sm, marginRight: spacing.xl, textAlign: 'center', color: palette.white, fontWeight: '900' },
  lead: { marginTop: spacing.lg, marginHorizontal: spacing.xs, fontSize: 17, lineHeight: 24, color: palette.white },
  leadSecond: { marginTop: 0 },
  plans: { gap: spacing.sm },
  plan: { flexDirection: 'row', alignItems: 'center', gap: spacing.md, minHeight: 60, paddingHorizontal: 14, paddingVertical: spacing.sm,
          borderRadius: 18, borderWidth: 2, borderColor: INK.line, backgroundColor: INK.card },
  radio: { width: 22, height: 22, borderRadius: 11, borderWidth: 2, borderColor: INK.muted, alignItems: 'center', justifyContent: 'center' },
  radioDot: { width: 8, height: 8, borderRadius: 4, backgroundColor: palette.white },
  planName: { fontSize: typography.base, fontWeight: typography.bold, color: palette.white },
  nameRow: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm },
  save: { overflow: 'hidden', paddingHorizontal: 7, paddingVertical: 2, borderRadius: 8, backgroundColor: palette.success,
          fontSize: typography.xs, fontWeight: '800', color: INK.bg },
  planSub: { fontSize: typography.sm, marginTop: 1, color: INK.muted },
  planRight: { alignItems: 'flex-end' },
  planPrice: { fontSize: typography.lg, fontWeight: '800', color: palette.white },
  planPer: { fontSize: typography.xs, color: INK.muted },
  bar: { paddingHorizontal: 20 },
  buy: { height: 56, borderRadius: 28 },
  note: { marginTop: 10, fontSize: typography.sm, lineHeight: 18, textAlign: 'center', color: INK.muted },
  links: { flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'center', gap: spacing.sm },
  linkBtn: { minHeight: 44, paddingHorizontal: spacing.sm, justifyContent: 'center' },
  link: { fontSize: typography.sm, fontWeight: typography.semibold, color: INK.muted },
});
