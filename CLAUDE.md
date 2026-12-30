# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

## Project Overview

CRS Pulse is a React Native (Expo) mobile app for Canadian Express Entry immigration applicants. It bundles several eligibility calculators (CRS, FSW 67-point grid, BC PNP SIRS, SINP EOI), fetches live IRCC draw results, provides analytics (free draw insights plus the personalised "Your Plan" tab, monetised entirely with Google AdMob ads), tracks the user's application with a milestone timeline / processing-time estimates / per-program document checklists, and delivers push notifications via a Cloudflare Worker. All user profile data stays on-device. Only anonymous Expo push tokens go to the worker, and anonymous usage events (screens, taps, lifecycle) go to PostHog. Up to 1.0.19 there are no in-app purchases; 1.0.20 (not yet released) adds the optional iOS Pro subscription (see Monetisation), with payments handled by Apple and RevenueCat.

The repository has two independent workspaces:
- `mobile/` — Expo React Native app
- `workers/push/` — Cloudflare Worker for polling IRCC and sending push notifications

## Commands

### Mobile (`cd mobile`)

```bash
npm run start          # Start Expo dev server
npm run ios            # Run on iOS simulator
npm run android        # Run on Android emulator
npm run test           # Run Jest tests
npm run test:coverage  # Enforced thresholds: critical calculators ≥95%, CRS grid ≥75%, global floor
npm run test -- --testPathPattern=<file>  # Run a single test file
npm run lint           # ESLint
npm run type-check     # TypeScript check (no emit)
```

### Cloudflare Worker (`cd workers/push`)

```bash
npm run dev            # Local worker dev server (wrangler dev)
npm run test           # node --test (tests are colocated as src/*.test.ts)
npm run deploy         # Deploy to Cloudflare
npm run type-check     # TypeScript check (no emit)
```

**Deploy from `main`, from the right account.** The worker lives on the Cloudflare account
"Balwinderxcode@gmail.com's Account" (workers.dev subdomain `balwinderxcode`). Before deploying,
confirm with `npx wrangler whoami` and `npx wrangler kv namespace list` that the logged-in account
owns KV `588cfb0021b2409e9f5dc1083b0497e8`. Wrangler deploys whatever is checked out, so run
`npm test` first. On 2026-09-22 a deploy from the wrong checkout quietly shipped an older version.
That same account is also the **registrar** for `crspulse.com` (Cloudflare Registrar), not just its
DNS host, so losing access to it means losing control of the domain as well as the worker.

**Shipped apps hardcode `crs-pulse-push.balwinderxcode.workers.dev`** (`mobile/eas.json`), and
that hostname belongs to this account. Moving the worker to another account would stop released
builds from reaching `/register` and `/revoke`. Pushes would still arrive, since delivery is
worker → Expo, but a token that changes could no longer re-register. Put the worker behind a custom
domain and ship an app update before any move. Never rotate `PUSH_API_SECRET` without an app
release for the same reason: shipped builds send it as the bearer on `/register`.

### EAS Builds (from `mobile/`)

```bash
eas build --profile development --platform ios
eas build --profile preview --platform android
eas build --profile production --platform all
eas submit                                      # Submit to app stores
```

**1.0.16 (2026-11-13).** iOS **build 69** (EAS, GitHub run 43539420765, from `e05a24c`) was attached
to the 1.0.16 draft and **submitted for review the same evening with manual release** ("Waiting for
Review"). **Apple approved it by 2026-11-14** (Pending Developer Release). Nobody had opened build 69 from TestFlight before submitting, so **open it on a device
before clicking "Release This Version"**. What's New (en): "New: watch one short video in Settings to
turn off all other ads for 3 days. Ads in the draws list now also sit neatly inside their card. Plus
small fixes and improvements." fr-CA got its own What's New and, being new App Store text, the
7-link SOURCES OFFICIELLES block at the end of its description. Apple's newer age-rating
questionnaire had to be finished first (Social Media: No; under-13 social media: No, since Yes
requires social media + UGC + age assurance). The global rating stays 4+, but **Brazil now shows 12**
(it was "All"). Android **versionCode 33** (EAS `3d3638ab`, built from `7596b69`) was submitted to
Alpha on 2026-11-14 (EAS submission `ee43b23a`), and the same day a Production release (full rollout,
release notes in en-GB, fr-CA, fr-FR matching the iOS What's New) was added and sent for review with it,
restarting the Alpha review so both are one review. Managed publishing is off, so it goes live on
approval. Only warning: no deobfuscation file (as with 1.0.15). Nobody has opened it on an Android device.
**Both are live:** Play published 1.0.16 on 2026-11-14, and iOS 1.0.16 was released (App Store lookup:
2026-11-15 00:38 UTC). The text-free 512 px Play icon (`mobile/store/play-icon-512.png`, uploaded as
`icon-leaf-only-512.png`, AI declaration "Don't label assets") went for review on 2026-11-15 as 3
changes (en-GB, fr-CA, fr-FR listings).

**1.0.17 (bumped 2026-11-16 in `4fde343`).** Leaf-only icon, the App Store name "IRCC Tracker: Score &
Draws", and no Community: release builds hide the Timeline tabs and Share card (`communityVisible()`),
and Community was then planned for 1.0.18 (now 1.0.19). iOS tag `ios-build-1.0.17` (run 43800658249, from `71de9c2`).
iOS **build 70** was opened on a device, then **submitted for review on 2026-11-16 with automatic
release** (Waiting for Review), carrying the new names (en + fr-CA), keywords without `ircc`, What's
New, and review notes that say the rewarded ad is gone. Android **versionCode 34** (EAS `d53138d1`,
from `7cf0621`, which also swaps Android's adaptive icon to the veined leaf) reached Alpha the same
night, and a **Production release (full rollout, notes in en-GB, fr-CA, fr-FR) was sent for review with
it on 2026-11-16**, restarting the review that had been open since 2026-11-15. Only warning: no
deobfuscation file. **Play published it (submission 30, Production + Alpha, full rollout) on 2026-11-15
23:06 Pacific (2026-11-16 07:06 UTC). Apple approved iOS build 70 on 2026-11-16 (18:37 UTC) and it was
live by 19:04 UTC, so 1.0.17 is live on both stores.** Play's Policy status still lists the targetSdk 36
and Billing 8.0.0 issues (enforced 2026-08-30); they didn't stop this update. **Trader status**
(EU Digital Services Act) must be declared in Play Console (Account details → Declare status) by
February 2027, or the developer profile and apps are removed from Play; it hadn't been declared.
**Play title change sent for review on 2026-11-16** (3 changes): en-GB "CRS Tracker: Score & Draws", fr-CA and
fr-FR "Suivi CRS : score et tirages". The developer chose it knowing Play rejected "CRS" titles twice in
October; it drops the "Pulse" brand. If rejected, appeal from Policy status, or go back to "CRS Pulse: Score
& Draws". The Android in-app name stays "CRS Pulse" until Play accepts the title. From this bump, OTAs from main reach only 1.0.17 installs.

**1.0.18 (bumped 2026-11-16 in `c986dda`): iOS only, no Community (Community moves to 1.0.19).** It
changes the iOS home-screen name to "IRCC Tracker" (`CFBundleDisplayName`; Android's launcher label stays
"CRS Pulse") and exists to carry new App Store text and screenshots, which Apple locks on a live version:
through 1.0.17 the description still said "CRS Pulse" with no source links, and the screenshots showed the
old "CRS Pulse" header and September draws. The new English and French descriptions are in
`mobile/store/app-store-metadata.md` and `docs/STORE_LISTING_FR.md` (product name "IRCC Tracker" / "Suivi
IRCC", "CRS Pulse" only as publisher, disclaimer first, 7 source links). The 8 screenshots were re-shot
with goldie from a local Release simulator build (`mobile/goldie/out/screenshots/iphone-6.9/en-US/` and
`app-store-6.5/`, both git-ignored). iOS tag `ios-build-1.0.18` (run 44025919186) produced **build 71**. On 2026-11-17 the 1.0.18 version was
created in App Store Connect and filled in: en + fr-CA description and What's New, review
notes, the 8 screenshots and a re-recorded 25 s app preview in the "iPhone with Dynamic Island (large display)"
slot (every other size and fr-CA inherit it), build 71 attached, **manual release**. Build 71 was opened
from TestFlight on a device, then **submitted for review on 2026-11-17** (Waiting for Review). After Apple
approves, click "Release This Version". Promotional Text is empty in both languages. **No Android 1.0.18
build exists yet**, and nothing may be sent to Play while the title review is pending; until Android has a
1.0.18 build, OTAs from main reach no Android install (publish Android fixes from a 1.0.17 checkout).

**1.0.19 (Community, no Pro).** The Pro subscription (RevenueCat) was postponed on 2026-11-25: its
three commits were reverted on main and the work lives on branch `feature/pro`. **iOS builds 73–75 are
1.0.19 builds that contain Pro; never attach them.** The worker was redeployed without the RevenueCat
check (version `ae3edc19`; the unused `REVENUECAT_SECRET` secret is still set). 1.0.19 also adds red dots
for new Community activity (Timeline tab + Community sub-tab) and a one-time Settings dot (`6302b51`).
iOS **build 77** (EAS `7b7685cb`, tag `ios-build-1.0.19-b2`, from `6302b51`) was opened on a device, then
**submitted for review on 2026-11-25** with manual release, no phased release. The
same day: What's New (en + fr-CA) and review notes for Community; age rating answered UGC Yes, Social
Media No (stays 4+), Shared Location No, Dating No; the App Privacy label gained Other User Content and
User ID (App Functionality, not linked, no tracking), published immediately. **iOS 1.0.19 is live**
(App Store lookup: released 2026-11-26 04:16 UTC), so Community is live on iOS; OTAs from main now reach
1.0.19 iOS installs. PostHog's 1.0.19 users before that date (5 iOS, from 2026-11-19) are test devices.
Android **versionCode 35** (EAS `32e392de`, from `c17cd2e`) went to Alpha without the dots. **versionCode
36** (EAS `faf54679`, from `a357632`: the same app code as iOS build 77) replaced it in Alpha on
2026-11-25 03:48 (Play time), full rollout to testers; as of 2026-11-26 no device had reported it in
PostHog. **Android Production is still 1.0.17 (versionCode 34)**, so Android has no Community yet. Play
Console names the app "CRS Tracker: Score & Draws" and shows its last publish on 2026-11-25, so the title
change appears to have been accepted. A started but unsubmitted Content Rating questionnaire is waiting
in Publishing overview (sent 2026-11-28, below).

**2026-11-28: first 1.0.19 update, and Android 1.0.19 sent to Production.** Commit `938d959` (pushed):
a **COPR** milestone (🎉; order is now … ADR, Final Decision, Portal 1, Portal 2, COPR), the new Community
card, no "Other" preselection in the feed, a Draws tab dot, and tapped pushes opening their screen. The
worker was deployed first (version `0eab77ee`, previous `ae3edc19`), then the update was published (group
`224cb7b4`, iOS and Android, runtime 1.0.19). It arrived on build 36 from Play on a Galaxy S23 (new cards
and COPR seen, live Community data); not checked on a physical iPhone by Claude, and no real push tap has
been tested on either platform. Android **versionCode 36 → Production** (full rollout, all targeted
countries, notes in en-GB, fr-CA, fr-FR) was **sent for review on 2026-11-28 together with the content
rating**; only warning: no deobfuscation file. Play's quick checks were still running at that point, and
managed publishing is off, so it goes live on approval. The public Data safety page already listed "Other
user-generated content"; "Name" is not declared (display names are random). The rating summary shows
all-ages ratings with no descriptors; it doesn't show the individual answers.

**2026-11-30: second 1.0.19 update** (group `8424bdac`, iOS and Android, from `c33ac5b`): clearer CRS
calculator (floating "Open Language" card removed, CLB 4+ instruction highlighted, disclaimer at the
bottom), more padding in the Share my timeline header, and a 4 s (was 3 s) app open wait. Seen only in an
iOS simulator dev build (not the score state, dark mode, French or Android) and published without a device
test. To judge the wait, compare `ad_late` and `ad_shown` `placement: launch` per open on 1.0.19.

**Apply-update-on-first-launch + Settings "Check for updates" (built and tested 2026-12-05, both live).** Every cold start waits up to 4 s for an update check (`update_wait`: `updated` is sent by the run after the reload, `held` = downloaded but not reloaded into, `none`, `timeout`, `error`); `APPLY_UPDATE_AT_LAUNCH` in `RootNavigator.tsx` switches it. Tested in a local Release simulator build (channel `ota-test`; `npm run ota -- --channel ota-test "msg"` publishes there, default stays `production`): first-launch restart (~1 s when the download fits), manual check and Restart to apply, a tapped notification (opens Draws, no restart, `held`), a hanging server (home after the 4 s cap) and an unreachable one (no wait). About 3 of 8 fresh downloads on the Mac's Wi-Fi missed the 4 s cap and applied on the next start. **On a real iPhone (TestFlight 1.0.21 build 79, built from throwaway branch `test/ota-launch-build` with the flag on and channel `ota-test`; never attach it to a store version): the update applied on the launch that found it on Wi-Fi (`updated` 1.7 s, 0.9 s) and on mobile data (~1 s), later cold starts waited 0.1-0.6 s.** Not tried: slow or weak cellular, French, Android. Simulator events (2026-12-05 ~02:40-03:06 UTC) and build 79 events are test traffic. Build 79 also used the 1.0.21 train in TestFlight (Apple closes a version once it is live, so a test build of the live version is impossible).

**Second 1.0.20 update (2026-12-05):** group `aafaae32` (from `9dfd96d`, runtime 1.0.20): Settings "Check for updates" card (Check / Restart to apply, store link), `update_check` event, FAQ and privacy-policy line. The launch-time restart is off. Third update `b062b348` (2026-12-05, reworded the up-to-date line as a test): on the developer's iPhone the card appeared, Check found it, Restart to apply worked and the new wording showed. Fourth update `95266af3` (2026-12-06, from `main`): the launch-time restart turned on. Not tried: slow cellular, French, Android.

**2026-12-14 update (1.0.20, iPhone only; no Android 1.0.20 build exists):** group `3b21773c` (from
`5f7896d`; previous `95266af3`): shared timeline rows, exact dates with "Hide exact dates" (unticked for new
shares), free week from the day after install, community interstitial every 3rd timeline. Worker
`421a794b` (previous `c18bdf8a`) and the privacy policy went first. Checked in a simulator dev build with
sample data; the developer then tested it on a real iPhone (all good). French unreviewed. Watch `community_share_result` `refused`
and `ad_shown` `interstitial`. A new install's first session runs build 78's JavaScript.

**Android 1.0.20 (2026-12-19).** versionCode **37** (EAS build `0004dc1c`, from `139c1b8`) went to Alpha on
2026-12-18 (EAS submission `dac37eb9`, `alpha` profile) and was opened on a physical Android device from Alpha
(shows 1.0.20, all working). On 2026-12-19 it was promoted to **Production (full rollout, all targeted
countries, notes in en-GB, fr-CA, fr-FR, no Pro mention)** and **sent for review** as the only change (Play's quick
checks were still running); only warning: no deobfuscation file. Managed publishing is off, so it goes live on
approval. Android has no Pro (no RevenueCat key). Once live, OTAs from main reach Android 1.0.20 installs too;
1.0.19 installs still need `release/1.0.19`. Not done: Trader status (due February 2027).

**2026-12-20 updates (1.0.20, iOS and Android, from `main`):** group `56c5b007` (from `6ad8f28`): a `pro_active`
yes/no property on every event (`setProFlag` in `analyticsService.ts`, set from `proStore`), so the Users page can
mark paid installs; group `df4876da` (from `73b17fe`): `services/appFlags.ts` attaches `theme`, `accent`, `font`,
`language`, `push_on`, `has_application`, `has_milestone` and `shared_timeline` the same way (enums and yes/no only;
never content). Both are in the privacy policy's PostHog sections. Published without a device test; the first sign
they arrived is `pro_active` / `theme` on events (the Users page showed Paid 2 within a day). Any new per-install
analytics property must be an enum or yes/no and be added to the policy first.
**CI was red from 2026-12-01 to 2026-12-20** because the French website text lacked four strings and
`proFlows.test.tsx` timed out on CI's slow first render (now 20 s); fixed in `4c22d45`. Run `npm test` in `web/`
and `mobile/` before pushing, and check `gh run list --workflow CI`.

**Android Pro (set up 2026-12-19/20, branch `feature/android-pro`, NOT merged to main).** Play subscriptions
`crspulse_pro_monthly` (base plan `monthly`, CA$3.99, US$2.99) and `crspulse_pro_yearly` (`yearly`, CA$24.99,
US$19.99), both active, no Play free trial (the app gives the week), prices matched to App Store Connect. RevenueCat
(project IRCC Tracker `e2f6360a`): Play Store app `app208dee2b0d` (package `com.crspulse.app`, public key `goog_…` in
`eas.json` `preview` and `production` as `EXPO_PUBLIC_RC_ANDROID_KEY`), both products imported as
`<product>:<base plan>`, attached to entitlement `pro` and to the `default` offering's `$rc_monthly` / `$rc_annual`
packages. The old one-time `crs_pulse.analytics_unlock` was not imported. Credentials: service account
`revenuecat-play@crspulseapp.iam.gserviceaccount.com` (no IAM roles; Play permissions: view app information, view
financial data, manage orders and subscriptions), JSON key uploaded to RevenueCat. All three credential checks pass
(the purchase-validation one took until the next day: Google's permission delay). The Android Publisher and Reporting
APIs were never enabled. The branch also holds the Android wording for the FAQ, in-app privacy text, privacy policy
and Terms (French unreviewed). **Don't merge it to main before the Android Pro build goes to Production**: the
website would claim Android Pro, and OTAs from main would put that wording on live 1.0.20 installs that have no Pro.
Android **versionCode 38** (EAS build `7794f77b`, from `1b92a9d`, version 1.0.20; EAS submission `f4f1bc5d`) was
sent to Alpha on 2026-12-20 and was "in review" with Play that evening; not yet opened on a device. A licence tester
list "Pro testers" (the developer's account; response RESPOND_NORMALLY, account-wide) exists for a no-charge test
purchase. **Still to do:** buy monthly and yearly from Alpha, confirm `pro` shows active in RevenueCat, then promote
38 to Production, merge the branch and update the Play Data safety form for purchases. Not done: Play subscription
benefits and French display names.

**Store status (as of 2026-10-23): both stores are live.**
- **iOS 1.0.15 (build 68) is live.** Apple approved it on 2026-10-23 (email 23:42 UTC), it was
  released by hand, and the public App Store lookup shows 1.0.15 from 2026-10-24 04:26 UTC. App
  Store Connect shows it as "Ready for Distribution". CRS Pulse is on its own App Store Connect
  team: if the app list shows only Dastiyor, switch teams from your name in the top right.
- **Android is live in Production.** Play published submission 20 (the unchanged 2026-10-22
  resubmission: production 1.0.14 / versionCode 31, Alpha 1.0.15 / versionCode 32, and the en-GB
  listing titled "CRS Pulse: CRS Score & Draws") on 2026-10-23. The title was accepted as is.
  Submissions 18 and 19 were the two Impersonation rejections. Policy status no longer lists an
  Impersonation issue. It still lists the targetSdk 36, Billing 8.0.0 and 16 KB requirements for
  future updates, and only the 16 KB one applies to the production build (1.0.14).
- **1.0.15 (versionCode 32) was promoted from Alpha to Production and sent for review on
  2026-10-23**, at a full rollout in all targeted countries (3 active installs at the time).
  Release notes (en-GB): "Under-the-hood upgrade for better performance and stability on the
  latest Android versions, plus small fixes and improvements." The release check showed no 16 KB
  error, only a missing-deobfuscation-file warning. Managed publishing is off, so it goes live on
  approval. No person had opened it on an Android device; Google's pre-launch devices
  (OnePlus8Pro, Android 11) ran it on 2026-10-18 for up to 20 minutes each, with no errors.
- **Play screenshots now match the App Store (sent 2026-10-23).** The phone, 7-inch and 10-inch
  tablet slots of the en-GB default listing each hold the 8 goldie Pixel screenshots
  (`mobile/goldie/out/screenshots/pixel-10-pro/en-US/`, 1080×1920) in the App Store's order:
  draws-1, crs-2, home, timeline, calculators, analytics, crs-1, draws-2. They replace the dark
  June 2026 set. The AI asset declaration is "Don't label assets", since these are real app
  screens in a device frame. Sending them restarted the 1.0.15 review: Play shows a "restart
  your review?" prompt whenever new changes go in while a review is in progress, so 1.0.15 and
  the screenshots are one review. A multi-file upload lands in completion order, so upload one
  file at a time to keep the order. **Play app preview:** Play accepts only a YouTube URL. The
  Android preview is `mobile/goldie/out/previews/pixel-10-pro/en-US/preview.mp4` (51 s,
  1080×2400). It isn't on YouTube yet. Add the link after this review clears, because adding it
  now would restart the review again.
- **Play title changed to "CRS Pulse: Score & Draws" (sent 2026-10-23).** It drops the second
  "CRS" from the title Play had just accepted. That restarted the review once more, so one Play
  review now holds five changes: Production 1.0.15 full rollout, the new app name, and the phone,
  7-inch and 10-inch screenshots. The App Store name ("CRS Pulse - IRCC Tracker"; **to become "IRCC Tracker: Score & Draws" with 1.0.17**,
  decided 2026-11-14, iOS only, see `mobile/store/app-store-metadata.md`) and the
  on-device app name are unchanged. That review cleared: 1.0.15 was live on Play by 2026-10-26.
- **Screenshot pairs were uploaded in the wrong order on both stores.** The 2026-10-23 order
  (draws-1, crs-2, …, crs-1, draws-2) splits the two-tile spreads; they must go 01-draws-1,
  02-draws-2, 03…06, 07-crs-1, 08-crs-2 (file order). Play was reordered in all three slots on
  2026-10-29. The App Store's live 1.0.15 keeps the wrong order (a live version's screenshots
  are locked); the 1.0.16 draft's iPhone 6.9" set was reordered the same day, and the 6.5",
  6.1" and French (Canada) slots inherit it, so the fix ships with 1.0.16.
- **Play preview video added (sent 2026-10-29):** https://www.youtube.com/watch?v=-R2q-HJ-dEk
  (Unlisted, personal "Balwinder Singh" channel), re-recorded from 1.0.15 with a 519 demo score.
  Sent in one review with the screenshot reorder and the fr-CA / fr-FR listings (6 changes).
- **That review was rejected on 2026-10-31 (Misleading Claims policy, "Missing Source Link for
  Government Information").** Only the fr-CA full description was cited, but the rejection sent
  all 6 changes back. Any listing that shows government information needs working links to the
  official sources and an easy-to-see "doesn't represent a government entity" disclaimer.
  The same day, the fr-CA, fr-FR and en-GB full descriptions got a disclaimer at the top and an
  official-sources section (7 links: IRCC rounds, CRS criteria, FSW, processing times, levels
  plan, welcomebc.ca, saskatchewan.ca). The text is in `docs/STORE_LISTING_FR.md` and
  `docs/PLAY_STORE_LISTING.md`. All 7 changes were resubmitted together on 2026-10-31. Keep
  those source links in every listing language, and in the App Store text when it changes.
  canada.ca blocks curl, so check its links from a browser.

The history below records how both stores got there.

**Earlier (as of 2026-10-16).** **iOS v1.0.14 (build 64) is live** (see below). Before it,
**iOS v1.0.13 (build 62)** was submitted 2026-10-10 with manual release, and PostHog shows real
users updating to it from 2026-10-11 (19 updates from 1.0.11 on 2026-10-12 alone, across a dozen
countries), with no crash-loop pattern.
Android **versionCode 30** is in Play Console's **Closed testing - Alpha**, fully rolled out to
testers since 2026-10-10 06:00. **Production access was applied for on 2026-10-16 at 16:39**
(Play Console, developer account `balwinder98.ca`, ID 8937103506538220438, not Dastiyor), after all
three closed-test requirements showed complete. Google said it reviews in "seven days or less" and
emails the account owner. Until it's approved the Production track stays Inactive. **Production access was granted on 2026-10-17** (Play email at 17:39 UTC). The same
evening versionCode 31 (1.0.14) was promoted from Alpha to Production (full rollout, the same 178
countries/regions as Alpha) and sent for review together with a new store icon. Managed publishing
is off, so it goes live automatically on approval. Play flagged **"Your app does not support 16 KB
memory page sizes"** as an error and this release used "Proceed anyway" (see the 16 KB section);
the next native release must fix it. The Play listing's 512×512 icon is uploaded separately in the
store listing (it doesn't come from the AAB). It was the old teal-pulse leaf until 2026-10-17 and is
now a 512 px copy of `mobile/assets/icon.png`. **On 2026-10-19 Play rejected that submission**
(Impersonation policy, "Misleading Title": "IRCC" in the title). The title was changed to
"CRS Pulse: CRS Score & Draws" and the same 7 changes (production 1.0.14 + countries, Alpha 1.0.15
rollout, name, short description, icon) were resubmitted the same day. **On 2026-10-20 Play
rejected that title too** (same policy, en-GB "CRS Pulse: CRS Score & Draws"). An appeal ("I believe
this is incorrect": CRS is a generic score term used in many live app titles, and the listing says
"Unofficial") was submitted from Policy status the same day. Its form takes text only (1,000 chars);
screenshots of the "ircc"/"crs calculator" Play searches go by email reply. Don't send other changes
for review while it's pending. Google denied it the same evening (ticket 3-7443000041476): it now
treats "CRS" itself as "unclear affiliation with The Comprehensive Ranking System" and asked for
a signed authorization from the rights holder. A CIPO search on 2026-10-21 found no mark for
"Comprehensive Ranking System" and no government-owned "CRS" mark (37 "CRS" records, all
private and unrelated). On 2026-10-21 a reply was emailed in that thread with three screenshots:
there is no rights holder to authorize anything, the listing says it's unofficial, and it offers
"(Unofficial)", a canada.ca link or a new icon. **"Express Entry" / "Entrée express" ARE IRCC
official marks** (CIPO 0922882/0922881, s. 9(1)(n)(iii)), so never put them in a store title or
product name; whether descriptive use elsewhere is fine (Play short description, in-app subtitle
"Express Entry Tracker", website) is with a lawyer. If Google refuses again, drop "CRS" from the
Play title (e.g. "Pulse: Unofficial Draw Tracker") and use a store icon with no "CRS" text and no
maple leaf. The icon had "CRS PULSE" under a white maple leaf on red until `bd02472` (2026-11-14), which dropped the text (leaf only) from `icon.png`, `logo.png` and the favicons; it ships with the next store build (it can't go over the air), and the Play listing's 512 px icon has to be re-uploaded by hand. In AdMob the Android app stays on limited ad serving ("Setup incomplete")
until it has a Play listing to link.

**Play rejected that production update under the Impersonation policy** ("unclear affiliation with
The Comprehensive Ranking System (CRS)", citing the title "CRS Pulse: CRS Score & Draws"; appeal
case 3-7443000041476). An appeal on 2026-10-20 (CIPO search showing no registered mark for
"Comprehensive Ranking System" and no government-owned "CRS" record, other Play apps using "CRS",
and the unofficial notices) was answered by asking for an authorization agreement, which can't
exist. On 2026-10-21 support would only repeat: remove the misleading elements from the title, or
distance the app from the entity in the title. The developer chose not to rename. On 2026-10-22
the same 7 changes were sent for review again unchanged (production 1.0.14 + 177 countries/rest
of world, Alpha 1.0.15, and the en-GB listing: title, short description "Unofficial CRS
calculator and Express Entry draw tracker, with new-draw alerts.", icon). If it's rejected again,
appeal from Play Console → Policy status → Appeal rather than replying to the support thread.
The fallback, if appeals keep failing, is a Play-only title such as `CRS Pulse (Unofficial)`:
the store title is a listing field, separate from the on-device app name, and needs no build.
Google warns that repeated violations can suspend the app or the developer account.

**1.0.15 (Expo SDK 54, branch `upgrade/expo-sdk-54`).** Android **versionCode 32** (EAS
`ae1fa546`, from `9f3b6d4`) was submitted to **Alpha** on 2026-10-18 with the new `alpha` submit
profile, and was "in review" that night. No one has opened it on a device yet. The EAS iOS build (tag
`ios-build-1.0.15`, run 39093481289) never started, because the EAS Free plan's iOS builds for
October were used up (they reset on 2026-11-01). **iOS build 68** was instead built locally on
2026-10-18 with `eas build --local` from `9f3b6d4` and uploaded to **TestFlight only** (EAS submission
`20ba1eb7`); it is not submitted for review. Its Info.plist matches EAS's build 64 (DTXcodeBuild
17A324, SDK 23A339) and has `NSUserTrackingUsageDescription`. A local iOS build needs: Xcode 26.0
at `/Applications/Xcode_26.0.app` selected via `DEVELOPER_DIR` (the default Xcode 26.6 is left
alone), the Apple WWDR G3 intermediate certificate in the keychain (without it the distribution
certificate "hasn't been imported successfully"), and the iOS 26.0 platform, which Xcode 26 no
longer bundles (`xcodebuild -downloadPlatform iOS -architectureVariant arm64`, ~8 GB).
**Build 68 was submitted for App Store review on 2026-10-22** as version 1.0.15, after TestFlight
showed 1 install, 9 sessions and 0 crashes. It's set to **manual release** (phased release off,
existing rating kept), so once approved someone has to click "Release This Version" in App Store
Connect; 1.0.14 stays live until then. What's New: "Under-the-hood upgrade for better performance
and stability on the latest iOS versions, plus small fixes and improvements."

**iOS 1.0.14 (build 64) is live.** It was submitted 2026-10-13 with manual release (phased release
off), and on 2026-10-16 App Store Connect showed it as "Ready for Distribution". PostHog shows real
(non-Cupertino) users on it from 2026-10-14 ~11:00 UTC: 11 users that day, 51 on 10-15, 81 on 10-16
across 14 countries. Opens per user match 1.0.13's (1.9 vs 2.0), so there's no crash-loop pattern.
Two changes: ad slots request an ad
only once they reach the screen (`4e8dc76`), and `expo-updates` (`5c4117b`) so later JavaScript
fixes can ship over the air.
- **iOS build 63 must not be submitted.** It was built from `6e20864`, before `expo-updates` was
  added, and is in TestFlight (EAS `9cce28a4`, tag `ios-build-1.0.14`). Submit the build from tag
  `ios-build-1.0.14-b2` (run 38369941141, expected build 64) after opening it on a device.
- iOS **build 64** (from `5c4117b`) was opened from TestFlight on a device with existing data
  before it was submitted.
- Android **versionCode 31** (EAS `1e20e7b5`, from `5c4117b`) was built with auto-submit to Alpha.
- AdMob showed just 16.8% of loaded native ads in the week to 2026-10-13, because the Draws list
  requested an ad for every mounted slot. Now that 1.0.14 has shipped, compare the native show rate against
  that figure. PostHog's `ad_shown` fires when an ad loads, not on an impression.

**OTA updates (EAS Update), from 1.0.14.** Publish with `npm run ota -- "what changed"` from
`mobile/` (`--dry-run` bundles and checks without publishing). **Never run a bare `eas update`:**
`EXPO_PUBLIC_*` values are inlined at bundle time, and a bundle made without `eas.json`'s
production env has no ad units, PostHog key or push URL. The script bundles with that env plus the
EAS production environment, clears Metro's cache (it caches transforms regardless of env values),
checks both platform bundles, then publishes that exact bundle. `runtimeVersion` follows the app
version, so an update reaches only installs whose version equals `version` in `app.config.js`;
1.0.13 and older contain no `expo-updates` and can never receive one. Only JavaScript and assets
can go this way: native modules or `app.config.js` changes need a store build. A device downloads
an update on one launch and runs it from the next cold start.

The first update (group `01dda199`, from `93cc307`, 2026-10-13) went to 1.0.14: the Draws
"Last Year" tab became a calendar "This Year" (`2b51866`). Build 64 and versionCode 31 do not
contain that change natively, so seeing "This Year" on a device proves the update arrived; it
was seen on build 64 from TestFlight the same day, on the second launch.
The second update (group `f4c04adb`, from `87176d8`, 2026-10-16) holds a late app open ad for the
next resume and adds `ad_late`. It was published without a device test, so the first sign it
arrived is `ad_shown` events with a `placement` property from 1.0.14 installs.
The third update (group `f52d68ee`, from `b8c0ec2`, 2026-10-16) adds `push_opened` on notification
taps. Also published without a device test; the first sign it arrived is `push_opened` events after
the next draw push. The fourth update (group `73ca1585`, from `b8bed46`, 2026-10-19) changes the
side-menu subtitle from "IRCC Tracker" to "Express Entry Tracker" after Play rejected the title
"CRS Pulse - IRCC Tracker" under the Impersonation policy. Before the third update, draw #450's push (210 devices, 14:00 UTC) could only be measured by
app opens: 25 users within 15 minutes, 38 within the hour, against a quiet-hour baseline of 2–6.
The first update for 1.0.15 (group `c2a97902`, from
`7620b51`, 2026-10-24) asks for a store rating after three good moments (a CRS score appearing,
a draw push opened, a milestone added), at least two days after the first, and only right after a
milestone. Before it, only a completed checklist asked, and iOS had one rating.
The second 1.0.15 update (group `cfd1a0cb`, from `c068b46`, 2026-10-29) adds `review_requested`
(`trigger`: `checklist` or `moments`), so the first sign it arrived is that event in PostHog.
The third 1.0.15 update (group `703f73dc`, from `5759aca`, 2026-11-13) puts a Draws-list native ad
after every 4th draw instead of every 5th (Notifications stays at 5). Published without a device
test; the first sign it arrived is native `ad_shown` on the Draws screen rising per Draws
screen view (PostHog can't see rows scrolled; baseline 1.25 on 1.0.15, Oct 31–Nov 13: 480 ads / 384
views), and AdMob native requests rising.
The fourth 1.0.15 update (group `8c6ee762`, from `06669bb`, 2026-11-13) adds the Settings rewarded
ad ("3 days without ads") and moves native-ad padding inside `NativeAdView`, which fixed Google's
native ad validator issue "Advertiser assets outside native ad view" (the badge and button had
overflowed the card in every native slot). Tested in the iOS simulator with test ads, not on a
device; the first sign it arrived is `rewarded_ad` events in PostHog.
The fifth 1.0.15 update (group `e56ba10c`, from `f1a51ef`, 2026-11-13) restyles that Settings card:
accent-tinted background and border, a filled "Watch a short ad" button. It's the last planned
1.0.15 update: **1.0.16 was bumped in `e05a24c` (2026-11-13)**, so from here an update reaches only
installs whose version matches `app.config.js`; a fix for 1.0.15 installs would have to be published
from a 1.0.15 checkout. iOS build tag `ios-build-1.0.16` (GitHub run 43539420765).
The offer was then **removed on 2026-11-14 by two updates**: group `5cfd172a` (runtime 1.0.16, from
`a50b7ad` on main) and group `d62ffbd2` (runtime 1.0.15, commit `cdfec78` on branch
`ota-1.0.15-remove-offer`, which is `f1a51ef` plus the removal). Neither was tested on a device; the
first sign they arrived is `rewarded_ad` events stopping.
The first 1.0.17 update (group `0673e0e1`, from `e463025`, 2026-11-16, after Apple approved the App Store
name) shows the in-app name "IRCC Tracker" (fr: "Suivi IRCC") **on iOS only**: header wordmark, side-menu
title and subtitle ("Score & Draws"), onboarding welcome, version line and share text, via
`common.appName` / `menu.subtitle` overridden in `src/i18n/index.ts`. Android keeps "CRS Pulse", and
disclaimers and legal text keep "CRS Pulse" as the publisher on both. The home-screen name
(`CFBundleDisplayName`) is still "CRS Pulse" and needs a store build. Published without a device test;
the first sign it arrived is the header reading "IRCC Tracker" on build 70 from the second cold start.

Build 62 (EAS `337d8bca`, from
`16d0391`, tag `ios-build-1.0.13-b62`) was opened from TestFlight on a device with existing data
before it was submitted. The App Store listing is English (U.S.) only. Android versionCode 30 is
EAS `f81b4a37`, from the same commit. Build 62 / versionCode 30 fix four things in build 61's reset
dialog and accent picker: Android back could close the dialog while the wipe carried on, a failed
reset still reported success, the result toast showed behind the dialog, and a stored teal accent
was left with no swatch selected (it now loads as green).

Build 61 / versionCode 29 (`34a1ddc`, EAS `b87b3e78` / `62ca6352`, 2026-10-09) added themed toasts
(below the notch), an in-app Reset All
Data dialog and CRS calculator layout fixes on top of build 60 / versionCode 28 (`ce4e44c`). Those
superseded build 59 / versionCode 27 (`02ed921`) from earlier the same day. 1.0.13 changes: IRCC
"people ahead of you" on the home tracker (exact IRCC figure for the application month, "pending"
after IRCC's table ends) shown as stat tiles with a one-line source note, two onboarding slides
instead of three, the app open ad on every 2nd launch, profile details moved to a My Profile
screen, the PDF export removed, a 9-color accent picker (indigo replaced teal in build 61), a
smaller notification toggle that flips immediately, and CRS calculator default age 28. 1.0.12 was
never submitted for review on either store.

**Previously (as of 2026-10-05).** **v1.0.12 is uploaded on both platforms**, built from
`8bfee9e`. It has two changes since 1.0.11:
- `ac2e83f`: the applied date is saved as the local calendar day. It was being saved via
  `toISOString()`, so an evening pick in Canada was stored as the next day.
- `8103461`: one native ad below the home screen's recent draws.

iOS **build 58** (`ios-build.yml` run 37323604528, EAS `8ed0359a`) was uploaded to App Store
Connect on 2026-10-05 at 15:58 UTC. It is in TestFlight and not yet submitted for review.
Android **versionCode 26** (EAS `61c360c0`) was submitted to the **Alpha** track at 16:06 UTC.

Both jobs waited about 90 minutes in EAS's Free Tier Queue: the free plan runs one job at a time,
and `eas submit` is a queued job too. The iOS submit step normally takes 20 s. If that wait ever
outlasts GitHub's 6-hour job limit, re-run only the submit with `eas submit --id <build>`; the
build doesn't need to be redone. Open the TestFlight build on a device and release manually. Existing users whose
applied date is a day late have to re-pick it, because a shifted date can't be told apart from a
correct one.

iOS: **v1.0.11 (build 57)** is live. It was built by
`.github/workflows/ios-build.yml` from `351d2f4`, got an expedited review, and was approved and
released on 2026-10-03. PostHog shows real users on it from ~19:45 UTC that day, including
devices that had been crash-looping on 1.0.10. **v1.0.10 (build 56)**, released automatically
earlier the same day, **crashed about 0.4 s after every launch**: 28 iOS users reached it, and
the worst reopened it 26 times. Users still on 1.0.10 recover only by updating. 1.0.11's "What's New" covers the
work since 1.0.9: tracking the next application after a decision, removing a previous application,
clearer decided-application labels, and the maple-leaf header mark.

*Why build 56 crashed:* it was uploaded with a stale local `mobile/ios/` from an `expo run:ios` on
2026-10-01. EAS logged "Skipped running expo prebuild because the ios directory already exists"
and compiled that project instead of `app.config.js`. It had the old version string (that's why
the binary said 1.0.10) and no `NSUserTrackingUsageDescription`, so expo-tracking-transparency
aborted at launch. The `mobile/.easignore` that was meant to exclude `ios/` was never read:
**eas-cli reads only the repository-root `.easignore`, and while it exists every `.gitignore` is
skipped.** The root file now excludes `mobile/ios/` and `mobile/android/`, and
`mobile/__tests__/utils/easignore.test.ts` guards it; `172fbd8` also makes the ATT string
unconditional. Nobody had opened build 56 in TestFlight before it was submitted (0 installs), so
**launch a TestFlight build on a device before submitting it**, and prefer manual release for any
build that hasn't been opened.

1.0.9 itself was
submitted 2026-09-27 and released automatically on approval; PostHog shows Apple's review devices
on 2026-09-28/29 and the first real users from 2026-09-29 ~07:20 UTC.
1.0.9's only change is anonymous PostHog analytics (see `analyticsService.ts` below), plus the
onboarding/privacy copy that goes with it. The App Store privacy label was updated the same day:
Product Interaction, Device ID and Coarse Location each gained the Analytics purpose. Android is
**not live**, and the Production track is Inactive. Before 1.0.12 (above), the newest Play upload was **v1.0.11 /
versionCode 25**, built from `bed6f09` (the same mobile code as iOS build 56). Play Console shows it in
**Closed testing - Alpha**, fully rolled out and available to testers since 2026-10-01 11:41.
A manual re-upload on 2026-10-02 was rejected with "Version code 25 has already been used".
**Android shows 1.0.11 for the code iOS ships as 1.0.10.** From 1.0.12 the two version strings
match again. EAS assigns versionCodes automatically (`autoIncrement`, remote version source). versionCode 23 was built from
`3b850fd`, one commit before iOS build 54, so it still bundles `expo-localization` and PostHog
reads the locale from it. The two platforms are otherwise feature-identical: every `Platform.OS` branch is a platform
idiom (keyboard avoidance, date picker, store URL, share payload, ad-unit choice, iOS-only ATT
prompt, where the side menu's review item links) rather than a gated feature. Keep it that way:
when a feature can't work the same on one platform, adapt it rather than hiding it there. (The
review item was iOS-only through Android versionCode 23; from the next build Android shows "Rate
on Google Play", which opens the Play listing because Play has no write-review deep link.) Google gates production access behind "12 testers opted in, for 14
continuous days"; the account reached **12 opted-in testers on 2026-09-29**, and on 2026-10-13 Play Console
counted 13 continuous days, so the earliest the button can go live is **2026-10-14**, and only if
none of them opt out before then (dropping below 12 restarts the clock). The gate cleared and the
application went in on 2026-10-16 (see Store status) and was approved on 2026-10-17.
`submit.production.android` now targets `production` with `releaseStatus: "draft"`, so an EAS
submit lands as a draft that has to be rolled out by hand in Play Console (the Android counterpart
of iOS manual release; open the build on a device first).

**Two EAS build failures from 1.0.9 (2026-09-27), both from adding PostHog on SDK 52:**

1. *Bundle JavaScript: `Unable to resolve module @posthog/core/surveys`.* That subpath only
   exists in `@posthog/core`'s package.json `"exports"`, which Metro on SDK 52 ignores.
   `mobile/metro.config.js` mapped `@posthog/core/*` to its CommonJS build. The SDK 54 upgrade
   (1.0.15) removed that workaround, because Metro reads `"exports"` by default from SDK 53.
2. *iOS `XCODE_BUILD_ERROR: switch must be exhaustive`* in `ExpoLocalization`. EAS's
   `macos-sequoia-15.6-xcode-26.0` image adds `Calendar.Identifier` cases that
   `expo-localization` 16.0.1 (SDK 52's latest) doesn't handle. It was removed, and PostHog gets
   `$locale`/`$timezone` from Hermes' `Intl` instead. **Before adding any native module on SDK
   52, check it compiles on Xcode 26.** Run `npx expo export` to catch bundling errors locally
   before spending a ~10-minute EAS upload.

**Two Play upload gates that bit us on 2026-09-08, both easy to misread:**

1. *Play Billing ≥ 8.0.0.* Rejected versionCode 19. Fixed by removing `react-native-iap`
   entirely (see Monetisation below).
2. *targetSdk ≥ 36.* Rejected versionCode 20 with `Target SDK of artifact is too low: 20` —
   the trailing number is the **versionCode**, not an SDK level, so don't chase it. Parsing the
   AAB manifest showed a correct build (minSdk 24, targetSdk 35). The real cause is Google's
   2026-08-31 deadline: new uploads must target Android 16 (API 36); only *existing installs*
   may stay at 35. The 2026-08-04 upload predated it, which is why it was the first build to
   fail. Fixed by `expo-build-properties` compileSdk/targetSdk 36 + buildTools 36.0.0.

**16 KB page sizes — a known, unresolved exposure.** Play requires apps targeting Android 15+ to
support 16 KB memory pages (new apps since 2025-11-01, updates since 2026-05-01). 21 of 22
arm64-v8a `.so` files in our AAB are 4 KB-aligned; only `libandroidx.graphics.path.so` is
compliant. Those binaries ship prebuilt inside AARs (Hermes, React Native, Expo modules), so no
linker flag fixes them — it needs an Expo SDK upgrade off 52 / RN 0.76.9. **Play accepted
versionCode 21 to the alpha track anyway**, so this is not currently blocking closed testing. On
the production track it shows as an error with a "Proceed anyway" option, which versionCode 31 used
on 2026-10-17. **1.0.15 fixes it** by moving to Expo SDK 54 / React Native 0.81.5 / React 19
(branch `upgrade/expo-sdk-54`): a local arm64 release build had 23 of 23 `.so` files 16 KB-aligned
and passed `zipalign -c -P 16`. Check with `llvm-readelf -lW` (LOAD align `0x4000`) on each lib.
Locally, Gradle needs JDK 17 (`/opt/homebrew/opt/openjdk@17`; Android Studio's JBR 25 is too new
for Gradle 8.14) and more than the template's 512 MB metaspace, or KSP fails with
`OutOfMemoryError: Metaspace`. Delete the generated `mobile/android/` afterwards. Verify alignment with an ELF program-header check
before assuming a build is compliant.

**Local simulator and emulator testing (2026-11-28, Xcode 27.2).** `expo run:ios` fails to find the
Simulator app (it's DeviceHub now); build with `xcodebuild … IPHONEOS_DEPLOYMENT_TARGET=15.1`. An app
built with the iOS 27 SDK dies at launch ("UIScene life cycle is required"); for a simulator test only,
`vtool -set-build-version iossim 15.1 26.0` on the binaries and an ad-hoc re-sign got it running. Moving
store builds to Xcode 27 will need that sorted properly. If another project's Gradle holds
`~/.gradle/caches/journal-1`, use a private `GRADLE_USER_HOME`. The Play-installed APKs don't run on an
emulator (Play's protection shows "Check that Google Play is enabled"); test a local release build there,
and the real Play build on a physical device. AVD `crspulse_test` exists for this. Delete the generated
`mobile/ios/` and `mobile/android/` afterwards.

**Android credentials are entirely remote — nothing store-related needs to be on disk.**
Signing uses `credentialsSource: "remote"`: the JKS EAS holds (alias
`bd121022349bbbb6c81fa86896c9f53d`) is the key Play has registered as the upload key
(MD5 `48d2840e5102b54ea3eef698fdeb6292`), so no local `credentials.json` is needed.
Submitting uses the Google Service Account key stored on EAS for
`eas-play-publisher@crspulseapp.iam.gserviceaccount.com` (Active in Play Console's Users and
permissions), which is why `submit.production.android` has no `serviceAccountKeyPath`.
`GOOGLE_SERVICES_JSON` is an EAS secret, so builds get FCM config without the file being on
disk; only a local `expo run:android` needs `mobile/google-services.json` fetched from Firebase.

## Architecture

### Data Flow

```
GitHub Actions mirror (data/latest-draw.json) ⇄ Cloudflare Worker (every 15 min, KV cache)
                       ↓ (new draw detected)
              Expo Push Notification API
                       ↓
              Mobile App (push alert)

Mobile App → IRCC JSON feed (direct fetch, 1-hour stale cache in drawsStore)

GitHub Actions mirror (data/processing-times.json) → processingTimesStore (7-day cache)
GitHub Actions mirror (data/ee-pool.json) → eePoolStore (7-day cache)
```

The worker reads draws from a GitHub-hosted mirror (`raw.githubusercontent.com/.../data/latest-draw.json`), not IRCC directly — canada.ca (Akamai) rejects Cloudflare Worker egress with HTTP 520. The mobile app still fetches the IRCC JSON feed directly. GitHub often skips scheduled workflow runs (the mirror's own 15-minute cron ran only about 10 times a day), so the worker triggers the mirror workflow itself on every cron tick via `workflow_dispatch` (`GITHUB_DISPATCH_TOKEN`). Each tick's push reads the previous tick's commit.

`pushService.ts` calls `/register` and `/revoke` to manage the Expo push tokens stored in Cloudflare KV. `/health`, `/sync` and `/stats` are for operators, not the app.

### Mobile State Management (Zustand + AsyncStorage)

Stores in `src/store/`:

| Store | Key State | Purpose |
|---|---|---|
| `profileStore` | `CalcInputs`, `LocalProfile` | CRS calculator inputs, theme, notifications, accent color |
| `drawsStore` | `Draw[]`, cache timestamp | IRCC draw data; refreshes with 3× exponential backoff; 1-hour cache |
| `timelineStore` | `Milestone[]` | Application timeline milestones, sorted by date |
| `applicationStore` | `TrackedApplication` | The IRCC category/type the user is tracking + applied date |
| `processingTimesStore` | `LiveProcessingTimes` | IRCC processing times by category/type; 7-day cache with bundled fallback |
| `eePoolStore` | `EePoolData` | Express Entry pool distribution + Immigration Levels Plan; 7-day cache with bundled fallback |

These stores are persisted via `zustand/middleware` + AsyncStorage. Profile store also exports a derived `crsScore` computed from `CalcInputs`. A feature-local `src/features/notifications/store/notificationsStore.ts` tracks the last draw number seen on the notifications page (drives the header bell badge and the Draws tab dot through `useHasUnseenDraw`; opening either Draws or Notifications clears both), separate from the draws store's push de-dup `LAST_SEEN_DRAW`. It also tracks the last processing-times `updated` label seen — `useProcessingTimesBadge()` turns that into the red dot on the header hamburger and the side-menu "Check Processing Times" row, cleared when `ProcessingTimesScreen` mounts.

### Feature Structure

Each screen area lives under `src/features/<name>/` and contains its own components, hooks, and utils co-located together. Features:

- `home` — landing screen (application tracker hub with latest draw and progress)
- `dashboard` — CRS calculator screen with score card and prediction
- `calculators` — hub linking to all calculators
- `draws` — live IRCC draws with category filters
- `analytics` — analytics (2 tabs: draw trends + personal odds); both free
- `timeline` — milestone tracker with add/edit/delete
- `tracker` — application setup + IRCC processing-time estimates
- `checklist` — per-program document checklists with progress tracking
- `notifications` — draw notifications history with unread badge
- `profile` — settings (the "Settings" bottom tab renders `profile`'s `ProfileScreen`)
- `onboarding` — first-time 2-slide welcome flow
- `faq` — accordion FAQ screen
- `support` — contact / report issue form
- `fsw` — Federal Skilled Worker 67-point calculator
- `bcpnp` — BC PNP SIRS 200-point calculator
- `sinp` — Saskatchewan EOI 110-point calculator

Calculator logic lives in each feature's `utils/` (each documents its IRCC/provincial source and is "estimate only"):

| Calculator | File | Notes |
|---|---|---|
| CRS | `features/onboarding/utils/crsCalculator.ts` | Official IRCC formula; all language tests (IELTS, CELPIP, PTE Core, TEF/TCF, CLB) |
| FSW 67-point | `features/fsw/utils/fswCalculator.ts` | Six selection factors, min 67 to be eligible |
| BC PNP SIRS | `features/bcpnp/utils/sirsCalculator.ts` | 200-point SIRS grid |
| SINP EOI | `features/sinp/utils/sinpCalculator.ts` | 110-point Saskatchewan EOI grid, min 60 |

Static reference data: `features/checklist/data/checklists.ts` (document checklists by program), `features/tracker/data/processingTimes.ts` (bundled IRCC processing times fallback).

### Navigation

`RootNavigator` (stack) loads all stores on boot (profile, draws, timeline, application, processing times, EE pool), hides splash screen when ready, then renders `MainNavigator` (5 bottom tabs): **Home → Timeline → Draws → Analytics → Settings**. The stack also hosts pushed screens reached from menus/cards: `Onboarding`, `Calculators`, `CrsCalculator`, `SinpCalculator`, `FswCalculator`, `BcSirsCalculator`, `ApplicationSetup`, `DocumentChecklist` (hub + detail), `ProcessingTimes`, `Notifications`, `Faq`, `ReportIssue`, `MyProfile` (profile details, from Settings).

### Theme System

`src/theme/` exports `colors` (dark/light palettes with WCAG AA contrast ratios), `spacing`, `typography`, and `shadows`. Use the `useColors()` hook to get the current theme's color palette — never hardcode colors.

A tapped push opens its screen (`navigation/pushNavigation.ts`, which holds a cold-start tap until the
navigator is ready and never skips onboarding): `new_draw` → Draws tab, `processing_times` →
`ProcessingTimes`, `community` → Timeline's Community sub-tab filtered to its `aor_month`.

### Push Worker (`workers/push/src/`)

Four source files:
- `index.ts` — HTTP handler (`/register`, `/revoke`, `/health`, `/sync`, `/stats`) + scheduled cron entry point
- `tokenStore.ts` — KV token storage (register/revoke/list/migrate legacy single-array format)
- `expoValidate.ts` — Validates Expo push tokens with Expo API before storing
- `expoReceipts.ts` — Polls Expo receipt API for async delivery status; revokes failed tokens

Two entry points:
- `fetch(request, env)` — HTTP handler for `/register`, `/revoke`, `/health`, `/sync` (manual trigger), and `/stats` (registry counts — push tokens by platform, email subscribers, pending receipts, last draw; never returns a token or address). `/sync` and `/stats` are gated on `SYNC_SECRET`, deliberately not `PUSH_API_SECRET`, which ships inside every app binary:
  ```bash
  curl -H "Authorization: Bearer $SYNC_SECRET" https://crs-pulse-push.balwinderxcode.workers.dev/stats
  ```
- `scheduled(event, env)` — Cron trigger every 15 minutes; reads the GitHub draw mirror, compares to KV-cached last draw, fans out Expo push notifications if a new draw is detected. Also runs `checkProcessingTimes`, which pushes + emails when the processing-times mirror's id→months signature changes (`peopleWaiting` is ignored — it drifts every refresh)

Revoking deletes the `token:` key and leaves a `revoked:<token>` marker in KV that expires after 1 hour, so a legacy migration can't bring the token back. That marker is also the easiest way to find your own device's token for a single-device test push: turn notifications off in the app, read the one `revoked:` key, then turn them back on. The app never displays its token. Runs on wrangler 4. Secrets required: `PUSH_API_SECRET` (bearer for register/revoke; ships in the app binary), `SYNC_SECRET` (bearer for `/sync` and `/stats`; ops-only). Optional: `GITHUB_DISPATCH_TOKEN` (fine-grained PAT, Actions read+write on this repo; drives and monitors the mirror), `RESEND_API_KEY`/`EMAIL_FROM` (email alerts) and `ALERT_EMAIL` (ops alert recipient). KV binding: `TOKENS_KV`.

**KV write budget (free plan: 1,000 writes and 1,000 deletes a day, account-wide).** On 2026-12-07 draw
#457's push took the account to 1,025 writes and Cloudflare blocked KV writes until 00:00 UTC (`/register`
returned 503 for the last ~30 min; the draw push had already gone). The cause was KV rate-limit counters (2
writes per app launch), an unconditional token rewrite on every launch, and one receipt key per device per
push. Worker version `5e169705` (deployed 2026-12-08 from `83d93eb`, previous `4a2f381e`) fixed all three:
rate limits use Cloudflare's rate-limiting bindings `RL_IP` / `RL_TOKEN` (`[[ratelimits]]` in `wrangler.toml`,
accepted on the free plan, per-location counts, fail open), `/register` writes only when the platform or prefs
changed (or the token was revoked within the hour), and each send parks one `receipts:` key. Estimated
~15-20 writes on a draw day. Keep new per-launch or per-device KV writes out of the worker; check daily usage
with the GraphQL `kvOperationsAdaptiveGroups` dataset.

**Push log and subscriber counts (worker `bb8a80b7`, 2026-12-20; later `8d0bc67c` added the Timelines sort
direction).** Every send is logged in D1 `push_log` (migration `0004_push_log.sql`; `logPush` in `pushLog.ts`, called
from `checkAndNotify`, `checkProcessingTimes` and `flushAorDigests`), read by `GET /admin/push-log`; `/stats` now
also returns `subscribers` (devices with draws, processing-times and AOR alerts on, and how many can receive them
now). Past sends before 2026-12-20 were not recorded. Run wrangler with
`CLOUDFLARE_ACCOUNT_ID=b62983b24156fbc70f43f4ac8d5c2140` (the default account is a different one).

**Two mirror heartbeats email `ALERT_EMAIL`, once per outage, and re-arm when the mirror recovers:**
- `checkMirrorRuns` sends an alert when the mirror workflow hasn't *succeeded* for 6 hours. It reads GitHub's run list, which GitHub marks `public, max-age=60` and which a cache between the worker and GitHub once replayed as days-old data. That caused daily false alarms while every run was green. The request therefore adds a unique `_cb` param (`cache: 'no-store'` alone wasn't enough), and a stale reading only sends email if it's still stale on a later tick (`mirror_runs_stale_pending`). If an alert does fire, check the real run history before assuming the mirror is down.
- `checkMirrorFreshness` sends an alert when the newest mirrored draw is more than 30 days old. This catches a mirror that runs green but has stopped fetching new data.

## Key Conventions

### Internationalization (i18n)

All user-facing strings must use the i18next/react-i18next system. Translation keys live in `src/i18n/en.ts` and `src/i18n/fr.ts` with structural parity enforced by the `TranslationKeys` type.

- **React components:** use `const { t } = useTranslation()` hook.
- **Hooks/store files (non-component contexts):** import `i18n` directly from `@/i18n` and call `i18n.t('key')`.
- **Markup with inline translations:** use the `<Trans>` component.
- **Parameterized strings:** use `t('key', { variable: value })` with `{{variable}}` in the translation value.
- **New keys:** add to both `en.ts` and `fr.ts`. French translations should be flagged `[REVIEW]` at the top for human review.
- **Naming convention:** keys are organized in nested sections matching feature/domain (e.g., `common.goBack`, `education.bachelors`, `analytics.clearTrend`).

### TypeScript

Strict mode is fully enabled (`strict`, `noImplicitAny`, `noUnusedLocals`, `noUnusedParameters`, `exactOptionalPropertyTypes`). Prefix intentionally unused parameters with `_`.

### Path Aliases

All imports within `mobile/src/` use the `@/` alias (e.g., `@/store/drawsStore`, `@/theme/colors`). Avoid relative imports that traverse more than one directory level.

### Environment Variables

Copy `mobile/.env.example` to `mobile/.env.local`. Required vars:

| Variable | Purpose |
|---|---|
| `EXPO_PUBLIC_PUSH_URL` | Cloudflare Worker endpoint |
| `EXPO_PUBLIC_PUSH_API_KEY` | Bearer token matching worker's `PUSH_API_SECRET` |
| `EAS_PROJECT_ID` | From `eas init` or expo.dev |

Optional: `EXPO_PUBLIC_POSTHOG_KEY`/`_HOST` (analytics; off when unset and in dev), `EXPO_PUBLIC_APP_STORE_ID`, `EXPO_PUBLIC_PRIVACY_POLICY_URL`, `EXPO_PUBLIC_ERROR_REPORT_URL`. AdMob IDs (`GOOGLE_ADMOB_ANDROID_APP_ID`/`_IOS_APP_ID`, `EXPO_PUBLIC_ADMOB_BANNER_ANDROID`/`_IOS`) are set in `eas.json`'s `production` env for release builds (dev falls back to Google test IDs); the app ID and ad-unit IDs must share one AdMob publisher account.

### Services & Observability

`src/services/` holds cross-feature services:
- `pushService.ts` — Expo token register/revoke against the worker; skips on simulator/Expo Go
- `errorReporter.ts` — Production-safe error reporter; ring-buffer of recent errors, POST to optional `EXPO_PUBLIC_ERROR_REPORT_URL`; no-ops/console in dev; installs global JS error handler
- `analyticsService.ts` — Anonymous PostHog analytics: lifecycle events, screen views (reported from `RootNavigator`'s `onStateChange`, since PostHog's screen autocapture doesn't support React Navigation 7), and taps. `personProfiles: 'never'`, no session replay, and touch autocapture is narrowed to `testID`/`ph-label` because its default records the tapped element's text, which on calculator screens is the user's own data. Custom events go through `track()`, whose `EventProperties` map types every event and its allowed properties: `crs_calculated`, `push_enabled`/`_disabled`/`_enable_failed`, `milestone_added`, `checklist_item_checked`, `ad_shown` (app open ads add `placement`: `launch` or `resume`), `ad_late` (an app open ad that loaded after the splash cap, with its `load_ms`), `push_opened` (a tapped push: `type`, plus `draw_number` for `new_draw`; counted once per notification even when a cold start delivers it twice), `review_requested` (the native rating sheet was requested: `trigger` is `checklist` or `moments`; the OS may still not show it), `paywall_viewed` (from 1.0.20, with `source`). Added 2026-12-05 (in 1.0.20 over the air from 2026-12-05): `purchase_started`, `purchase_result` (`outcome`, plus RevenueCat's error name), `restore_result`, `plans_unavailable`, `pro_locked`, `onboarding_completed`, `calculator_used` (fsw/sinp/bcpnp), `milestone_updated`/`_removed`, `application_saved`, `community_share_result`, `community_report_result`. Calculator input controls deliberately get no `ph-label` (stepper taps would reveal values). Key buttons carry a stable `ph-label` (e.g. `home-calculate-crs`, `menu-<id>`, `draws-filter-<category>`) so taps are readable in PostHog; add one to any new button you want to measure. **Never send calculator inputs, scores, timeline or checklist data as event properties.** The public privacy policy (`docs/PRIVACY_POLICY.md`) promises this. Production builds send events to `https://t.crspulse.com`, PostHog's managed reverse proxy (a CNAME on `crspulse.com` to `proxyhog.com`), so blocklists that match `*.posthog.com` don't drop them. Builds up to and including 1.0.9 still post straight to `us.i.posthog.com`. Keep that CNAME in place for as long as proxied builds are installed.

**The website (`web/build.mjs`) sends to the same PostHog project** through the same proxy
(`$lib` = `web`, filter on it to separate site from app), cookieless (`cookieless_mode:
'always'`, which drops every event unless the project's cookieless server hash mode is on) and
with `mask_all_text`, so calculator results never land in click events. It also loads Vercel Web
Analytics. Both are disclosed in the privacy policy's Website section.

**Private ops dashboard: `admin.crspulse.com`** (2026-11-13 at `crspulse.com/pulse-hq`, which now redirects there; moved and redesigned 2026-11-14 after the Creliq "Revenue Analytics Dashboard" Dribbble shot. `admin` is a Vercel project domain with a CNAME and a `_vercel` TXT verification record in Cloudflare DNS). The site is Vercel project `crs-pulse` in team "CRS Tracker" (Vercel login `developeryxe-5778`), not the Gala or "Balwinder Singh's projects" accounts. On 2026-12-08 `admin.crspulse.com` was found detached from the project (Vercel `DEPLOYMENT_NOT_FOUND`) and re-added with `vercel domains add admin.crspulse.com crs-pulse`; if it 404s again, check the project's Domains first. The project was recreated on 2026-11-29 without the dashboard's env vars, so login answered 503 "not configured" ("Login is not available right now") until `ops-setup.mjs` was rerun on 2026-12-08; both setup scripts now require `vercel whoami` = `developeryxe-5778` (they used to require `admin-73711109`). AdMob env vars were not restored then, so the AdMob half is empty until `admob-setup.mjs` is run. The Community pages call the worker with `SYNC_SECRET`, which must be the same value on the worker and in Vercel Production; it was rotated on 2026-12-08 (new random value put to both, never printed), so any older copy of it no longer works. PostHog app stats (7-day
KPIs vs the prior week, 30-day daily charts, screens, events, countries, versions, retention),
served by zero-dependency Vercel functions in the root `api/` (`.vercelignore` allowlists it;
`middleware.js` rewrites the admin host's `/` to `/api/ops` and sends its other pages back to crspulse.com; login cookies are host-only, so each host needs its own login). Login needs a passphrase **and** a Google
Authenticator code every time; the passphrase is what stops brute force, because the functions
keep no attempt counter. Sessions last 12 h. "Remember this device" (ticked by default)
sets a signed 90-day device cookie after a full login, and that browser then asks for the code
only; a stranger without the cookie still needs the passphrase. "Forget this device" clears it,
and rerunning the setup script (new `OPS_SESSION_KEY`) forgets every device at once. Env vars (Production): `OPS_PASS_HASH`,
`OPS_TOTP_SECRET`, `OPS_SESSION_KEY`, `POSTHOG_PERSONAL_API_KEY`. Set or rotate them with
`node scripts/ops-setup.mjs` run in your own terminal (it prints the authenticator key), then
redeploy. The page is unlinked, out of the sitemap, `noindex`, and loads no analytics or ads.
Stats are cached 10 min per warm function instance to stay under PostHog's query rate limit.
**AdMob earnings** (CRS Pulse apps only; the unrelated "Revenue Analytics for AdMob" app on the
same account is shown separately) come from the AdMob API Network report (`api/_admob.mjs`), in
AdMob's Pacific-time days. The API takes OAuth user credentials only, no service accounts: an
OAuth client of type "Desktop app" in Google Cloud project `crspulseapp` (AdMob API enabled,
consent screen *In production* so the refresh token doesn't expire after 7 days as it does in
Testing), connected with `node scripts/admob-setup.mjs <client_secret.json>`, which stores
`ADMOB_CLIENT_ID`, `ADMOB_CLIENT_SECRET`, `ADMOB_REFRESH_TOKEN` and `ADMOB_PUBLISHER_ID`. If
AdMob fails, the PostHog half still renders. (A third view, **Rewarded ad**, was removed with the
Settings offer on 2026-11-14.)

**Dashboard pages (as of 2026-12-20; all client JS lives in `api/ops.mjs`, no backticks, `${` or backslashes inside
its template literals, so check with a `new Function(...)` parse before deploying).** Dashboard, App usage,
**Users**, Revenue (AdMob; the Network report is in **CAD**, so label sums "CA$", not US$), Subscriptions
(RevenueCat), **Push notifications** (formerly "Worker"), **Expenses**, Community (Dashboard, Timelines). The header
has a USD/CAD switch (CAD default), a notifications bell (activity alerts: active users ±10%, installs ±20%, new or
ended subscriptions; "seen" is per browser in localStorage) and Sign out (with a confirm dialog). Every plain
`<table>` and the Timelines and Users list headers sort ascending and descending (`tableSort`, `thS`; the
Timelines sort runs on the worker through `sort=<name|program|progress|updated|status>&dir=asc|desc`).
- **Users (`api/ops-users.mjs`, `#users`):** anonymous installs from PostHog under a made-up name derived from the
  random analytics ID (`anonName`), never a push token, IP or city (country only). A world map (SVG paths in
  `api/_worldmap.mjs`, simplified from @svg-maps/world, CC BY 4.0; served by `?map=1`), a table with Plan (Paid or
  Free), Community (Shared), days, events, **estimated ad earnings** (average AdMob earnings per loaded ad for each
  format, from the last 7 days, times that install's `ad_shown` counts; an estimate, AdMob has no per-user figures),
  installed and last seen, pagination (25 a page) and filters (platform, paid/free, installed or last seen, date
  range). The list covers the 1,000 most recently active installs of the last 180 days. An install view shows a
  Plan card, device, app versions, ads and earnings, purchases, settings and progress, community, activity by day,
  events, screens, sessions and a 300-event timeline (only route names and enum-like properties, no inputs).
  **Never join an install to a push token, a RevenueCat ID or a shared timeline's alias:** the privacy policy
  promises they stay separate. **Paid** = a successful purchase or restore event, or any event with
  `pro_active = true`; it undercounts installs that bought on a build that sent no purchase events (RevenueCat is
  the real count; on 2026-12-20 it showed 2 active subscriptions).
- **1.0.22 on the dashboard (2026-12-29, `0a44e8a`):** a `details` query in `ops-stats.mjs` breaks custom events down by their
  enum properties (ads by place, pushes by type, draws, calculators, onboarding, update check, plans, Pro page source); Users
  shows the plan bought; view alerts are told apart from shared-timeline pushes by their "Reached N views" label, so keep that
  label in `flushViewMilestones`. Worker `be40057b` (previous `66679052`) adds `subscribers.views` and total timeline `views`.
- **Expenses (`EXPENSES` array in `api/ops.mjs`):** Apple Developer Program C$132.09 (C$119 + tax, paid 2026-06-26,
  auto-renew on, order W1415137420), Google Play registration US$25 (2026-06-09, one-time), crspulse.com US$11.17 +
  tax a year at Cloudflare (expires 2027-06-19; **auto-renew was OFF** on 2026-12-20, turn it on in Cloudflare →
  Domain Registration). Amounts come from the receipts in Gmail.

**AdSense on the website (review requested 2026-10-02).** crspulse.com was added, verified by
meta tag and submitted for review that day, and the AdSense site status is "Getting ready". A
Google CMP consent message with three choices (consent / do not consent / manage options) was
created for EEA/UK/CH visitors at the same time. The site carries a
`google-adsense-account` meta tag and an `ads.txt` for `ca-pub-4874088724567128`, the same
publisher account as the app's AdMob (`ADSENSE_CLIENT`/`ADMOB_PUB` in `web/build.mjs`).
developer.yxe@gmail.com has a separate AdMob-only AdSense login (`pub-5258670698032581`). Signing
it up for AdSense on 2026-10-02 did not enable websites, so don't point the site at it. **No ad script loads
yet.** Add `adsbygoogle.js` and the ad units only after approval, and reserve each slot's height
so CLS stays near 0. Keep the consent message on (AdSense → Privacy & messaging), because the
privacy policy's "Google AdSense (website ads)" section promises it.

**PostHog stores each event's IP address and GeoIP city/region** — the project's "Discard client IP data" setting (`anonymize_ips`) is off. `docs/PRIVACY_POLICY.md` (also served at `crspulse.com/privacy`) discloses exactly that, and the App Store label declares Coarse Location for Analytics. If you turn the setting on, update the policy's PostHog section to match. When reading the data, exclude bots: Google Play pre-launch devices (Android, `OnePlus8Pro`, Google IP ranges) and Apple App Review (Cupertino iPhone, and an iPad) show up within an hour of each upload or review.
- `adsService.ts` — Initializes Google Mobile Ads at boot (`initAds()` from `RootNavigator`; iOS requests App Tracking Transparency first). `AdBanner` renders in the Draws list after every 4th row and the Notifications list after every 5th, for all users, and self-hides on ad no-fill; `takeAppOpenAdTurn()` counts cold launches and returns true on every 2nd, and `showAppOpenAd()` then holds the splash for one **app open** ad (the only format Google permits on a launch screen — a banner over the splash is a policy violation), capped at 4s to load (3s until 2026-11-30) and 60s displayed, then `RootNavigator` hides the splash and runs `initAds()` (ATT prompt, which needs the app 'active'). A request still in flight at the 4s cap keeps running: if it loads, the ad is held and shown on the user's next return from the background (not `inactive` → `active`, which the ATT dialog causes), at most once and only within 4 hours, because AdMob counts it as matched either way; `__DEV__` uses Google test ad units. Every 3rd Community timeline someone else shared shows an interstitial (`countCommunityView`; the count is saved across restarts and `prepareCommunityAd()` loads the ad when the feed opens; until 2026-12 it was every 6th, per app run). A brand-new AdMob app returns no-fill for hours–days, so empty ad slots are expected at first.

### Community timelines (live from 1.0.19)

Dev builds show Timeline with two tabs, **My timeline** and **Community**
(`features/timeline/components/CommunityTab.tsx`). **`COMMUNITY_LIVE = true` from 1.0.19**
(2026-11-18, bumped in the same commit so an OTA from main can never switch it on for 1.0.18
installs; 1.0.17 and 1.0.18 ship without it): `communityVisible()` in `features/community/model.ts` is
`COMMUNITY_LIVE || __DEV__`, and gates the tabs, the Share card and the feed. The waitlist
("I'm interested", `community_interest`) is now unreachable. **Before the 1.0.19 store build goes to
review, update the store forms** listed in `docs/PLAY_STORE_LISTING.md` ("When Community goes live"):
Play Data safety, the App Store privacy label, and the user-content age-rating answers. The design is "2 · Cards", chosen 2026-11-15 from the design canvas
https://claude.ai/artifact/NCoEvLxpQkU6rCT288xtbe (six layout options plus the earlier concepts).
**My timeline** starts with the user's "You" card (`MyShareCard`: a light accent tint, current step
and day, and a full-width "Share with community" button, "Edit" once shared). **Community** is a paged
`FlatList` (20 per page, pull to refresh) under one row of filter chips that open bottom sheets
(`FilterSheet`): My month (your program + AOR month), Program, AOR month, Stage, and Sort (recently
updated, longest waiting, furthest along). There is no "N people sharing" count. The feed starts on the
user's shared program, except "Other", which shows all. Each person is a white card (`PersonCard`, design J, 2026-12-28:
a stage-tinted day tile, latest step, program · AOR month (the name only on the opened timeline, since 2026-12-29), then their waits (`stageWaits`) on a day 0-200 scale
shared by every card, avatar at their day, longest wait picked out; past day 200 sits at the end). There is no
day ruler above the cards (removed the same day). The list reads through
`fetchCommunityPage(filters, cursor)` in `features/community/communityApi.ts`, shaped like the planned
`GET /community?program=&aor=&stage=&sort=&cursor=&limit=` route (use a keyset cursor on
`(updated_at, id)`); today it pages through `SAMPLE_TIMELINES` (8 hand-written + 72 seeded, all made
up). Tapping a card pushes the `CommunityTimeline` stack screen: profile card with a stage-tinted
"Day N" tile and days to a typical decision, each step as the same row as My
timeline (`MilestoneRow`: month, or the gap when there is none, under the title; day count on the right), "Compared with you", and Report (Edit sharing on your own).
Share my timeline (`ShareTimelineModal`, redesigned 2026-11-18) has a "Your profile" card (display name
and avatar, both random on the first share, with Change avatar / Shuffle both), a Program card (CEC by default, or pre-filled
from the tracked application) and a one-line note on what is shared. No card preview, no months switch.

**Privacy by construction:** a shared timeline holds only milestone types and day offsets from the
first step, the AOR month (always, decided 2026-11-15, so "My month" can find people; month only,
never the day, `sharedAorMonth`), plus every step's month/year, always shared since 2026-11-18 (the "Show month and year" switch was removed; a stored `showMonths` is ignored) (`toSharedSteps`). Exact dates are shared unless the owner ticks
Hide exact dates (unticked for new shares, ticked for earlier ones; `showDates`), and a dated row reads like My timeline ("N days ago").
Notes, custom milestones and future-dated steps are never included; tests in `__tests__/features/communityModel.test.ts` check
it. Your card is rebuilt from the live timeline, so it always shows where you have reached.

**View counts (built 2026-12-28; migration and worker live the same day, version `59a30168` from `19a0e94`,
previous `f5f3ac80`; app, policy and dashboard still on the branch):** opening someone else's timeline sends `POST /community/:id/view` once per
device (`recordTimelineView`; the list of ids stays on the phone, `COMMUNITY_VIEWED`), the worker adds one to
`community_timelines.views`, the owner's card shows "Seen by N people" (`GET /community/me`), everyone sees it on the timeline's page, not the feed card, from 10 up
(`VIEWS_SHOWN_AT`, enforced by the worker) and the dashboard has a sortable
Views column. Never store or log who viewed. **Release order:** D1 migration `0005_community_views.sql`, then the worker, then
the policy and dashboard (merge to main), then the app: a view sent to an older worker gets a 404 and is lost.

**View alerts (built 2026-12-28; migration and worker live 2026-12-29 UTC, version `24e25375` from `da4bc46`, previous
`59a30168`; app and policy still on the branch):** "50 people saw your timeline" to the owner at 10, 25, 50, 100, 200, 500,
1,000, 2,000, then every 1,000 (`flushViewMilestones`, hourly, never 22:00-08:00, only the highest when several passed). The
fourth Settings alert `views` (KV metadata `v`; on by default for anyone with an alert on). `PUT /community/me` with
`X-View-Alerts: 1` stores the push token in `community_timelines.push_token`; any PUT without it, `/revoke` or Stop sharing
clears it. Never return that column from any route, dashboard included. The policy must be live before
the app release.

**COPR on the wire:** builds without the COPR type crash on an unknown step, so the worker returns `COPR`
only to requests with `?copr=1` and sends it as `Final Decision` to everyone else. Any new milestone type
needs the same guard, and the worker deployed (it rejects unknown types on `PUT`) before the app shares it.

**Server (live 2026-11-18):** the push worker's `/community` routes on D1 `crs-pulse-community`
(see `workers/push/src/community.ts`); `SAMPLE_TIMELINES` is only the fallback when no
`EXPO_PUBLIC_PUSH_URL` is set. Tested end to end on 2026-11-18 on iOS and Android (feed, filters,
paging, report: 3 reports hide, and the admin.crspulse.com sidebar shows a red count of timelines with open
reports, which replaced the per-report email on 2026-11-18; block, share/edit/stop, offline catch-up
on the next launch, dark mode, French).

### Monetisation: ads + Pro subscription (from 1.0.20)

**1.0.21 (2026-12-21): Pro is paid-only; processing-times alerts are free; new installs get red dots.** Merged to `main`
(`b6008dd`, branch `release/1.0.21`, tag `ios-build-1.0.21`, GitHub run 50854739559). iOS **build 80** (EAS submission
`4d9adc3f`, from `b6008dd`) was uploaded to TestFlight on 2026-12-21 at 17:19 UTC and opened on the developer's iPhone (all
working); Apple's only note was ITMS-90725 (built with the iOS 26 SDK; from April 2027 uploads need the iOS 27 SDK / Xcode 27).
**TestFlight also holds build 79, a 1.0.21-labelled throwaway** (launch-restart test on channel `ota-test`, no 1.0.21 code):
never attach it. **Not yet submitted to App Review;** draft What's New, review notes and description edits (en + fr-CA, `[REVIEW]`)
are in `mobile/store/app-store-metadata.md`. No Android 1.0.21 build exists (Android has no Pro). OTAs from `main` now reach
only 1.0.21 installs; 1.0.20 installs need a checkout of 1.0.20.
- **No free week:** no in-app trial, no free-week sheets (`ProNotice`, `ProEnded`, `ProSheet`), no Settings start card, no
  `trialEnds` / `startTrial` in `proStore`; `isProOn` = subscribed (or a build that can't sell Pro) and `isProAdFree` = subscribed.
  Ads show for everyone else; AOR-month alerts and look changes are locked. The app sends `proGate` only for subscribers, so
  the worker never limits anyone; no worker change. Installs mid-week on 1.0.20 lose the rest of it on update (124 iOS installs
  were in their week on 2026-12-21). `PRO_TRIAL_START` is a stale key. Website FAQ, privacy policy and Terms were updated
  (effective December 21, 2026) and are live; the App Store and Play descriptions and review notes still need the free-week text
  removed in the consoles.
- **Processing-times alerts are free** (Settings, and a switch on the Processing Times page). `pro_locked` no longer has `times`.
- **Red dots on a new install** (onboarding not done): Draws tab, bell, Profile tab, the menu's Check Processing Times row and
  hamburger, and the Home "Calculate your score" / "Track your application" cards (`homeDotsStore`). Existing installs get none.
  Community's Timeline dot stays quiet on a fresh install.
- **Tested 2026-12-21** in the iOS simulator with seeded 1.0.20 data (upgrade kept everything), a faked paid state, dark mode and
  French, and on the developer's iPhone. Not tested: a real purchase on build 80's sandbox flow, push alerts (the simulator can't
  register), Android. A local device build for testing: `expo prebuild`, bundle id `com.crspulse.app.localtest`, push entitlement
  removed, `vtool -set-build-version ios 15.1 26.0 -replace` on the main binary, re-sign with the dev certificate, install with
  `xcrun devicectl device install app`; it installs beside the real app and Pro purchases don't work in it.

**Free timeline digest + new onboarding (built 2026-12-27 on branch `feature/onboarding-timeline-digest`; app not merged or
released; worker live 2026-12-28 UTC as version `80f6b6ee`, deployed from the branch at `f892b59`, previous `8d0bc67c`; now `24e25375`, from `da4bc46`).** The Settings alert "Same AOR month" (Pro) became **Shared timelines**, free: a digest of every first share, sent by
`flushTimelineDigest` on the first cron tick of each hour, never 22:00-08:00 on the device's clock (the 08:00 one covers the night).
The app registers `{ draws, times, timelines, utcOffset }` (KV metadata `c`, `z`); builds that send `aorMonth` keep the old
AOR-month digest. Until the branch is merged, a worker deploy from `main` would remove the digest. The policy and Terms go
live when the branch reaches main. Onboarding is `WelcomeSlide` + `AlertsSlide`. The Settings "App updates" card and
its `update_check` event were removed (2026-12-27): the launch check applies updates, and a download that misses the 4 s cap applies on
the next cold start. Native ads were added at the top
of Processing Times and the Document Checklists list (`<AdBanner reserve />` holds the card's height so a late ad can't shift rows) and at
the bottom of the CRS, FSW, BC PNP and SINP calculators. Every switch to Analytics' Your Plan tab
shows an interstitial if one is loaded (`showPlanAd`, `ad_shown` `placement: plan`, same unit as Community); Reset Everything shows one too, after the wipe and before the success message (`showResetAd`, `placement: reset`); keep the Draws tab free of them, since
AdMob allows at most one interstitial per two user actions. **Pro is now only "no ads"**: appearance is free for everyone,
`isProOn`, `ProBadge` and the `pro_locked` event are gone. The paywall is the always-dark "Ads OFF" switch page (2026-12-28, design G),
with Lifetime first and preselected. **Lifetime (one-time purchase):** the paywall shows the `default`
offering's `$rc_lifetime` package. Set up 2026-12-27: App Store Connect non-consumable `crspulse_pro_lifetime` (Apple ID 6852971288, CA$29.99 with Canada
as the base country; Apple makes that US$22.99 and sets every other country from it, en + fr-CA, Family Sharing off, **draft: must be submitted with the next app version**), attached in RevenueCat to `pro`. No Play
product. 1.0.21 and older ignore the package. **1.0.21 (iOS) is live** (seen 2026-12-27), so this branch ships as 1.0.22; a Pro entitlement with no end date is shown as Lifetime. **Build 80 has none of this.** Not tested: a real
push, Android. French unreviewed.

**Pro (built 2026-11-18, postponed, restored 2026-11-30 for 1.0.20, iOS first):** a RevenueCat
subscription (`react-native-purchases` v11) with one entitlement, `pro`, monthly and yearly
(`crspulse_pro_monthly` / `_yearly`). **One rule for existing and new users:** 7 days free starting the day
after the first launch of a Pro build, with no free access on that first day (Home shows
`ProStartsTomorrow`) (`PRO_TRIAL_START` holds the next local
midnight, kept on Reset All Data; earlier installs keep their stored start, except one saved today by the old rule,
which moves to tomorrow (a new install's first session runs the store build's code until a 1.0.21 build); the worker's `g` is register + 24 h), with **no ads** during them. After that,
processing-time alerts, AOR-month alerts and *changing* the appearance need Pro, and ads return; a look
already chosen stays applied. A one-time notice (`ProNotice`, on Home) says when the week ends. **Where Pro
can't be bought** (no RevenueCat key: Android today) nothing locks, ads stay, no Pro UI shows and the trial
clock doesn't start: `isProOn` (features) and `isProAdFree` (ads) in `src/store/proStore.ts`. **Worker:**
only a `/register` carrying `proGate: 1` gets a trial start (`g`) and can be limited, so 1.0.19 and Android
tokens are never cut off; `x` is the paid-until time from RevenueCat (`REVENUECAT_SECRET`), kept if a
lookup fails. Analytics records the paywall and purchase outcomes (since 2026-12-05; revenue still comes from RevenueCat). Before publishing that, the privacy policy must be live; the App Store privacy label already declares Purchase History for App Functionality and Analytics (published 2026-12-05, not linked, no tracking).
The App Store's one-week introductory offers on both products were deleted on 2026-11-30 (the app gives the week).
Checked 2026-11-30: none of the 310 KV tokens carries a trial start (`g`), so no old test clock can cut anyone off
(recheck if another Pro-aware worker is deployed before release). RevenueCat checked 2026-11-30 (project IRCC Tracker): `default` offering has `$rc_monthly` and `$rc_annual`
with both App Store products, entitlement `pro` exists, the In-App Purchase key shows valid credentials and the
iOS public key matches eas.json. No App Store Connect API key is uploaded (products show "Could not check") and
no Apple server notification has arrived. The worker's secret value is untested until a sandbox purchase.
**Release progress (2026-12-01):** iOS build 78 (1.0.20) is in TestFlight; a sandbox purchase and restore worked
on a device, and the plan survived a reinstall. Worker deployed (version `4a2f381e`; `/register` honours `proGate`). Website
FAQ, terms and privacy text pushed to main (`9f978bc`). App Store privacy label has Purchases (App Functionality, not
linked, no tracking). The 1.0.20 version exists in App Store Connect (build 78 attached, manual release, What's New en and
fr-CA, Pro review notes, terms and privacy links at the end of both descriptions). **Still open:** a paywall screenshot for
each subscription's review information, add both subscriptions to the version, then Add for Review; French copy review; the free week's end and the post-trial lock were not tested.
**Done 2026-12-05:** the developer bought a real monthly plan on the live app, and an older token marked paid shows
the worker can read RevenueCat. OTAs for
1.0.19 must come from branch `release/1.0.19`.

**Pro screens redesigned 2026-12-05** (published over the air the same day; seen only in an iOS simulator dev build with sample prices, not on a device or in French): the free-week notice and a new one-time end-of-week sheet (`ProEnded`) share `ProSheet`, Profile has `GoProCard`, and the paywall shows plans above the benefits.

**First 1.0.20 update (2026-12-05):** group `5dc79d14` (from `1cf9e24`, runtime 1.0.20): the new analytics
events, the redesigned free-week sheet, end-of-week sheet, Go Pro card and paywall. The privacy policy and App
Store label were updated first. Checked that the bundle carries the real iOS RevenueCat key (`ota-update.js`
doesn't check it). Published without a device test; the first sign it arrived is `onboarding_completed` or
`calculator_used` events from 1.0.20 installs.

**Second 1.0.20 update (2026-12-05):** group `67b62380` (from `9d45e5a`): only the in-app FAQ answer `faq.a8`
(en and fr), which still said there was no subscription. Published without a device test.

**Rewarded ad in Settings ("3 days without ads"): removed 2026-11-14.** It shipped in the fourth
and fifth 1.0.15 updates and natively in 1.0.16 (iOS build 69, Android versionCode 33). One user
watched it (CA$0.0165, eCPM ~CA$16.50) before the user decided to drop it. The card,
`showRewardedAd()`, the rewarded unit IDs (eas.json) and the dashboard view are gone. `adFreeStore`
and the `isAdFree` checks in `AdBanner`/`RootNavigator` stay so a period already earned runs out;
they can be deleted once no install can hold one. The AdMob rewarded ad units
(`…/6970259027` Android, `…/6192218187` iOS) still exist in AdMob, unused. If it ever comes back:
**AdMob's rewarded-ad policy forbids a plain "watch to support us" button**; there must be a real
in-app reward, stated before the ad, and declining must cost nothing.

**Until 1.0.20 the app had no in-app purchase** (see Pro above). The analytics "Your Plan" tab stays free. `react-native-iap` was removed on 2026-09-08 because Google Play began rejecting uploads that bundle Play Billing < 8.0.0, and react-native-iap 12.x pins 7.0.0. Moving to a Billing-8 release (14.0.0+) would have required `react-native-nitro-modules`, Kotlin 2.1 and compileSdk 36 — an Expo SDK upgrade — so with the purchase never having been sold (Android had 0 installs, and the product was Play-only so it never loaded on iOS) the purchase path was dropped instead.

Removed with it: `premiumStore`, `iapService`, the `paywall` feature, `UpgradeBanner`, the header PRO badge, and the locked "Your Plan" preview. Ads never gated on entitlement — `AdBanner` checks `MONETIZATION_ENABLED` and ad availability only — so ad behaviour is unchanged. **Do not reintroduce `react-native-iap` without first checking the Play Billing minimum**, which Google raises periodically.

**Yearly price cut (App Store, Canada and the US only, from 2026-12-30):** CA$24.99 → CA$19.99 and US$19.99 →
US$15.99, set 2026-12-28; existing subscribers there renew at the lower price. Every other country is unchanged (Google Play got the same two prices on 2026-12-29). The paywall shows
"20% OFF" from `YEARLY_CUT` in `features/pro/plans.ts` (per currency, only while the store charges exactly
the new price), else "SAVE n%" against 12 monthly payments. Remove the entry once the cut is old news. Simulators show
sample Canadian prices (`SAMPLE` in `ProScreen.tsx`), not the store's.

**1.0.22 (bumped 2026-12-28 on `feature/onboarding-timeline-digest`, tag `ios-build-1.0.22`):** everything on that branch,
after an independent pre-release test. Worker live 2026-12-29 UTC as `66679052` (from `de6cac6`, previous `24e25375`): Expo
requests are retried and view alerts read "50 people saw your timeline 🎉". **Before releasing the app:** open the build on
a device, buy Lifetime with a sandbox account (it must show CA$29.99), merge the branch to main so the policy, Terms and
dashboard are live, and submit `crspulse_pro_lifetime` with the version. Store text is in
`mobile/store/app-store-metadata.md`. iOS **build 81** (from tag
`ios-build-1.0.22`) is in TestFlight but **predates two later changes, so don't submit it**: Home opens by itself after alerts
are turned on in onboarding, and Reset All Data keeps the alert choices and push registration (its message says so). Its
replacement is **build 82**, tag `ios-build-1.0.22-b2` (GitHub run 52593369034, from `17b2528`), uploaded to TestFlight on 2026-12-29. Build 82 and Android 39 both lack the later Community card restyle (DrawCard's frame, left edge in the stage colour). **Android Pro ships with 1.0.22** (`feature/android-pro` was merged into this branch in `c8b686c`; the website text no longer says
"Android has no Pro yet", so main must not get it before the Android release). Set up 2026-12-29: Play one-time product
`crspulse_pro_lifetime` (purchase option `lifetime`, CA$29.99, US$20.99 by Google's conversion, against US$22.99 on the App Store), imported
in RevenueCat as non-consumable, attached to `pro` and to `$rc_lifetime`; Play yearly cut to CA$19.99 / US$15.99, other
countries unchanged. The "20% OFF" badge is iOS only, since nobody on Android was ever charged the old price. Android store
build: versionCode **39** (EAS `3606c38c`, from `c8b686c`), sent to Alpha with the `alpha` submit profile and in Google's review from 2026-12-29. **A Monthly test purchase worked
on 39 from Alpha on the developer's S23 on 2026-12-29 (RevenueCat shows it renewing 5 times and expiring about 40 minutes later, which is how Play test
subscriptions behave; ads and the crown then came back correctly). It was first recorded here as Lifetime, wrongly.** **Lifetime was then bought on 41 on the S23 the same night: RevenueCat shows
`crspulse_pro_lifetime` active with unlimited duration, and the crown and ads went away.** Yearly and restore are untested on Android. Builds from `09be536`: iOS **83** (tag `ios-build-1.0.22-b3`, in TestFlight) and Android **40**
(EAS `5164f707`, never submitted), both replaced by the final pair from `1f04be9`: iOS tag `ios-build-1.0.22-b4` (expected build 84) and
Android **41** (EAS `f75f0fe7`, for Alpha). **iOS 1.0.22 build 84 was opened on the developer's iPhone and submitted for review with
Pro Lifetime on 2026-12-29, AUTOMATIC release, no phased release**, with new What's New, description, 10 screenshots and preview video.  Android 41 was uploaded to Alpha the same night, then **submitted to Production on 2026-12-29** (full rollout,
all targeted countries, notes in en-GB, fr-CA, fr-FR) with the Data safety form (Purchase history added); managed publishing is off, so it goes live on
approval. The branch was merged to main the same day (`f285007`), so the policy, Terms and FAQ are live.
`eas build --profile device-test --platform android` makes
an APK with Google's test ads and no analytics (one is on the developer's Galaxy S23, sideloaded).

### Testing

Tests live in `mobile/__tests__/` mirroring the `src/` structure (components, hooks, services, utils). Expo modules, AsyncStorage, NetInfo, Reanimated, and LinearGradient are all pre-mocked in Jest setup. When testing store logic, reset Zustand state between tests.
