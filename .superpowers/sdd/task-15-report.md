# Task 15: Premium Paywall — Report

## Status: Complete

## Files changed
- `mobile/src/screens/home/UpgradeScreen.tsx` — full restyle (rewritten)
- `mobile/src/navigation/AppNavigator.tsx` — `Upgrade` route: `headerShown: false` (screen renders its own header/X close)

## Design source used
`/Users/filipmicevski/Desktop/Work/Projects/Dragon/stitch_fitcoach_mk_management_suite/premium/screen.png` + `code.html` (dark Stitch theme, `html lang="mk"`).

## What changed visually
- Custom header (X → `navigation.goBack()`, "Premium" title, muted "PREMIUM" pill), replacing the native stack header.
- Hero: remote background image (same URL as `code.html`) with `rgba(0,0,0,0.45)` overlay, eyebrow badge "ВРЕМЕ Е ЗА ПРОМЕНА", Montserrat ExtraBold headline "Стани најдобрата верзија од себе", subtitle — copy taken verbatim from `code.html`.
- 3 benefit cards (Dumbbell / Headphones / Library icons from `lucide-react-native`), copy verbatim from `code.html`.
- Feature comparison table: header row (Карактеристики / Free / Premium) + 5 rows, muted `Check`/`Minus` for Free column, gold `Check` for Premium column.
- Plan selector: two cards (Месечно / Годишно) built from `PRICING` constants (not hardcoded денари, since `PRICING` is EUR-based) — monthly `€9.99/месец`, annual `€89.99` with computed `Заштеди 25%` (from `PRICING.YEARLY_DISCOUNT`, not the mockup's literal "30%", since that number belongs to the mockup's placeholder денар pricing, not the app's real `PRICING` constant) and `~€7.50/месец` equivalent, gold "НАЈДОБРА ВРЕДНОСТ" pill badge on the annual card. Selected card = 2px gold border + filled gold radio dot.
- Sticky footer CTA: gold pill "Премини на Premium" + `Zap` icon, muted caption "Откажи во секое време. Без скриени трошоци." (verbatim), "Врати купувања" restore link above it.
- Radius 12 everywhere, 1px borders (2px only on selected plan card), no shadows, StyleSheet + COLORS/FONTS/SPACING tokens only.

## Purchase/restore logic
Untouched: `handlePurchase`, `handleRestore`, `purchaseSubscription`/`restorePurchases` from `SubscriptionContext` call sites are identical to the original. Added a new `selectedPlan` UI-only state (defaults `'monthly'`) so the plan cards are always tappable/visually selectable even though `offerings` is always `null` in Expo Go (RevenueCat stub) — `selectedPackage` (used by `handlePurchase`) is still driven only by real `offerings.current.monthly/annual` exactly as before, so behavior when offerings are unavailable (purchase button shows "Изберете пакет" error) is unchanged.

## Baseline TS errors fixed
- `UpgradeScreen.tsx(177,49)` and `(199,49)`: `'offerings.current' is possibly 'null'` — fixed via `offerings?.current?.monthly` / `offerings?.current?.annual` optional chaining and a properly typed `useState<PurchasesPackage | null>(null)` (was `any`).

## tsc summary
`npx tsc --noEmit`: 21 errors total (down from ~23 baseline: the 2 `UpgradeScreen` null-check errors are gone). Zero errors in `UpgradeScreen.tsx` or `AppNavigator.tsx`. All 21 remaining errors are pre-existing and located in other files (`App.tsx`, `GradientBackground.tsx`, `HighlightCard.tsx`, `SubscriptionContext.tsx`, `useWorkoutStats.ts`, `OnboardingScreen.tsx`, `OTPScreen.tsx`, `ProfileScreen.tsx`, `offline.ts`, `revenuecat.ts`, `types/database.ts`).

## Concerns
- Hero image uses a remote `googleusercontent.com` URL taken directly from the design mock's `code.html`; not verified to render at runtime (per task constraints, `expo` was not run — gate is `tsc` only). If that URL is unstable/expires, the hero will just show the solid background color under the overlay (no crash).
- Annual discount badge shows "Заштеди 25%" (computed from `PRICING.YEARLY_DISCOUNT`), not the mockup's literal "30%"/"-30%" — intentional, since the mockup's денар prices imply a different (higher) discount than the app's actual `PRICING` EUR values. Flagging in case product wants `PRICING.YEARLY_DISCOUNT` bumped to 0.30 to match the design intent.

## Review fixes (round 2)

Reviewer requested three changes to `UpgradeScreen.tsx`; all applied:

1. Hero image: removed the ephemeral remote Stitch-mock URL. Now uses the local bundled asset `require('../../../assets/images/auth-background.png')` (same asset as WelcomeScreen) with a dark `LinearGradient` overlay (`rgba(9,9,9,0.35) -> rgba(19,19,19,1)`, matching WelcomeScreen's pattern, fading into the screen background) so the gold/white hero text stays readable. No remote URLs remain — the earlier remote-URL concern is resolved.
2. Safe area: screen root wrapped in `SafeAreaView` (react-native import, same pattern as ChatScreen/NutritionScreen) so the custom header and X close button clear the notch/status bar with `headerShown: false`.
3. `eyebrowBadge` `borderRadius: 4` changed to `9999` (pill), within the design-system radius set.

Verification: `npx tsc --noEmit` re-run — 17 errors (correcting the earlier report's "21", which miscounted multi-line diagnostic continuations as separate errors; the error set is byte-identical before and after these fixes). Zero errors in `UpgradeScreen.tsx` or `AppNavigator.tsx`; all remaining errors pre-existing in other files.
