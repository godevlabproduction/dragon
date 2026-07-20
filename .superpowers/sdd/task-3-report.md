# Task 3 Report: Remaining shared components + BottomBar

## What was implemented

- Restyled `BottomBar.tsx` to use `COLORS.primary`/`COLORS.textMuted` for active/inactive states, `COLORS.background`/`COLORS.border` for the safe area, replaced the thin `activeBar` underline with a rounded `COLORS.surfaceHigh` container (radius 12, paddingHorizontal 16, paddingVertical 6) behind the focused icon+label, updated labels (`Home` → 'Почетна', `Progress` → 'Напредок'), and switched the label font to `FONTS.bodyMedium` at size 12.
- Updated `MainNavigator.tsx` tab bar labels to match: 'Дома' → 'Почетна', 'Прогресија' → 'Напредок'.
- Restyled every remaining shared component listed in the brief (both `ui/` and `common/` MetricCard variants) to use `COLORS`/`FONTS` tokens exclusively: `StatCard`, `MetricCard` (ui), `MetricCard` (common), `SearchBar`, `ChipTabs`, `ExerciseCard`, `ScreenContainer`, `PaywallBanner`, `Avatar`, `Divider`, `CircularProgress`.
  - Containers: `COLORS.surface` bg + 1px `COLORS.border`, radius 12/24 per component.
  - Key numbers (StatCard value, MetricCard value, CircularProgress percentage, Avatar initials): `FONTS.heading`, `COLORS.primary`.
  - Labels/captions: `FONTS.body`/`FONTS.bodyMedium`, `COLORS.textMuted`/`COLORS.textSecondary`.
  - ChipTabs: inactive `COLORS.surfaceHigh` bg + `COLORS.textSecondary` text; active `COLORS.primary` bg + `COLORS.onPrimary` text; pill radius kept.
  - SearchBar: `COLORS.surface` bg, `COLORS.textMuted` placeholder/icon, radius 12, dropped drop shadow.
  - CircularProgress: track color `COLORS.surfaceHigh` (was `COLORS.lightGray`), fill `COLORS.primary` (default `colors` prop now `[COLORS.primary, COLORS.primary]`, dropping the legacy `primaryDark` reference since the new palette has one gold, no gradient).
  - ScreenContainer: `COLORS.background`, horizontal padding 20 (content padding split into paddingHorizontal/paddingVertical to be explicit about the "horizontal padding 20" requirement), all state text switched to FONTS tokens.
  - Removed every drop-shadow / elevation prop (`StatCard`, `SearchBar`, `ExerciseCard` previously had `shadowColor/shadowOpacity/shadowRadius/shadowOffset/elevation` — all deleted in favor of a 1px border).
- All props APIs are unchanged (same prop names/types/defaults across every file).

## Files changed

- `mobile/src/components/navigation/BottomBar.tsx`
- `mobile/src/navigation/MainNavigator.tsx`
- `mobile/src/components/ui/StatCard.tsx`
- `mobile/src/components/ui/MetricCard.tsx`
- `mobile/src/components/common/MetricCard.tsx`
- `mobile/src/components/ui/SearchBar.tsx`
- `mobile/src/components/ui/ChipTabs.tsx`
- `mobile/src/components/ui/ExerciseCard.tsx`
- `mobile/src/components/ui/ScreenContainer.tsx`
- `mobile/src/components/common/PaywallBanner.tsx`
- `mobile/src/components/common/Avatar.tsx`
- `mobile/src/components/common/Divider.tsx`
- `mobile/src/components/common/CircularProgress.tsx`

## tsc result

`npx tsc --noEmit` from `mobile/` produced 23 errors total. All 23 are confirmed baseline errors in files I did not touch (App.tsx, GradientBackground.tsx, HighlightCard.tsx, SubscriptionContext.tsx, useWorkoutStats.ts, OnboardingScreen.tsx, OTPScreen.tsx, WelcomeScreen.tsx, ChatScreen.tsx, UpgradeScreen.tsx, ProfileScreen.tsx, ProgressScreen.tsx, WorkoutExecutionScreen.tsx, offline.ts, revenuecat.ts, database.ts).

Diffed baseline vs current file:line:code triples — current output is an exact subset of baseline (the 5 baseline errors in Button.tsx/Card.tsx/Input.tsx are absent because those were already fixed in Task 2, before this task started; I did not touch those files). Zero new errors introduced by this task's changes.

## Self-review

- All files listed in the brief were restyled, including both MetricCard variants (`ui/` and `common/`). No new files created.
- `grep -nE "#[0-9a-fA-F]{3,8}"` across all 13 touched files: no matches (no hardcoded hex remains).
- `grep -nE "shadow|elevation"` across all 13 touched files: no matches (all shadow/elevation props removed).
- Props APIs verified unchanged for every component (same prop names, types, and defaults).
- Manually confirmed BottomBar's rounded active-tab container matches the Stitch spec (surfaceHigh bg, radius 12, paddingHorizontal 16, paddingVertical 6) and MainNavigator's tabBarLabel strings match BottomBar's LABELS.

## Issues or concerns

- `CircularProgress`'s `colors` prop default changed from `[COLORS.primary, COLORS.primaryDark]` to `[COLORS.primary, COLORS.primary]` since the new dark/gold palette doesn't have a second gradient stop role and the component's actual rendering only ever reads `colors[0]` for the stroke — behavior is unchanged, this only affects the unused second array element. Flagging in case a future gradient variant is desired.
- `common/MetricCard.tsx`'s `color` prop (used previously as `color + '20'` for a semi-transparent icon-container tint) is now used as a 1px border color on the icon container instead, since arbitrary hex + alpha string concatenation isn't guaranteed to work with token-based colors and the brief calls for flat 1px borders over any tinting. Container background is now flat `COLORS.surfaceHigh`. Prop signature (`color?: string`) is unchanged.
