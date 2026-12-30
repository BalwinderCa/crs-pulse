# CRS Pulse — App Store Connect Listing (iOS)

Copy/paste into App Store Connect → your app → App Information / Version. Character
limits are noted; all fields below are within them.

---

## App Name  (max 30)
```
IRCC Tracker: Score & Draws
```
_Live until 1.0.17: `CRS Pulse - IRCC Tracker`. Chosen 2026-11-14 for 1.0.17 (27 chars); precedent on the
App Store: "IRCC Tracker: Express Entry" and "IRCC Tracker - Moose". iOS only: Play rejected "IRCC" in its
title, so Play stays "CRS Pulse: Score & Draws". Never use "Express Entry" in a name (IRCC official mark).
The home-screen name stays "CRS Pulse" until a store build changes it; inside the app, iOS shows "IRCC Tracker" from OTA `0673e0e1` (2026-11-16)._
_French (Canada) localization (29):_ `Suivi IRCC : score et tirages` [REVIEW] (was `CRS Pulse : score et tirages`)
_Both entered and saved in App Store Connect on 2026-11-15 in the new 1.0.17 version (Prepare for Submission); Apple reviews them with the 1.0.17 build. Subtitles unchanged: `CRS score & IRCC draw alerts` / `Score CRS et alertes de tirage`._
_Done 2026-11-16 in the 1.0.17 version: `ircc` dropped from Keywords (the name holds "IRCC"), `cec` added. fr-CA keywords also dropped `ircc` (now `immigration,canada,calculateur,pnp,points,ptqf,nclc,rp,résidence,permanente,sirs,eoi,tef,tcf`). What's New en: "A fresh new app icon. Plus small fixes and improvements." fr-CA: "Une toute nouvelle icône d'application. Et quelques petites corrections et améliorations."_
_Done 2026-11-16 (Apple approved the name; OTA `0673e0e1`, iOS only, Android keeps "CRS Pulse"). Was the plan (2026-11-15): only if Apple approves this name with 1.0.17, rename inside the app by OTA (header
logo, side menu, text). Decide then whether Android shows it too (Play rejected "IRCC" in its title).
The home-screen name (`app.config.js` name / CFBundleDisplayName) needs a store build, so it would follow in
the build after that._

## Subtitle  (max 30)
```
CRS score & IRCC draw alerts
```

## Promotional Text  (max 170 — editable anytime without review)
```
Track every Express Entry draw the moment it lands, calculate your CRS score, and follow your PR application from ITA to landing — all private, all on your phone.
```

## Keywords  (max 100, comma-separated, no spaces)
```
immigration,canada,calculator,pnp,score,fsw,noc,clb,pr,visa,sirs,eoi,points,bcpnp,sinp,celpip,cec
```
_Don't repeat words already in the name/subtitle (express, entry, crs, draw) — Apple indexes those separately._

## Primary Category
```
Reference
```
## Secondary Category
```
Utilities
```

## Support URL
```
https://www.crspulse.com
```
## Marketing URL (optional)
```
https://www.crspulse.com
```
## Privacy Policy URL
```
https://www.crspulse.com/privacy
```

---

## Description  (max 4000; 3,236 used)

_Rewritten 2026-11-16 for 1.0.18: product name "IRCC Tracker", "CRS Pulse" kept only as the publisher, disclaimer first, and the 7 official-source links (same as the Play en-GB listing). Live through 1.0.17: the old "CRS Pulse is the all-in-one companion…" text with no links._

```
DISCLAIMER: IRCC Tracker is an independent, unofficial app published by CRS Pulse. It does not represent any government entity and is not affiliated with, endorsed by, or sponsored by Immigration, Refugees and Citizenship Canada (IRCC), the Government of Canada or any provincial government. Official sources for its data are listed below.

IRCC Tracker is the all-in-one companion for Canadian Express Entry applicants. Calculate your score, get notified the instant a new draw is announced, and track your PR application from start to finish — completely private, with all your data stored on your device.

CALCULATE YOUR SCORE
• Comprehensive Ranking System (CRS) calculator using the official scoring formula
• Supports every accepted language test: IELTS, CELPIP, PTE Core, TEF and TCF (with CLB conversion)
• Federal Skilled Worker (FSW) 67-point eligibility grid
• BC PNP Skills Immigration Registration System (SIRS) 200-point calculator
• Saskatchewan (SINP) Expression of Interest 110-point grid

NEVER MISS A DRAW
• Live IRCC Express Entry draw results, refreshed automatically
• Push notification the moment a new draw is published
• Filter draws by category — general, PNP, French, healthcare, trades, STEM and more

DRAW INSIGHTS & ANALYTICS
• Score trends and cut-off history across recent draws
• See where you stand against the latest invitation scores
• Express Entry pool distribution and the federal Immigration Levels Plan at a glance

TRACK YOUR APPLICATION
• Milestone timeline from profile to ITA to PR confirmation
• Estimated IRCC processing times by program and application type
• Per-program document checklists with progress tracking

PRIVATE BY DESIGN
• All of your profile and application data stays on your device
• No account, no sign-up required

IRCC Tracker provides estimates only. Scores, draw data, and processing times are for informational purposes and are not a guarantee of eligibility, invitation, or outcome. Always confirm details with the official sources below before making decisions.

OFFICIAL SOURCES
The government information shown in the app comes from these public pages:
• Express Entry rounds of invitations (IRCC): https://www.canada.ca/en/immigration-refugees-citizenship/corporate/mandate/policies-operational-instructions-agreements/ministerial-instructions/express-entry-rounds.html
• Comprehensive Ranking System (CRS) criteria: https://www.canada.ca/en/immigration-refugees-citizenship/services/immigrate-canada/express-entry/check-score/crs-criteria.html
• Federal Skilled Worker Program: https://www.canada.ca/en/immigration-refugees-citizenship/services/immigrate-canada/express-entry/who-can-apply/federal-skilled-workers.html
• IRCC processing times: https://www.canada.ca/en/immigration-refugees-citizenship/services/application/check-processing-times.html
• Canada's immigration levels: https://www.canada.ca/en/immigration-refugees-citizenship/corporate/immigration-system/levels.html
• BC PNP (British Columbia): https://www.welcomebc.ca/immigrate-to-b-c/about-the-bc-provincial-nominee-program/documents
• SINP (Saskatchewan): https://www.saskatchewan.ca/residents/moving-to-saskatchewan/live-in-saskatchewan/by-immigrating/saskatchewan-immigrant-nominee-program
```

---

## What's New in This Version  (1.0.18)
```
The app now shows as "IRCC Tracker" on your home screen, to match its App Store name. Plus small fixes and improvements.
```
_fr-CA [REVIEW]:_ `L'appli s'affiche maintenant sous le nom « IRCC Tracker » sur votre écran d'accueil, comme sur l'App Store. Et quelques petites corrections et améliorations.`

---

## App Review notes (paste into "Notes" in the Submit form)
_Old (1.0.18, before any purchase existed). Use the notes under the newest version below._
```
- All user data is stored locally on-device. No login/account is required, so no demo credentials are needed.
- The app shows ads via Google AdMob (free tier) and requests App Tracking Transparency on first launch.
- There are no in-app purchases. Every feature, including the "Your Plan" analytics tab, is free; there is no purchase flow and no rewarded ad.
- 1.0.18 changes the home-screen name to "IRCC Tracker" to match the App Store name. "CRS Pulse" remains the publisher name in disclaimers and legal text.
- Live draw data is fetched from public IRCC sources for informational/estimate purposes only.
```

---

## App Privacy questionnaire — how to answer
Based on this app's actual behavior:

- **Identifiers → Device ID / Advertising identifier**: YES — collected by Google AdMob.
  - Used for: **Third-Party Advertising**, **Analytics**. Linked to user: No. Tracking: **Yes** (ATT prompt is shown).
- **Usage Data**: only if AdMob measurement is enabled — declare **Product Interaction** under Analytics/Advertising to be safe.
- **Everything else** (name, email, contacts, location, health, financial, contacts, browsing history): **NOT collected** — profile/CRS/application data never leaves the device.
- Push tokens are anonymous (no personal data); they are not tied to identity.

## Other settings
- **Age Rating**: 4+ (no objectionable content). Answer "None" to all content questions.
- **Price**: Free.
- **Encryption / Export compliance**: already declared in the binary
  (`ITSAppUsesNonExemptEncryption = false`) — App Store Connect won't ask again.
</content>
</invoke>

---

## 1.0.22 (iOS build 84, texts entered in App Store Connect 2026-12-29)

Submit the new in-app purchase `crspulse_pro_lifetime` **together with this version**. Automatic release (developer's choice, 2026-12-29). The fr-CA description has room for one short Pro sentence only (28 characters left). New screenshots (goldie, `mobile/goldie/`, demo score 530, sample Community timelines, ads off) and a 25 s preview were uploaded to the large iPhone slot; tile 10 (My Profile) was kept from the earlier set. Before submitting: the push worker and the privacy policy (merge to main) must be live, and the description must match "Description edits" under 1.0.21.

### What's New in This Version  (1.0.22)
```
• New draw cards: the CRS cutoff and invitations now stand out at a glance.
• New alert: hear when others share their timeline, at most once an hour and never at night.
• See how many people viewed your shared timeline, and get an alert when it reaches a milestone.
• One switch for all notifications.
• Themes, colours and fonts are now free for everyone.
• Pro simply removes all ads. Subscribe, or pay once for good.
• A new welcome, easier-to-read Community timelines, and better support for large text.
```
_fr-CA [REVIEW]:_
```
• Nouvelles cartes de tirage : la note minimale et les invitations ressortent d'un coup d'œil.
• Nouvelle alerte lorsque d'autres partagent leur chronologie, au plus une fois par heure et jamais la nuit.
• Voyez combien de personnes ont consulté votre chronologie partagée, avec une alerte à chaque étape importante.
• Un seul interrupteur pour toutes les notifications.
• Les thèmes, couleurs et polices sont maintenant gratuits pour tout le monde.
• Pro retire simplement toutes les publicités. Abonnez-vous, ou payez une seule fois.
• Un nouvel accueil, des chronologies de la communauté plus faciles à lire et une meilleure prise en charge des grands caractères.
```

### App Review notes (1.0.22)
```
- All user data is stored locally on-device. No login/account is required, so no demo credentials are needed.
- The app shows ads via Google AdMob and requests App Tracking Transparency on first launch.
- NEW in this version: a one-time non-consumable purchase, "Pro Lifetime" (crspulse_pro_lifetime), beside the existing subscriptions (crspulse_pro_monthly, crspulse_pro_yearly), sold with RevenueCat. Pro only removes ads; every feature is free. There is no free trial. To see it: tap the crown at the top of any main tab, or Profile tab > "Go Pro". "Restore purchases", Terms of Use and Privacy Policy are on the same screen.
- The "20% OFF" badge on the yearly plan reflects a real price cut on December 30, 2026 in Canada (CA$24.99 to CA$19.99) and the United States (US$19.99 to US$15.99).
- All alerts (new draws, processing times, shared timelines, views on your timeline) are optional, free and can be turned off in Profile > Notifications.
- Community timelines (Timeline tab > Community) are user-generated and anonymous (random display names). Each timeline has Report and Block, 3 reports hide a timeline, and reported items are reviewed by the developer.
- Live draw data is fetched from public IRCC sources for informational/estimate purposes only.
```

---

## 1.0.21 (drafted 2026-12-21, iOS build 80)

What changed for users: no free week (Pro is paid-only), processing-times alerts are free for everyone (switch also on the Processing Times page), red dots guide new installs. Never attach build 79 (test build). Manual release.

**Updated 2026-12-27:** the text below also covers the free shared-timelines digest and the new onboarding, which **build 80 does not contain**. It needs a new build from a commit that has them (and the push worker deployed first).

### What's New in This Version  (1.0.21)
```
• Processing-times alerts are now free for everyone, with a switch right on the Processing Times page.
• New alert, free for everyone: newly shared Community timelines in one digest, at most once an hour and never at night. It replaces the same-AOR-month alert that was part of Pro.
• A new welcome, with one button to turn on your alerts.
• Themes, colours and fonts are now free for everyone.
• Pro now simply removes all ads. Subscribe monthly or yearly, or pay once for good. The 7-day free week has been removed.
• New installs get red dots that point to the main features.
• Small fixes and improvements.
```
_fr-CA [REVIEW]:_
```
• Les alertes de délais de traitement sont maintenant gratuites pour tout le monde, avec un interrupteur directement sur la page Délais de traitement.
• Nouvelle alerte gratuite pour tout le monde : les nouvelles chronologies de la communauté en un seul résumé, au plus une fois par heure et jamais la nuit. Elle remplace l'alerte du même mois d'AR, qui faisait partie de Pro.
• Un nouvel accueil, avec un seul bouton pour activer vos alertes.
• Les thèmes, couleurs et polices sont maintenant gratuits pour tout le monde.
• Pro retire maintenant simplement toutes les publicités. Abonnez-vous au mois ou à l'année, ou payez une seule fois. La semaine gratuite de 7 jours a été retirée.
• Les nouvelles installations affichent des pastilles rouges qui mènent aux principales fonctions.
• Petites corrections et améliorations.
```

### Description edits (App Store Connect, en + fr-CA)
1. Search the live description for `7 days`, `free week`, `free trial`, `trial` (fr-CA: `7 jours`, `semaine gratuite`, `essai`) and delete those sentences.
2. Make sure the subscription paragraph reads like this (Apple requires the renewal terms in the description):
```
IRCC TRACKER PRO (optional)
• Removes all ads
One-time purchase, or a monthly or yearly subscription, charged to your Apple Account. Subscriptions renew automatically unless cancelled at least 24 hours before the end of the period. Manage or cancel any time in your Apple Account settings. Everything else in the app, including all alerts, themes and fonts, stays free.
```
_fr-CA [REVIEW]:_
```
IRCC TRACKER PRO (facultatif)
• Supprime toutes les publicités
Achat unique, ou abonnement mensuel ou annuel, facturé à votre compte Apple. L'abonnement se renouvelle automatiquement, sauf annulation au moins 24 heures avant la fin de la période. Gérez ou annulez à tout moment dans les réglages de votre compte Apple. Tout le reste de l'appli, y compris toutes les alertes, les thèmes et les polices, reste gratuit.
```
3. Keep the Terms of Use and Privacy Policy links at the end of both descriptions.

### App Review notes (1.0.21)
```
- All user data is stored locally on-device. No login/account is required, so no demo credentials are needed.
- The app shows ads via Google AdMob and requests App Tracking Transparency on first launch.
- Optional auto-renewing subscription "IRCC Tracker Pro" (monthly crspulse_pro_monthly, yearly crspulse_pro_yearly) or one-time non-consumable purchase (crspulse_pro_lifetime), sold with RevenueCat. Pro only removes ads; every feature is free, including appearance (theme, colour, font). There is no free trial in the app. To see it: Profile tab > "Go Pro" card > pick a plan > Continue. "Restore purchases" is on the same screen and in Settings once subscribed. Terms of Use and Privacy Policy links are on the purchase screen.
- All alerts (new draws, processing times, shared timelines) are free and need no purchase.
- Community timelines (Timeline tab > Community) are user-generated and anonymous (random display names). Each timeline has Report and Block, 3 reports hide a timeline, and reported items are reviewed by the developer.
- Live draw data is fetched from public IRCC sources for informational/estimate purposes only.
```
