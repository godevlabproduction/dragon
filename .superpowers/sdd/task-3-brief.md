### Task 3: Remaining shared components + BottomBar

**Files:**
- Modify: `mobile/src/components/navigation/BottomBar.tsx`
- Modify: `mobile/src/components/ui/StatCard.tsx`, `MetricCard.tsx`, `SearchBar.tsx`, `ChipTabs.tsx`, `ExerciseCard.tsx`, `ScreenContainer.tsx`
- Modify: `mobile/src/components/common/PaywallBanner.tsx`, `Avatar.tsx`, `Divider.tsx`, `CircularProgress.tsx`
- Modify: `mobile/src/navigation/MainNavigator.tsx` (tab labels)

**Interfaces:**
- Consumes: Task 1 tokens.
- Produces: same component APIs, Stitch visuals. BottomBar labels: Почетна, Вежби, План, Напредок, Профил.

- [ ] **Step 1: Restyle BottomBar**

Replace hardcoded `#6C63FF`/light colors:

```ts
const ACTIVE_COLOR = COLORS.primary;    // #FFD700
const INACTIVE_COLOR = COLORS.textMuted;
```

- `safe`: `backgroundColor: COLORS.background`, `borderTopColor: COLORS.border`.
- Active tab per Stitch `_1/screen.png`: the focused item sits in a rounded `#2A2A2A` container — replace the thin `activeBar` with a rounded background behind the focused icon+label (`backgroundColor: COLORS.surfaceHigh, borderRadius: 12, paddingHorizontal: 16, paddingVertical: 6`).
- `LABELS`: change `Home: 'Почетна'` and `Progress: 'Напредок'` (others already match).
- Label font: `fontFamily: FONTS.bodyMedium`, size 12.
- Update the matching `tabBarLabel` options in `MainNavigator.tsx` ('Дома'→'Почетна', 'Прогресија'→'Напредок').

- [ ] **Step 2: Restyle stat/metric/list components**

For each of `StatCard`, `MetricCard` (both `ui/` and `common/` variants if both exist), `ExerciseCard`, `SearchBar`, `ChipTabs`, `PaywallBanner`, `Avatar`, `Divider`, `CircularProgress`, `ScreenContainer`: read the file, keep the API, apply tokens:
- Containers: `COLORS.surface` bg, 1px `COLORS.border`, radius 12 (24 for large summary containers).
- Key metric numbers: `fontFamily: FONTS.heading`, `color: COLORS.primary`, large size.
- Labels/captions: `fontFamily: FONTS.body`, `color: COLORS.textMuted`.
- ChipTabs: inactive chip `COLORS.surfaceHigh` bg + `COLORS.textSecondary` text; active chip `COLORS.primary` bg + `COLORS.onPrimary` text; pill radius.
- SearchBar: `COLORS.surface` bg, `COLORS.textMuted` placeholder/icon, radius 12.
- CircularProgress: track `COLORS.surfaceHigh`, fill `COLORS.primary`.
- ScreenContainer: `backgroundColor: COLORS.background`, horizontal padding 20.
- Remove all drop shadows; no hardcoded hex.

- [ ] **Step 3: Type check + visual smoke test**

Run: `npx tsc --noEmit`, then `npx expo start` — tab bar should be black with gold active tab in a dark rounded container.

---

