# Task 16 Report: Profile Screen Restyle + Hardcoded-Color Sweep

## Status: Complete

## Files changed
- `mobile/src/screens/profile/ProfileScreen.tsx` — full rewrite
- `mobile/src/components/ui/ActivityCard.tsx` — hardcoded colors → COLORS tokens
- `mobile/src/components/ui/ScreenErrorBoundary.tsx` — hardcoded colors → COLORS tokens
- `mobile/src/components/ui/HighlightCard.tsx` — hardcoded colors → COLORS tokens
- `mobile/src/components/ui/CircleIconButton.tsx` — hardcoded colors → COLORS tokens
- `mobile/src/components/common/ErrorMessage.tsx` — hardcoded colors → COLORS tokens

## ProfileScreen details

Design source: `stitch_fitcoach_mk_management_suite/_9/screen.png` + `code.html` (read directly, exact MK copy).

- Centered avatar with gold ring (`COLORS.primary` border), verified badge shown only `isPremium` (using `BadgeCheck` from lucide, since design's checkmark badge maps best to that icon — no separate "verified" concept in app beyond premium).
- Name (Montserrat/`FONTS.heading`) + muted email.
- "ПРЕМИУМ ЧЛЕН" gold pill shown only when `isPremium` (matches design's premium-only badge; free users see neither pill nor "Free" label per the reference screen, which has no free-tier state).
- **Stats row — data substitution note (per brief instruction):** No "дневна цел %" (daily goal) concept exists anywhere in the codebase — no field, table, or hook. Substituted with two real stats:
  - "ТЕКОВНА ТЕЖИНА" (current weight, kg) from `useProgress().latestEntry.weight_kg`
  - "ТРЕНИНЗИ" (total workout sessions) from `useWorkoutStats().stats.sessions`
- Menu card (`COLORS.surface`, `COLORS.border` dividers), each row icon + label + chevron:
  - **Претплата** → `navigation.navigate('Upgrade')` (existing route, confirmed in `AppNavigator.tsx`)
  - **Лични податоци** — no screen/handler exists anywhere in the codebase; rendered as a static row with no `onPress` (no dead navigation call)
  - **Поставки за приватност** — same; no screen/handler exists; static row, no `onPress`
  - **Обнови купувања** → `handleRestorePurchases`, calling `useSubscriptionContext().restorePurchases()` — same pattern `UpgradeScreen.tsx` uses (line ~142), with success/failure `Alert`
- Red **"Одјави се"** row → `signOut()` from `useAuthContext`, kept the existing `Alert.alert` confirm flow (Откажи / Одјави се destructive) already present in the old file.
- Version caption: `expo-constants` is in `package.json` (`~16.0.1`), used via `Constants.expoConfig?.version` (falls back to app.json's `1.0.0` literal if undefined).
- Removed unused imports/dead code from the old file (`Shield`, `Crown`, `RefreshCw`, `formatDate`, `Button`, `SectionHeading`, `status` from subscription context, `profile.username` fallback logic) — this cleared the baseline tsc errors in this file.

## Sweep result (Step 3)

Command: `grep -rnE "#[0-9a-fA-F]{3,8}" src --include='*.tsx' --include='*.ts' | grep -v constants.ts`

Remaining hits (all intentionally out of scope per brief):
```
src/utils/gradients.ts        — utils file, not a screen/component in the redesign scope; untouched
src/screens/auth/LoginScreen.tsx — auth screen, explicitly out of scope; untouched, still compiles
src/services/notifications.ts    — service file, not in scope; untouched
```
All in-scope hits (components/ui, components/common) were fixed:
- `ui/ActivityCard.tsx`, `ui/ScreenErrorBoundary.tsx`, `ui/HighlightCard.tsx`, `ui/CircleIconButton.tsx`, `common/ErrorMessage.tsx`

Note: `ui/ActivityCard.tsx`, `ui/HighlightCard.tsx`, `ui/CircleIconButton.tsx` are currently unused (no screen imports them) but were fixed anyway since they live in `components/ui` (in-scope directory per brief).

## tsc --noEmit summary

15 pre-existing errors remain, none in files touched by this task:
1. `App.tsx(5,1)` — unused `Platform` import
2. `App.tsx(17,7)` / `App.tsx(18,7)` — unused RevenueCat key constants
3. `src/components/common/GradientBackground.tsx(8,10)` — unused `View` import
4. `src/contexts/SubscriptionContext.tsx(12,1)` — unused `revenueCatService` import
5. `src/contexts/SubscriptionContext.tsx(113,5)` — unused `pkg` var
6. `src/hooks/useWorkoutStats.ts(7,11)` — `WorkoutLogWithWorkout` interface mismatch (pre-existing)
7. `src/hooks/useWorkoutStats.ts(51,20)` — type-cast mismatch on Supabase join shape (pre-existing)
8. `src/screens/auth/OnboardingScreen.tsx(12,3)` — unused `Image` import
9. `src/screens/auth/OTPScreen.tsx(30,11)` — missing `verifyOTP` on `AuthContextType`
10. `src/screens/auth/OTPScreen.tsx(156,39)` — style-array type overload error
11. `src/services/offline.ts(112,33)` — `Cannot find name 'queue'`
12. `src/services/revenuecat.ts(12,3)` — unused `CustomerInfo` import
13. `src/types/database.ts(224,18)` — `WeeklyPlanWithDays` interface mismatch (pre-existing)
14. `src/types/database.ts(228,18)` — `WorkoutDayWithWorkout` interface mismatch (pre-existing)

`ProfileScreen.tsx` itself produces zero errors.

## Concerns
- "Лични податоци" and "Поставки за приватност" rows are inert (no navigation) since no corresponding screens/handlers exist in the codebase — flagged rather than inventing dead routes.
- `useWorkoutStats.ts` pre-existing type errors (items 6–7 above) are unrelated to this task; left untouched per brief scope (hook, not a screen/component).

## Fix note (reviewer feedback, post-approval)

ProfileScreen avatar now follows the HomeScreen.tsx pattern: when `profile.avatar_url` exists it renders `<Image source={{ uri: profile.avatar_url }} style={styles.avatarImage} />` inside the gold ring; otherwise it falls back to the initials circle as before. Added `Image` to the react-native import and an `avatarImage` style (100% width/height, borderRadius 999). No other changes.

Re-ran `npx tsc --noEmit`: 15 error lines, identical to the pre-fix baseline (the same 15 pre-existing errors across App.tsx, GradientBackground, SubscriptionContext, useWorkoutStats, Onboarding/OTP auth screens, offline.ts, revenuecat.ts, database.ts). Zero new errors; zero errors in ProfileScreen.tsx.
