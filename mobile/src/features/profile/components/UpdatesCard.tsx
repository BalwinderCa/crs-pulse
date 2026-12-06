import React, { useState } from 'react';
import { ActivityIndicator, Linking, Platform, StyleSheet, TouchableOpacity, View } from 'react-native';
import * as Updates from 'expo-updates';
import { Ionicons } from '@expo/vector-icons';
import { useTranslation } from 'react-i18next';
import i18n from '@/i18n';
import { Text } from '@/components/common/AppText';
import { Card } from '@/components/common/Card';
import { APP_VERSION, STORE_URL } from '@/constants';
import { downloadUpdate } from '@/services/otaService';
import { track } from '@/services/analyticsService';
import { borderRadius, spacing, typography } from '@/theme';
import { useColors } from '@/hooks/useColors';
import { useAccentColor } from '@/hooks/useAccentColor';

type Result = 'ready' | 'current' | 'failed' | null;

/** Settings: the running version, a manual over-the-air update check, and the store link. */
export default function UpdatesCard() {
  const { t } = useTranslation();
  const c = useColors();
  const accent = useAccentColor();
  const { currentlyRunning, isChecking, isDownloading, isUpdatePending } = Updates.useUpdates();
  const [checking, setChecking] = useState(false);
  const [result, setResult] = useState<Result>(null);

  const enabled = Updates.isEnabled;
  // The launch check may already have downloaded one before anything is tapped.
  const ready = enabled && (isUpdatePending || result === 'ready');
  const busy = enabled && !ready && (checking || isChecking || isDownloading);

  const check = async () => {
    setChecking(true);
    setResult(null);
    const r = await downloadUpdate().catch(() => 'failed' as const);
    setResult(r);
    setChecking(false);
    track('update_check', { outcome: r });
  };
  const restart = () => { void Updates.reloadAsync().catch(() => setResult('failed')); };

  const updated = !currentlyRunning.isEmbeddedLaunch && currentlyRunning.createdAt
    ? currentlyRunning.createdAt.toLocaleDateString(i18n.language, { month: 'short', day: 'numeric', year: 'numeric' })
    : null;

  const status = !enabled ? t('updates.unavailable')
    : ready ? t('updates.ready')
    : busy ? t(isDownloading ? 'updates.downloading' : 'updates.checking')
    : result === 'current' ? t('updates.current')
    : result === 'failed' ? t('updates.failed')
    : null;

  return (
    <Card style={s.card}>
      <View>
        <Text style={[s.version, { color: c.textPrimary }]}>{t('common.version', { version: APP_VERSION })}</Text>
        {updated && <Text style={[s.hint, { color: c.textMuted }]}>{t('updates.updatedOn', { date: updated })}</Text>}
      </View>
      {status && <Text style={[s.hint, { color: c.textSecondary }]} accessibilityLiveRegion="polite">{status}</Text>}
      {enabled && (
        <TouchableOpacity
          ph-label={ready ? 'profile-update-restart' : 'profile-update-check'}
          onPress={ready ? restart : () => { void check(); }}
          disabled={busy}
          style={[s.button, { borderColor: accent }, ready && { backgroundColor: accent }]}
          accessibilityRole="button"
          accessibilityState={{ disabled: busy, busy }}
        >
          {busy
            ? <ActivityIndicator size="small" color={accent} />
            : <Text style={[s.buttonTxt, { color: ready ? '#fff' : accent }]}>{t(ready ? 'updates.restart' : 'updates.check')}</Text>}
        </TouchableOpacity>
      )}
      <TouchableOpacity
        ph-label="profile-update-store"
        onPress={() => { void Linking.openURL(STORE_URL).catch(() => {}); }}
        style={s.store}
        accessibilityRole="link"
      >
        <Text style={[s.hint, { color: c.textSecondary }]}>{t(Platform.OS === 'ios' ? 'updates.appStore' : 'updates.googlePlay')}</Text>
        <Ionicons name="open-outline" size={16} color={c.textMuted} />
      </TouchableOpacity>
    </Card>
  );
}

const s = StyleSheet.create({
  card: { gap: spacing.sm, marginBottom: spacing.sm },
  version: { fontSize: typography.sm, fontWeight: typography.bold },
  hint: { fontSize: typography.xs },
  button: { borderWidth: 1, borderRadius: borderRadius.md, paddingVertical: 10, minHeight: 42, alignItems: 'center', justifyContent: 'center' },
  buttonTxt: { fontSize: typography.sm, fontWeight: typography.bold },
  store: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingVertical: 4 },
});
