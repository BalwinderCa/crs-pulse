import { useRef } from 'react';
import {
  FlatList,
  StyleSheet,
  TouchableOpacity,
  View,
  useWindowDimensions,
} from 'react-native';
import { Text } from '@/components/common/AppText';
import { Ionicons } from '@expo/vector-icons';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { useNavigation } from '@react-navigation/native';
import type { NativeStackNavigationProp } from '@react-navigation/native-stack';
import { useTranslation } from 'react-i18next';
import i18n from '@/i18n';
import { useProfileStore } from '@/store/profileStore';
import type { AppLanguage } from '@/store/profileStore';
import { STORAGE_KEYS } from '@/constants';
import { spacing, typography } from '@/theme';
import { useColors } from '@/hooks/useColors';
import { useAccentColor } from '@/hooks/useAccentColor';
import { AlertsSlide } from '../components/AlertsSlide';
import { WelcomeSlide } from '../components/WelcomeSlide';
import type { RootStackParamList } from '@/types';
import { track } from '@/services/analyticsService';

const SLIDES = ['welcome', 'alerts'];

export async function markOnboardingSeen(): Promise<void> {
  try {
    await AsyncStorage.setItem(STORAGE_KEYS.ONBOARDING_SEEN, 'true');
  } catch {}
}

export default function OnboardingScreen() {
  const c = useColors();
  const accent = useAccentColor();
  const { width } = useWindowDimensions();
  const navigation = useNavigation<NativeStackNavigationProp<RootStackParamList>>();
  const { t } = useTranslation();
  const save = useProfileStore((s) => s.save);
  const profile = useProfileStore((s) => s.profile);
  const listRef = useRef<FlatList<string>>(null);

  const finish = (skipped: boolean) => {
    track('onboarding_completed', { skipped });
    markOnboardingSeen();
    navigation.replace('Main');
  };

  const toggleLanguage = async () => {
    const next: AppLanguage = (profile?.language ?? 'en') === 'en' ? 'fr' : 'en';
    await i18n.changeLanguage(next);
    await save({ language: next });
  };

  const langBtn = (
    <TouchableOpacity ph-label="onboarding-language" onPress={toggleLanguage} hitSlop={12} style={s.langBtn} accessibilityRole="button">
      <Ionicons name="globe-outline" size={18} color={accent} />
      <Text style={[s.langText, { color: accent }]}>{t('onboarding.languageBtn')}</Text>
    </TouchableOpacity>
  );

  return (
    <View style={[s.wrap, { backgroundColor: c.surfacePrimary }]}>
      <FlatList
        ref={listRef}
        data={SLIDES}
        extraData={[c, t, width]}
        keyExtractor={(k) => k}
        horizontal
        pagingEnabled
        bounces={false}
        showsHorizontalScrollIndicator={false}
        getItemLayout={(_, i) => ({ length: width, offset: width * i, index: i })}
        renderItem={({ item }) => (item === 'welcome'
          ? <WelcomeSlide width={width} languageButton={langBtn} onSkip={() => finish(true)}
              onNext={() => listRef.current?.scrollToIndex({ index: 1, animated: true })} />
          : <AlertsSlide width={width} languageButton={langBtn} onDone={() => finish(false)} />)}
      />
    </View>
  );
}

const s = StyleSheet.create({
  wrap:   { flex: 1 },
  langBtn:  { flexDirection: 'row', alignItems: 'center', gap: spacing.xs, padding: spacing.xs },
  langText: { fontSize: typography.sm, fontWeight: typography.semibold },
});
