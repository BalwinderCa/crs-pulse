import { useEffect, useRef, useState } from 'react';
import i18n from '@/i18n';
import { NavigationContainer } from '@react-navigation/native';
import { createNativeStackNavigator } from '@react-navigation/native-stack';
import * as ExpoSplash from 'expo-splash-screen';
import { StatusBar } from 'expo-status-bar';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { STORAGE_KEYS, MONETIZATION_ENABLED } from '@/constants';
import { useProfileStore, DEFAULT_PROFILE } from '@/store/profileStore';
import { useResolvedScheme } from '@/hooks/useColors';
import { loadAppFont } from '@/theme/fonts';
import { usePushPrefs } from '@/hooks/useDrawNotifications';
import { useDrawsStore } from '@/store/drawsStore';
import MainNavigator from './MainNavigator';
import { navigationRef, flushPendingPush, openedFromPush } from './pushNavigation';
import { applyUpdateAtLaunch } from '@/services/otaService';
import FaqScreen from '@/features/faq/screens/FaqScreen';
import ReportIssueScreen from '@/features/support/screens/ReportIssueScreen';
import MyProfileScreen from '@/features/profile/screens/MyProfileScreen';
import ProScreen from '@/features/pro/screens/ProScreen';
import SinpCalculatorScreen from '@/features/sinp/screens/SinpCalculatorScreen';
import OnboardingScreen from '@/features/onboarding/screens/OnboardingScreen';
import CalculatorsScreen from '@/features/calculators/screens/CalculatorsScreen';
import ApplicationSetupScreen from '@/features/tracker/screens/ApplicationSetupScreen';
import ChecklistHubScreen from '@/features/checklist/screens/ChecklistHubScreen';
import DocumentChecklistScreen from '@/features/checklist/screens/DocumentChecklistScreen';
import FswCalculatorScreen from '@/features/fsw/screens/FswCalculatorScreen';
import BcSirsCalculatorScreen from '@/features/bcpnp/screens/BcSirsCalculatorScreen';
import NotificationsScreen from '@/features/notifications/screens/NotificationsScreen';
import ProcessingTimesScreen from '@/features/tracker/screens/ProcessingTimesScreen';
import CommunityTimelineScreen from '@/features/community/screens/CommunityTimelineScreen';
import { initAds, showAppOpenAd, takeAppOpenAdTurn } from '@/services/adsService';
import { startAppFlags } from '@/services/appFlags';
import { useAdFreeStore } from '@/store/adFreeStore';
import { isProAdFree, useProStore } from '@/store/proStore';
import { useHomeDotsStore } from '@/features/home/homeDotsStore';
import { trackScreen } from '@/services/analyticsService';
import { useNotificationsStore } from '@/features/notifications/store/notificationsStore';
import { useCommunityBadgeStore } from '@/features/community/communityBadgeStore';
import { useApplicationStore } from '@/store/applicationStore';
import { useTimelineStore } from '@/store/timelineStore';
import { useCalculatorsStore } from '@/store/calculatorsStore';
import { useProcessingTimesStore } from '@/store/processingTimesStore';
import { useEePoolStore } from '@/store/eePoolStore';
import { useShareStore } from '@/features/community/shareStore';
import DashboardScreen from '@/features/dashboard/screens/DashboardScreen';
import type { RootStackParamList } from '@/types';

const Stack = createNativeStackNavigator<RootStackParamList>();
const BOOT_TIMEOUT_MS = 5_000;
// Hard cap on how long the splash waits for an app-open ad to load. Past this
// the splash hides with no ad — a slow or unfilled request must never turn the
// launch into a stall.
// 4s, up from 3s: the median ad that missed the 3s cap took 3.6s to load.
const SPLASH_AD_TIMEOUT_MS = 4_000;
// The same for finding and downloading an over-the-air update.
const SPLASH_UPDATE_TIMEOUT_MS = 4_000;
// On since 2026-12-06 after a TestFlight test (1.0.21 build 79, Wi-Fi and cellular): the app restarts
// into an update found at launch. Each cold start waits up to SPLASH_UPDATE_TIMEOUT_MS for the check.
const APPLY_UPDATE_AT_LAUNCH = true;

export default function RootNavigator() {
  const { profile, load: loadProfile } = useProfileStore();
  const loadDraws = useDrawsStore((s) => s.load);
  const [ready, setReady] = useState(false);
  const [onboardingSeen, setOnboardingSeen] = useState<boolean | null>(null);
  const scheme = useResolvedScheme();
  const syncedLang = useRef<string | null>(null);

  useEffect(() => {
    startAppFlags();
    loadDraws().catch(() => {});
    useApplicationStore.getState().load().catch(() => {});
    // Home reads milestones (last milestone, logged final decision) before the
    // Timeline tab is ever opened, so they must be loaded at boot too.
    // Then Community catches up on a share edited offline. It must come after the
    // timeline: syncing with no milestones loaded would stop sharing.
    useTimelineStore.getState().load().catch(() => {})
      .then(() => useShareStore.getState().load()).catch(() => {})
      // After the timeline: registering sends the AOR month taken from it.
      .then(() => usePushPrefs.getState().load()).catch(() => {});
    useCalculatorsStore.getState().load().catch(() => {});
    useProcessingTimesStore.getState().load().catch(() => {});
    useEePoolStore.getState().load().catch(() => {});

    AsyncStorage.getItem(STORAGE_KEYS.ONBOARDING_SEEN)
      .then((v) => {
        setOnboardingSeen(v === 'true');
        // No onboarding yet = a fresh install: Community's dots start quiet; the Draws, bell, Settings and processing-times dots start lit.
        void useCommunityBadgeStore.getState().load(v !== 'true');
        // Same for the Draws, bell and processing-times dots, which start lit so a new user looks around.
        void useNotificationsStore.getState().load(v !== 'true').catch(() => {});
        void useHomeDotsStore.getState().load(v !== 'true');
      })
      // On storage failure, skip onboarding rather than re-showing it forever
      .catch(() => {
        setOnboardingSeen(true);
        void useCommunityBadgeStore.getState().load(false);
        void useNotificationsStore.getState().load(false).catch(() => {});
        void useHomeDotsStore.getState().load(false);
      });

    const timeout = setTimeout(() => {
      // Safety net: if AsyncStorage hung and profile is still null, seed defaults
      // so the app can render rather than freezing on the splash indefinitely.
      if (useProfileStore.getState().profile === null) {
        useProfileStore.setState({ profile: DEFAULT_PROFILE });
      }
      setOnboardingSeen((v) => (v === null ? true : v));
      setReady(true);
    }, BOOT_TIMEOUT_MS);

    // Pro state (cached) before first paint, so the look doesn't flip after the splash.
    Promise.all([loadProfile(), useProStore.getState().load()])
      .catch(() => {})
      // Load the chosen font before first paint so text doesn't jump fonts.
      .then(() => loadAppFont(useProfileStore.getState().profile?.font ?? 'system'))
      .finally(() => {
        clearTimeout(timeout);
        setReady(true);
      });

    return () => clearTimeout(timeout);
  }, [loadProfile, loadDraws]);

  // When RevenueCat answers (id, or Pro bought/ended), tell the push worker so Pro alerts follow.
  useEffect(() => useProStore.subscribe((st, prev) => {
    if (st.userId !== prev.userId || st.active !== prev.active) void usePushPrefs.getState().resync();
  }), []);

  // Sync i18n language whenever the profile language changes.
  useEffect(() => {
    const lang = profile?.language ?? 'en';
    if (lang !== syncedLang.current) {
      syncedLang.current = lang;
      i18n.changeLanguage(lang).catch(() => {});
    }
  }, [profile?.language]);

  // Hide splash as soon as ready — don't gate on profile, as loadProfile()
  // always sets a non-null value and the null guard below handles the brief gap.
  // When monetization is on, every 2nd launch holds the splash for one app-open
  // ad first (the only format Google permits on a launch screen), capped at
  // SPLASH_AD_TIMEOUT_MS. The other launches boot straight through.
  // The ATT prompt still comes after the splash: it is ignored unless the app is
  // 'active', which it is not while the splash covers the window.
  useEffect(() => {
    if (!ready) return;
    void (async () => {
      // First, so a reload doesn't use up an app-open ad turn.
      if (APPLY_UPDATE_AT_LAUNCH && (await applyUpdateAtLaunch(SPLASH_UPDATE_TIMEOUT_MS, () => !openedFromPush()))) return;
      // Pro (or an earned ad-free period) skips the launch ad without using up a turn.
      const [rewarded] = await Promise.all([useAdFreeStore.getState().load(), useProStore.getState().load()]);
      const adFree = rewarded || isProAdFree(useProStore.getState());
      if (MONETIZATION_ENABLED && !adFree && (await takeAppOpenAdTurn())) {
        await showAppOpenAd(SPLASH_AD_TIMEOUT_MS);
      }
      await ExpoSplash.hideAsync().catch(() => {});
      if (MONETIZATION_ENABLED) setTimeout(() => void initAds(), 0);
    })();
  }, [ready]);

  if (!ready || profile === null || onboardingSeen === null) {
    return null;
  }

  return (
    <NavigationContainer
      ref={navigationRef}
      onReady={() => {
        trackScreen(navigationRef.getCurrentRoute()?.name);
        flushPendingPush();
      }}
      onStateChange={() => trackScreen(navigationRef.getCurrentRoute()?.name)}
    >
      {/* Android defaults to light status-bar icons whatever the theme, so the
          clock and battery were invisible on the light palette. `style="auto"`
          would follow the SYSTEM scheme and get it wrong whenever the in-app
          theme setting overrides it — hence the resolved scheme. */}
      <StatusBar style={scheme === 'dark' ? 'light' : 'dark'} />
      <Stack.Navigator
        initialRouteName={onboardingSeen ? 'Main' : 'Onboarding'}
        screenOptions={{ headerShown: false, animation: 'fade' }}
      >
        <Stack.Screen name="Onboarding" component={OnboardingScreen} />
        <Stack.Screen name="Main" component={MainNavigator} />
        <Stack.Screen name="Faq" component={FaqScreen} options={{ animation: 'slide_from_right' }} />
        <Stack.Screen name="ReportIssue" component={ReportIssueScreen} options={{ animation: 'slide_from_right' }} />
        <Stack.Screen name="MyProfile" component={MyProfileScreen} options={{ animation: 'slide_from_right' }} />
        <Stack.Screen name="Pro" component={ProScreen} options={{ animation: 'slide_from_bottom' }} />
        <Stack.Screen name="SinpCalculator" component={SinpCalculatorScreen} options={{ animation: 'slide_from_right' }} />
        <Stack.Screen name="CrsCalculator" component={DashboardScreen} options={{ animation: 'slide_from_right' }} />
        <Stack.Screen name="Calculators" component={CalculatorsScreen} options={{ animation: 'slide_from_right' }} />
        <Stack.Screen name="ApplicationSetup" component={ApplicationSetupScreen} options={{ animation: 'slide_from_right' }} />
        <Stack.Screen name="DocumentChecklist" component={ChecklistHubScreen} options={{ animation: 'slide_from_right' }} />
        <Stack.Screen name="DocumentChecklistDetail" component={DocumentChecklistScreen} options={{ animation: 'slide_from_right' }} />
        <Stack.Screen name="FswCalculator" component={FswCalculatorScreen} options={{ animation: 'slide_from_right' }} />
        <Stack.Screen name="BcSirsCalculator" component={BcSirsCalculatorScreen} options={{ animation: 'slide_from_right' }} />
        <Stack.Screen name="Notifications" component={NotificationsScreen} options={{ animation: 'slide_from_right' }} />
        <Stack.Screen name="ProcessingTimes" component={ProcessingTimesScreen} options={{ animation: 'slide_from_right' }} />
        <Stack.Screen name="CommunityTimeline" component={CommunityTimelineScreen} options={{ animation: 'slide_from_right' }} />
      </Stack.Navigator>
    </NavigationContainer>
  );
}
