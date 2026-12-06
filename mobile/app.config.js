const fs = require('node:fs');
const path = require('node:path');

// Android push (FCM V1) requires google-services.json baked into the build.
// On EAS, provide it as a file-type env var named GOOGLE_SERVICES_JSON;
// locally, drop the real file at mobile/google-services.json (gitignored).
const googleServicesFile =
  process.env.GOOGLE_SERVICES_JSON ||
  (fs.existsSync(path.join(__dirname, 'google-services.json'))
    ? './google-services.json'
    : undefined);

if (!googleServicesFile && process.env.APP_ENV === 'production') {
  console.warn(
    '[CRS Pulse] google-services.json not found — Android push notifications will not work. ' +
      'Set the GOOGLE_SERVICES_JSON file env var in EAS or add mobile/google-services.json.',
  );
}

// Android AdMob IDs are correct but NOT yet serving. The app ID and all three
// ad units live under publisher pub-4874088724567128 (the one app-ads.txt on
// crspulse.com authorizes) and are set in eas.json's production env, so the
// plumbing is right. The AdMob app itself is still "Requires review" with
// "Limited ad serving — add store to lift limit": no Play listing is linked,
// because the app is only in closed testing. Expect ~no Android fill until the
// public Play launch lets us link the store (iOS, by contrast, is linked to App
// Store 6784619403 and serving). The earlier IDs belonged to publisher
// pub-4933939673966567, which we do not own, so AdMob never filled — hence the
// guard below. It only fires for a production build run OUTSIDE the production
// profile (bare `eas build --profile <other>`, a local `expo run`, or a wiped env),
// where the manifest falls back to Google's test app ID (needed or the SDK
// crashes at init) and every ad unit id resolves empty, so AdBanner renders
// nothing. Warn loudly rather than ship a build that silently earns $0.
if (
  process.env.APP_ENV === 'production' &&
  !process.env.GOOGLE_ADMOB_ANDROID_APP_ID &&
  process.env.EXPO_PUBLIC_MONETIZATION_ENABLED === 'true'
) {
  console.warn(
    '[CRS Pulse] GOOGLE_ADMOB_ANDROID_APP_ID is unset — this Android build will show NO ads. ' +
      'The IDs already exist under publisher pub-4874088724567128; build with ' +
      '--profile production, or set GOOGLE_ADMOB_ANDROID_APP_ID / ' +
      'EXPO_PUBLIC_ADMOB_BANNER_ANDROID / EXPO_PUBLIC_ADMOB_NATIVE_ANDROID / ' +
      'EXPO_PUBLIC_ADMOB_APP_OPEN_ANDROID in your build env.',
  );
}

// Linked via `eas init` as @balwinder98/crs-pulse. Set EAS_PROJECT_ID to override.
const projectId = process.env.EAS_PROJECT_ID || '255e43da-70b7-44a9-a50f-88522339a9cd';
const privacyPolicyUrl =
  process.env.EXPO_PUBLIC_PRIVACY_POLICY_URL ||
  'https://www.crspulse.com/privacy';

// ATT purpose string, always present on iOS. It used to be added only when
// EXPO_PUBLIC_MONETIZATION_ENABLED was 'true' at config time, but the JS bundle
// reads that variable separately. When the two disagreed, the bundle called
// expo-tracking-transparency while Info.plist had no purpose string, and that
// module aborts the app (EXFatal) about 0.4s after launch: iOS 1.0.10 build 56,
// and once before in July (7094c75). An unused purpose string is harmless, and
// the App Store privacy label already declares the ads' tracking.
const TRACKING_USAGE_DESCRIPTION =
  'This identifier will be used to deliver and measure more relevant ads in the free version of CRS Pulse.';

// Inline config plugin: adds -Xskip-metadata-version-check to all subproject
// Kotlin compile tasks. Required because play-services-ads 25.0.0 (pulled in
// by react-native-google-mobile-ads 16.x) ships Kotlin metadata compiled with
// Kotlin 2.2, but the project targets Kotlin 1.9.x. Remove once RNGMA bumps
// their minimum Kotlin or we upgrade the project to Kotlin 2.x.
function withKotlinMetadataVersionSkip(config) {
  const { withProjectBuildGradle } = require('@expo/config-plugins');
  return withProjectBuildGradle(config, (mod) => {
    const MARKER = '-Xskip-metadata-version-check';
    if (!mod.modResults.contents.includes(MARKER)) {
      mod.modResults.contents += `
// play-services-ads ≥25 ships Kotlin 2.2 metadata; project uses Kotlin 1.9.x.
subprojects {
    tasks.withType(org.jetbrains.kotlin.gradle.tasks.KotlinCompile).configureEach {
        kotlinOptions { freeCompilerArgs += ["-Xskip-metadata-version-check"] }
    }
}
`;
    }
    return mod;
  });
}

// Inline config plugin: pins the node executable to Node 20 for codegen tasks.
// Node 26 (default brew install) breaks RN codegen for RNGMA specs.
// Only applied when /usr/local/Cellar/node@20 exists (local dev); EAS images
// ship Node 18/20 already.
function withNode20ForCodegen(config) {
  const { withAppBuildGradle } = require('@expo/config-plugins');
  const node20 = '/usr/local/Cellar/node@20/20.20.2/bin/node';
  const { existsSync } = require('node:fs');
  if (!existsSync(node20)) return config;
  return withAppBuildGradle(config, (mod) => {
    const MARKER = 'nodeExecutableAndArgs';
    if (!mod.modResults.contents.includes(MARKER)) {
      mod.modResults.contents = mod.modResults.contents.replace(
        /^(react \{)/m,
        `$1\n    nodeExecutableAndArgs = ["${node20}"]`,
      );
    }
    return mod;
  });
}

// Inline config plugin: injects the real AdMob App ID into AndroidManifest with
// tools:replace so it wins over RNGMA's empty placeholder value.
function withAdMobManifest(config) {
  const { withAndroidManifest } = require('@expo/config-plugins');
  const appId =
    process.env.GOOGLE_ADMOB_ANDROID_APP_ID || 'ca-app-pub-3940256099942544~3347511713';
  return withAndroidManifest(config, (mod) => {
    const app = mod.modResults.manifest.application?.[0];
    if (!app) return mod;
    const metaData = (app['meta-data'] ??= []);
    const existing = metaData.find(
      (m) => m.$['android:name'] === 'com.google.android.gms.ads.APPLICATION_ID',
    );
    const entry = {
      $: {
        'android:name': 'com.google.android.gms.ads.APPLICATION_ID',
        'android:value': appId,
        'tools:replace': 'android:value',
      },
    };
    if (existing) Object.assign(existing.$, entry.$);
    else metaData.push(entry);
    // Ensure tools namespace is declared on the root manifest element.
    mod.modResults.manifest.$['xmlns:tools'] = 'http://schemas.android.com/tools';
    return mod;
  });
}

// Canonical Google AdMob SKAdNetwork identifiers for iOS ad attribution under
// App Tracking Transparency. Sourced from Google's official list
// (developers.google.com/admob/ios/3p-skadnetworks) and passed to the
// react-native-google-mobile-ads plugin, which injects them into Info.plist as
// SKAdNetworkItems. Re-check against Google's list periodically — buyers change.
const SKADNETWORK_ITEMS = [
  'cstr6suwn9.skadnetwork', '4fzdc2evr5.skadnetwork', '2fnua5tdw4.skadnetwork',
  'ydx93a7ass.skadnetwork', 'p78axxw29g.skadnetwork', 'v72qych5uu.skadnetwork',
  'ludvb6z3bs.skadnetwork', 'cp8zw746q7.skadnetwork', '3sh42y64q3.skadnetwork',
  'c6k4g5qg8m.skadnetwork', 's39g8k73mm.skadnetwork', 'wg4vff78zm.skadnetwork',
  '3qy4746246.skadnetwork', 'f38h382jlk.skadnetwork', 'hs6bdukanm.skadnetwork',
  'mlmmfzh3r3.skadnetwork', 'v4nxqhlyqp.skadnetwork', 'wzmmz9fp6w.skadnetwork',
  'su67r6k2v3.skadnetwork', 'yclnxrl5pm.skadnetwork', 't38b2kh725.skadnetwork',
  '7ug5zh24hu.skadnetwork', 'gta9lk7p23.skadnetwork', 'vutu7akeur.skadnetwork',
  'y5ghdn5j9k.skadnetwork', 'v9wttpbfk9.skadnetwork', 'n38lu8286q.skadnetwork',
  '47vhws6wlr.skadnetwork', 'kbd757ywx3.skadnetwork', '9t245vhmpl.skadnetwork',
  'a2p9lx4jpn.skadnetwork', '22mmun2rn5.skadnetwork', '44jx6755aq.skadnetwork',
  'k674qkevps.skadnetwork', '4468km3ulz.skadnetwork', '2u9pt9hc89.skadnetwork',
  '8s468mfl3y.skadnetwork', 'klf5c3l5u5.skadnetwork', 'ppxm28t8ap.skadnetwork',
  'kbmxgpxpgc.skadnetwork', 'uw77j35x4d.skadnetwork', '578prtvx9j.skadnetwork',
  '4dzt52r2t5.skadnetwork', 'tl55sbb4fm.skadnetwork', 'c3frkrj4fj.skadnetwork',
  'e5fvkxwrpn.skadnetwork', '8c4e2ghe7u.skadnetwork', '3rd42ekr43.skadnetwork',
  '97r2b46745.skadnetwork', '3qcr597p9d.skadnetwork',
];

/** @type {import('expo/config').ExpoConfig} */
module.exports = () => ({
  // Launcher/home-screen label. Store listing names are set in Play Console /
  // App Store Connect, not here.
  name: 'CRS Pulse',
  slug: 'crs-pulse',
  owner: 'balwinder98',
  version: '1.0.20',
  newArchEnabled: true,
  orientation: 'portrait',
  icon: './assets/icon.png',
  userInterfaceStyle: 'automatic',
  splash: {
    image: './assets/splash.png',
    resizeMode: 'cover',
    backgroundColor: '#0A1628',
  },
  assetBundlePatterns: ['**/*'],
  ios: {
    supportsTablet: false,
    bundleIdentifier: 'com.crspulse.app',
    buildNumber: '1',
    config: {
      usesNonExemptEncryption: false,
    },
    infoPlist: {
      UIBackgroundModes: ['remote-notification'],
      CFBundleDisplayName: 'IRCC Tracker',
      ITSAppUsesNonExemptEncryption: false,
      NSUserTrackingUsageDescription: TRACKING_USAGE_DESCRIPTION,
    },
  },
  android: {
    splash: {
      backgroundColor: '#0A1628',
      resizeMode: 'native',
    },
    adaptiveIcon: {
      foregroundImage: './assets/adaptive-icon.png',
      backgroundColor: '#DF2C19',
    },
    package: 'com.crspulse.app',
    // No versionCode here on purpose: eas.json sets appVersionSource "remote",
    // so EAS owns the counter and a value here is ignored for the build while
    // still leaking a stale number into expo-constants. Read the real one with
    // `eas build:version:get --platform android`.
    permissions: [
      'VIBRATE',
      'POST_NOTIFICATIONS',
      'com.google.android.gms.permission.AD_ID',
    ],
    softwareKeyboardLayoutMode: 'resize',
    ...(googleServicesFile ? { googleServicesFile } : {}),
  },
  web: {
    favicon: './assets/favicon.png',
  },
  plugins: [
    withKotlinMetadataVersionSkip,
    withNode20ForCodegen,
    withAdMobManifest,
    // Google AdMob banner ads (shown to free users only; Premium removes them).
    // The real app IDs come from GOOGLE_ADMOB_ANDROID_APP_ID / _IOS_APP_ID, set
    // in eas.json's production env; the literals below are Google's PUBLIC TEST
    // app IDs and are only a fallback for builds run without those vars.
    // Changing the app ID requires a native rebuild.
    [
      'react-native-google-mobile-ads',
      {
        androidAppId:
          process.env.GOOGLE_ADMOB_ANDROID_APP_ID || 'ca-app-pub-3940256099942544~3347511713',
        iosAppId:
          process.env.GOOGLE_ADMOB_IOS_APP_ID || 'ca-app-pub-3940256099942544~1458002511',
        // Same string as infoPlist above, so the plugin can't drop it either.
        userTrackingUsageDescription: TRACKING_USAGE_DESCRIPTION,
        // Injected into Info.plist as SKAdNetworkItems for iOS ad attribution
        // under ATT. The plugin only adds these when the option is provided.
        skAdNetworkItems: SKADNETWORK_ITEMS,
      },
    ],
    [
      'expo-build-properties',
      {
        android: {
          // Google Play requires new uploads to target Android 16 (API 36) as of
          // 2026-08-31. A targetSdk 35 build is rejected at submit time with the
          // (mislabelled) 'Target SDK of artifact is too low' error, which echoes
          // the versionCode rather than the SDK level. Existing installs only need
          // 35, but any UPDATE needs 36.
          compileSdkVersion: 36,
          targetSdkVersion: 36,
          buildToolsVersion: '36.0.0',
        },
      },
    ],
    [
      'expo-notifications',
      {
        icon: './assets/notification-icon.png',
        color: '#1A6DFF',
        sounds: [],
        iosDisplayInForeground: true,
      },
    ],
    [
      'expo-splash-screen',
      {
        backgroundColor: '#0A1628',
        ios: {
          image: './assets/splash.png',
          resizeMode: 'cover',
          enableFullScreenImage_legacy: true,
        },
        android: {
          // Rendered from assets/logo.svg (source of truth for the brand mark)
          image: './assets/splash-icon-android.png',
          imageWidth: 200,
          backgroundColor: '#0A1628',
        },
      },
    ],
  ],
  scheme: 'crspulse',
  // EAS Update (OTA). An update only reaches binaries whose app version matches
  // the one it was published from, so JavaScript never lands on native code it
  // wasn't built against. Builds before 1.0.14 don't contain expo-updates and
  // can't receive updates at all. The channel comes from eas.json.
  runtimeVersion: { policy: 'appVersion' },
  updates: {
    url: `https://u.expo.dev/${projectId}`,
    // Native startup never waits for the network: it launches the bundle already
    // on the device. src/services/otaService.ts then waits briefly under the
    // splash and reloads into a new update during that same launch.
    fallbackToCacheTimeout: 0,
  },
  extra: {
    eas: {
      ...(projectId ? { projectId } : {}),
    },
    privacyPolicyUrl,
    githubRepoUrl: 'https://github.com/BalwinderCa/crs-pulse',
  },
});
