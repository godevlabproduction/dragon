### Task 4: Supabase migration — nutrition + hydration

**Files:**
- Create: `supabase/migrations/002_nutrition_hydration.sql`

**Interfaces:**
- Produces: tables `nutrition_entries` and `water_intake` used by Task 5 hooks.

- [ ] **Step 1: Write the migration**

Read `supabase/migrations/001_initial_schema.sql` first to copy its RLS/policy style exactly. Content:

```sql
-- Nutrition entries: simple manual meal log
CREATE TABLE nutrition_entries (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  name TEXT NOT NULL,
  calories INTEGER NOT NULL CHECK (calories >= 0),
  protein_g NUMERIC(6,1),
  carbs_g NUMERIC(6,1),
  fat_g NUMERIC(6,1),
  eaten_at DATE NOT NULL DEFAULT CURRENT_DATE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX idx_nutrition_entries_user_date ON nutrition_entries(user_id, eaten_at);

ALTER TABLE nutrition_entries ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Users manage own nutrition entries" ON nutrition_entries
  FOR ALL USING (auth.uid() = user_id) WITH CHECK (auth.uid() = user_id);

-- Water intake: one row per tap (+250ml default); undo = delete last row
CREATE TABLE water_intake (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  amount_ml INTEGER NOT NULL CHECK (amount_ml > 0),
  logged_at DATE NOT NULL DEFAULT CURRENT_DATE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX idx_water_intake_user_date ON water_intake(user_id, logged_at);

ALTER TABLE water_intake ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Users manage own water intake" ON water_intake
  FOR ALL USING (auth.uid() = user_id) WITH CHECK (auth.uid() = user_id);
```

Adjust naming/policy syntax to match 001 if it differs (e.g., separate SELECT/INSERT/DELETE policies).

- [ ] **Step 2: Apply the migration**

Check how the project applies migrations (look at `supabase/supabase` dir and root docs). If Supabase CLI is linked: `npx supabase db push` from `personaltrainer/supabase`. If not, STOP and ask the user to run the SQL in the Supabase dashboard SQL editor; do not proceed to Task 5 until applied.

---

