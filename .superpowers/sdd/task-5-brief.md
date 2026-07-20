### Task 5: useNutrition + useHydration hooks and TS types

**Files:**
- Modify: `mobile/src/types/database.ts` (add row types)
- Create: `mobile/src/hooks/useNutrition.ts`
- Create: `mobile/src/hooks/useHydration.ts`

**Interfaces:**
- Consumes: Task 4 tables; existing `supabase` client (`src/services/supabase`), `useAuthContext`.
- Produces:
  - `useNutrition(date?: string)` → `{ entries: NutritionEntry[], totalCalories: number, loading: boolean, error: string | null, addEntry(input: { name: string; calories: number; protein_g?: number; carbs_g?: number; fat_g?: number }): Promise<{success: boolean; error?: string}>, deleteEntry(id: string): Promise<{success: boolean; error?: string}>, refetch(): Promise<void> }`
  - `useHydration()` → `{ totalMl: number, loading: boolean, error: string | null, addWater(amountMl?: number): Promise<{success: boolean; error?: string}>, undoLast(): Promise<{success: boolean; error?: string}>, refetch(): Promise<void> }` (today only; default amount 250)

- [ ] **Step 1: Add types to `database.ts`**

```ts
export interface NutritionEntry {
  id: string;
  user_id: string;
  name: string;
  calories: number;
  protein_g: number | null;
  carbs_g: number | null;
  fat_g: number | null;
  eaten_at: string; // YYYY-MM-DD
  created_at: string;
}

export interface WaterIntake {
  id: string;
  user_id: string;
  amount_ml: number;
  logged_at: string; // YYYY-MM-DD
  created_at: string;
}
```

- [ ] **Step 2: Write `useNutrition.ts`**

Follow the `useProgress.ts` pattern exactly (state, fetch on `[user, date]`, try/catch with `err.message`, console.error with ❌). Query: `.from('nutrition_entries').select('*').eq('user_id', user.id).eq('eaten_at', date ?? today).order('created_at', { ascending: true })`. `totalCalories` = sum over entries. `addEntry` inserts with `eaten_at` = the hook's date, then refetches. `deleteEntry` deletes by id + `user_id` guard, then refetches.

- [ ] **Step 3: Write `useHydration.ts`**

Same pattern. Fetch today's rows, keep them in state (needed for undo), expose `totalMl` sum. `addWater(amountMl = 250)` inserts then refetches. `undoLast` deletes the most recent row by `created_at` (keep fetched rows ordered ascending; delete last id), then refetches.

- [ ] **Step 4: Type check**

Run: `npx tsc --noEmit`
Expected: no errors.

---

