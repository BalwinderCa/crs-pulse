import React, { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { useNavigation } from '@react-navigation/native';
import type { NativeStackNavigationProp } from '@react-navigation/native-stack';
import { format } from 'date-fns';
import { enUS, fr } from 'date-fns/locale';
import { ConfirmDialog } from '@/components/common/ConfirmDialog';
import { STORAGE_KEYS } from '@/constants';
import { purchasesAvailable, useProStore } from '@/store/proStore';
import type { RootStackParamList } from '@/types';

/**
 * Shown once, during the free week: when it ends and what will need Pro.
 * Never shown to subscribers or where Pro can't be bought.
 */
export function ProNotice() {
  const { t, i18n } = useTranslation();
  const navigation = useNavigation<NativeStackNavigationProp<RootStackParamList>>();
  const active = useProStore((st) => st.active);
  const trialEnds = useProStore((st) => st.trialEnds);
  const [unseen, setUnseen] = useState(false);
  const due = purchasesAvailable() && !active && trialEnds !== null && Date.now() < trialEnds;

  useEffect(() => {
    if (!due) return;
    AsyncStorage.getItem(STORAGE_KEYS.PRO_NOTICE_SEEN)
      .then((v) => setUnseen(v !== 'true'))
      .catch(() => {});
  }, [due]);

  if (!due || !unseen || trialEnds === null) return null;

  const close = () => {
    setUnseen(false);
    void AsyncStorage.setItem(STORAGE_KEYS.PRO_NOTICE_SEEN, 'true').catch(() => {});
  };
  const french = i18n.language === 'fr';
  const date = format(trialEnds, french ? 'd MMMM' : 'MMMM d', { locale: french ? fr : enUS });

  return (
    <ConfirmDialog
      visible
      icon="time-outline"
      phLabel="pro-notice"
      title={t('pro.noticeTitle', { date })}
      message={t('pro.noticeMessage')}
      confirmLabel={t('pro.noticeSee')}
      cancelLabel={t('pro.noticeOk')}
      onConfirm={() => { close(); navigation.navigate('Pro'); }}
      onCancel={close}
    />
  );
}
