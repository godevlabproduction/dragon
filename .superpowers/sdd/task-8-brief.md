### Task 8: Navigation routes + NutritionScreen

**Files:**
- Modify: `mobile/src/navigation/types.ts`
- Modify: `mobile/src/navigation/AppNavigator.tsx`
- Create: `mobile/src/screens/nutrition/NutritionScreen.tsx`

**Interfaces:**
- Consumes: `useNutrition(date)` from Task 5.
- Produces: root routes `Nutrition: undefined`, `Chat: undefined`, `ExerciseDetail: { exerciseId: string }` available app-wide.

- [ ] **Step 1: Add routes**

In `types.ts` `RootStackParamList` add:

```ts
Nutrition: undefined;
Chat: undefined;
ExerciseDetail: { exerciseId: string };
```

In `AppNavigator.tsx` register inside the authed branch:

```tsx
<Stack.Screen name="Nutrition" component={NutritionScreen} />
<Stack.Screen name="Chat" component={ChatScreen} />
<Stack.Screen name="ExerciseDetail" component={ExerciseDetailScreen} />
```

All `headerShown: false` (screens render their own dark headers — the default stack header clashes with the theme). `ExerciseDetailScreen` is created in Task 10; to keep tsc green now, create it in this task as a minimal placeholder that Task 10 fills in (dark `ScreenContainer` + back button + exercise name from route params via existing `useExercises`).

- [ ] **Step 2: Build NutritionScreen**

New file, dark themed, own header (back chevron + title "Дневник на исхрана" Montserrat bold). Content:
- **Day navigation row:** ‹ / › chevrons around a date label (default today; › disabled at today). Feeds `useNutrition(date)`.
- **Total header:** large gold Montserrat number `{totalCalories}` + caption "калории вкупно".
- **Entries list:** FlatList of entries — name (bodyMedium white), calories right-aligned (gold bodyBold), optional macros line muted ("П 30г • Ј 40г • М 12г"), thin `COLORS.border` dividers, trash icon → `deleteEntry(id)`. Empty state via existing `EmptyState` component ("Нема внесови за овој ден").
- **Add form:** gold pill button "Додади оброк" opens a modal with `Input`s: Име (required), Калории (required, numeric), Протеини/Јаглехидрати/Масти (optional, numeric, grams), gold submit "Зачувај" → `addEntry(...)`, validation: name non-empty, calories a non-negative integer; show `ErrorMessage` on failure.
- Loading via `LoadingSpinner`; only allow adding on today's date (hide add button for past days).

- [ ] **Step 3: Verify**

`npx tsc --noEmit`; in Expo: Home → Дневник на исхрана opens, add/delete entries works, Home's Калории денес updates after going back (refetch on focus — use `useFocusEffect` in HomeScreen for nutrition/hydration refetch if totals look stale).

---

