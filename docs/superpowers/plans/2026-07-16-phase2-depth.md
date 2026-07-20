# Phase 2 "Depth" Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Deepen the Dragon app: progress photos compare, measurement trends, strength charts + PRs, MK foods database + macro goals, coach meal plans with check-off auto-log, and structured share cards everywhere.

**Architecture:** One re-runnable SQL migration adds foods, meal-plan tables, `card` JSONB attachments and two history RPCs on the existing Supabase project (`orvynqqtcanhefrimium`). The mobile app (Expo 54 / RN 0.81, single codebase for client + trainer) gains new hooks per data domain, one shared `TrendLineChart`, one shared `ShareCardView`/`ShareSheet` pair, and extends existing screens (Nutrition, Progress, ExerciseDetail, WorkoutExecution, TrainerClientDetail, TrainerNavigator library).

**Tech Stack:** Expo SDK 54, React Native 0.81, React 19, TypeScript, Supabase (Postgres + RLS + Storage), react-native-chart-kit 6.12 (already installed), expo-image, lucide-react-native.

**Spec:** `docs/superpowers/specs/2026-07-16-phase2-depth-design.md`

## Global Constraints

- **NEVER run any git command** (no add/commit/branch/anything) — Filip manages version control himself. Task verification replaces commits.
- All SQL goes to project ref `orvynqqtcanhefrimium` via the Supabase Management API. Token: `export SUPABASE_ACCESS_TOKEN=$(grep -m1 SUPABASE_ACCESS_TOKEN ~/.zshrc | cut -d= -f2)` (or read `~/.supabase/access-token`). Apply pattern:
  ```bash
  cd /Users/filipmicevski/Desktop/Work/Projects/Dragon/personaltrainer
  jq -n --rawfile sql supabase/<FILE>.sql '{query:$sql}' > /tmp/q.json
  curl -s -X POST "https://api.supabase.com/v1/projects/orvynqqtcanhefrimium/database/query" \
    -H "Authorization: Bearer $SUPABASE_ACCESS_TOKEN" -H "Content-Type: application/json" -d @/tmp/q.json
  ```
  A successful DDL run returns `[]`; errors return `{"message": ...}`.
- Every SQL file must be **re-runnable** (IF NOT EXISTS / OR REPLACE / DROP POLICY IF EXISTS / ON CONFLICT), matching `supabase/phase2_social.sql` style. Verify by applying twice.
- **No test framework exists** (no jest, none to be added). Each task's test cycle = `npx tsc --noEmit` in `mobile/` (must exit 0 with no output) + SQL assertions via the management API + the manual flow listed in the task.
- All UI copy in **Macedonian, no emoji**. Fonts/colors ONLY via tokens in `mobile/src/utils/constants.ts` (`COLORS`, `FONTS`). Tab titles style already unified — don't touch.
- Design system: translucent glass surfaces (`GlassSurface`, `GlassSheet` from `components/ui/Glass.tsx`), `surfaceOpaque` for modal sheets, active states = translucent blue chips, solid primary reserved for CTAs.
- Screens must look right at **360×800** (user's device). `adjustsFontSizeToFit` doesn't work on react-native-web — web-screenshot truncation is acceptable if native props are set.
- Stack screens must render `<AmbientBackground />` inside their root `SafeAreaView` and always show a back arrow.
- Scrollable tab screens use `ScreenContainer` with `hasDock` (and `withHeader` where applicable); non-scroll `ScreenContainer` children get NO padding wrapper — add `paddingHorizontal: 20` yourself.
- Free-tier note: `body_measurements` and `progress_photos` writes are premium-gated by existing RLS (`public.user_tier() = 'premium'`). The demo user gogevgelija@gmail.com is premium. Don't change tier policies.
- Dates: always `localDateString()` from `utils/formatters.ts` for YYYY-MM-DD "today" (never `toISOString().slice`), weekday index = `(new Date().getDay() + 6) % 7` (Monday = 0).

---

### Task 1: Database migration `phase2c_depth.sql`

**Files:**
- Create: `supabase/phase2c_depth.sql`

**Interfaces:**
- Consumes: existing tables `profiles`, `nutrition_entries`, `posts`, `messages`, `dm_messages`, `workout_logs`, `workout_log_exercises`, `exercises`; helper `public.is_trainer()`.
- Produces: tables `foods`, `meal_plans`, `meal_plan_items`, `meal_plan_assignments`; columns `profiles.daily_protein_goal/daily_carbs_goal/daily_fat_goal`, `nutrition_entries.meal_plan_item_id`, `posts.card`, `messages.card`, `dm_messages.card`; RPCs `get_exercise_history(p_exercise_id uuid, p_user_id uuid default null)` and `get_prs(p_user_id uuid default null)`.

- [ ] **Step 1: Write the migration file** with exactly this content:

```sql
-- ============================================================
-- DRAGON — PHASE 2C: DEPTH
-- Foods DB, macro goals, coach meal plans (weekly template),
-- share cards (posts/messages/dm_messages.card JSONB),
-- exercise history + PR RPCs.
-- Run AFTER new_project_setup.sql + phase2_social.sql.
-- Re-runnable.
-- ============================================================

-- ============================================================
-- FOODS
-- ============================================================
CREATE TABLE IF NOT EXISTS foods (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  name_mk TEXT NOT NULL,
  category TEXT NOT NULL,
  kcal_per_100 NUMERIC(6,1) NOT NULL CHECK (kcal_per_100 >= 0),
  protein_per_100 NUMERIC(6,1) NOT NULL DEFAULT 0,
  carbs_per_100 NUMERIC(6,1) NOT NULL DEFAULT 0,
  fat_per_100 NUMERIC(6,1) NOT NULL DEFAULT 0,
  created_by UUID REFERENCES profiles(id) ON DELETE SET NULL, -- NULL = built-in
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE UNIQUE INDEX IF NOT EXISTS idx_foods_name ON foods (name_mk);

ALTER TABLE foods ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS "authenticated_read_foods" ON foods;
CREATE POLICY "authenticated_read_foods" ON foods FOR SELECT TO authenticated USING (true);
DROP POLICY IF EXISTS "trainers_manage_foods" ON foods;
CREATE POLICY "trainers_manage_foods" ON foods FOR ALL TO authenticated
USING (public.is_trainer()) WITH CHECK (public.is_trainer());

-- ============================================================
-- MACRO GOALS
-- ============================================================
ALTER TABLE profiles ADD COLUMN IF NOT EXISTS daily_protein_goal INT CHECK (daily_protein_goal > 0);
ALTER TABLE profiles ADD COLUMN IF NOT EXISTS daily_carbs_goal INT CHECK (daily_carbs_goal > 0);
ALTER TABLE profiles ADD COLUMN IF NOT EXISTS daily_fat_goal INT CHECK (daily_fat_goal > 0);

-- ============================================================
-- MEAL PLANS (weekly template)
-- ============================================================
CREATE TABLE IF NOT EXISTS meal_plans (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  name TEXT NOT NULL CHECK (char_length(name) BETWEEN 1 AND 80),
  description TEXT,
  created_by UUID NOT NULL REFERENCES profiles(id) ON DELETE CASCADE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS meal_plan_items (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  plan_id UUID NOT NULL REFERENCES meal_plans(id) ON DELETE CASCADE,
  weekday INT NOT NULL CHECK (weekday BETWEEN 0 AND 6), -- 0 = Monday
  slot TEXT NOT NULL CHECK (slot IN ('појадок', 'ручек', 'ужина', 'вечера')),
  name TEXT NOT NULL CHECK (char_length(name) > 0),
  calories INT NOT NULL DEFAULT 0 CHECK (calories >= 0),
  protein_g NUMERIC(6,1),
  carbs_g NUMERIC(6,1),
  fat_g NUMERIC(6,1),
  notes TEXT,
  sort_order INT NOT NULL DEFAULT 0,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE INDEX IF NOT EXISTS idx_meal_plan_items_plan ON meal_plan_items(plan_id, weekday, sort_order);

CREATE TABLE IF NOT EXISTS meal_plan_assignments (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  plan_id UUID NOT NULL REFERENCES meal_plans(id) ON DELETE CASCADE,
  user_id UUID NOT NULL REFERENCES profiles(id) ON DELETE CASCADE,
  assigned_by UUID NOT NULL REFERENCES profiles(id) ON DELETE CASCADE,
  starts_on DATE NOT NULL DEFAULT CURRENT_DATE,
  is_active BOOLEAN NOT NULL DEFAULT true,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE UNIQUE INDEX IF NOT EXISTS idx_meal_plan_assignments_one_active
ON meal_plan_assignments (user_id) WHERE is_active;
CREATE INDEX IF NOT EXISTS idx_meal_plan_assignments_plan ON meal_plan_assignments(plan_id);

ALTER TABLE meal_plans ENABLE ROW LEVEL SECURITY;
ALTER TABLE meal_plan_items ENABLE ROW LEVEL SECURITY;
ALTER TABLE meal_plan_assignments ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "trainers_manage_meal_plans" ON meal_plans;
CREATE POLICY "trainers_manage_meal_plans" ON meal_plans FOR ALL TO authenticated
USING (public.is_trainer()) WITH CHECK (public.is_trainer());
DROP POLICY IF EXISTS "clients_read_assigned_meal_plans" ON meal_plans;
CREATE POLICY "clients_read_assigned_meal_plans" ON meal_plans FOR SELECT TO authenticated
USING (EXISTS (
  SELECT 1 FROM meal_plan_assignments a
  WHERE a.plan_id = meal_plans.id AND a.user_id = auth.uid() AND a.is_active
));

DROP POLICY IF EXISTS "trainers_manage_meal_plan_items" ON meal_plan_items;
CREATE POLICY "trainers_manage_meal_plan_items" ON meal_plan_items FOR ALL TO authenticated
USING (public.is_trainer()) WITH CHECK (public.is_trainer());
DROP POLICY IF EXISTS "clients_read_assigned_meal_plan_items" ON meal_plan_items;
CREATE POLICY "clients_read_assigned_meal_plan_items" ON meal_plan_items FOR SELECT TO authenticated
USING (EXISTS (
  SELECT 1 FROM meal_plan_assignments a
  WHERE a.plan_id = meal_plan_items.plan_id AND a.user_id = auth.uid() AND a.is_active
));

DROP POLICY IF EXISTS "trainers_manage_meal_plan_assignments" ON meal_plan_assignments;
CREATE POLICY "trainers_manage_meal_plan_assignments" ON meal_plan_assignments FOR ALL TO authenticated
USING (public.is_trainer()) WITH CHECK (public.is_trainer());
DROP POLICY IF EXISTS "clients_read_own_meal_plan_assignment" ON meal_plan_assignments;
CREATE POLICY "clients_read_own_meal_plan_assignment" ON meal_plan_assignments FOR SELECT TO authenticated
USING (user_id = auth.uid());

-- Check-off link: a nutrition entry created from a planned meal.
ALTER TABLE nutrition_entries ADD COLUMN IF NOT EXISTS
  meal_plan_item_id UUID REFERENCES meal_plan_items(id) ON DELETE SET NULL;
CREATE INDEX IF NOT EXISTS idx_nutrition_entries_plan_item
ON nutrition_entries(meal_plan_item_id) WHERE meal_plan_item_id IS NOT NULL;

-- ============================================================
-- SHARE CARDS
-- ============================================================
ALTER TABLE posts ADD COLUMN IF NOT EXISTS card JSONB;
ALTER TABLE messages ADD COLUMN IF NOT EXISTS card JSONB;
ALTER TABLE dm_messages ADD COLUMN IF NOT EXISTS card JSONB;

-- posts: text OR image OR card
ALTER TABLE posts DROP CONSTRAINT IF EXISTS posts_check;
ALTER TABLE posts ADD CONSTRAINT posts_check
CHECK (char_length(content) > 0 OR image_url IS NOT NULL OR card IS NOT NULL);

-- dm_messages: text OR card
ALTER TABLE dm_messages DROP CONSTRAINT IF EXISTS dm_messages_content_check;
ALTER TABLE dm_messages ADD CONSTRAINT dm_messages_content_check
CHECK (char_length(content) > 0 OR card IS NOT NULL);
-- (messages.content has no length CHECK; card-only coach messages use content = '')

-- ============================================================
-- STRENGTH HISTORY + PR RPCs (SECURITY INVOKER — RLS applies:
-- clients see own logs, trainers see all via existing policies)
-- ============================================================
CREATE OR REPLACE FUNCTION public.get_exercise_history(p_exercise_id UUID, p_user_id UUID DEFAULT NULL)
RETURNS TABLE (logged_at TIMESTAMPTZ, top_weight_kg NUMERIC, top_reps INT)
LANGUAGE sql STABLE AS $$
  SELECT wl.started_at, s.weight, s.reps
  FROM workout_logs wl
  JOIN workout_log_exercises wle ON wle.workout_log_id = wl.id
  CROSS JOIN LATERAL (
    SELECT (elem->>'weight_kg')::numeric AS weight, (elem->>'reps')::int AS reps
    FROM jsonb_array_elements(wle.sets_completed) elem
    WHERE (elem->>'weight_kg')::numeric > 0
    ORDER BY (elem->>'weight_kg')::numeric DESC, (elem->>'reps')::int DESC
    LIMIT 1
  ) s
  WHERE wle.exercise_id = p_exercise_id
    AND wl.user_id = COALESCE(p_user_id, auth.uid())
    AND wl.completed_at IS NOT NULL
  ORDER BY wl.started_at;
$$;

CREATE OR REPLACE FUNCTION public.get_prs(p_user_id UUID DEFAULT NULL)
RETURNS TABLE (exercise_id UUID, exercise_name TEXT, best_weight_kg NUMERIC, best_reps INT, achieved_at TIMESTAMPTZ)
LANGUAGE sql STABLE AS $$
  SELECT DISTINCT ON (wle.exercise_id)
    wle.exercise_id, e.name_mk, s.weight, s.reps, wl.started_at
  FROM workout_logs wl
  JOIN workout_log_exercises wle ON wle.workout_log_id = wl.id
  JOIN exercises e ON e.id = wle.exercise_id
  CROSS JOIN LATERAL (
    SELECT (elem->>'weight_kg')::numeric AS weight, (elem->>'reps')::int AS reps
    FROM jsonb_array_elements(wle.sets_completed) elem
    WHERE (elem->>'weight_kg')::numeric > 0
    ORDER BY (elem->>'weight_kg')::numeric DESC, (elem->>'reps')::int DESC
    LIMIT 1
  ) s
  WHERE wl.user_id = COALESCE(p_user_id, auth.uid())
    AND wl.completed_at IS NOT NULL
  ORDER BY wle.exercise_id, s.weight DESC, s.reps DESC, wl.started_at ASC;
$$;
```

- [ ] **Step 2: Apply the migration** (Global Constraints apply-pattern with `FILE=phase2c_depth`). Expected: `[]`.

- [ ] **Step 3: Apply it AGAIN** (re-runnability). Expected: `[]`, no errors.

- [ ] **Step 4: Verify schema** — run this query through the same API:

```sql
SELECT
  (SELECT COUNT(*) FROM information_schema.tables WHERE table_name IN ('foods','meal_plans','meal_plan_items','meal_plan_assignments')) AS new_tables,
  (SELECT COUNT(*) FROM information_schema.columns WHERE table_name = 'posts' AND column_name = 'card') AS posts_card,
  (SELECT COUNT(*) FROM information_schema.columns WHERE table_name = 'nutrition_entries' AND column_name = 'meal_plan_item_id') AS ne_link,
  (SELECT COUNT(*) FROM pg_proc WHERE proname IN ('get_exercise_history','get_prs')) AS rpcs;
```
Expected: `new_tables=4, posts_card=1, ne_link=1, rpcs=2`.

---

### Task 2: Foods seed (~130 Macedonian foods)

**Files:**
- Create: `supabase/foods_seed.sql`

**Interfaces:**
- Consumes: `foods` table + `idx_foods_name` unique index (Task 1).
- Produces: seeded rows, categories: `месо и риба`, `млечни и јајца`, `житарки`, `мешунки`, `зеленчук`, `овошје`, `јаткасти`, `јадења`, `друго`.

- [ ] **Step 1: Write the seed file.** Single statement, idempotent via `ON CONFLICT (name_mk) DO UPDATE`. Format: `(name_mk, category, kcal, protein, carbs, fat)` per 100 g:

```sql
-- DRAGON — foods seed (built-in MK foods, per 100 g). Re-runnable.
INSERT INTO foods (name_mk, category, kcal_per_100, protein_per_100, carbs_per_100, fat_per_100) VALUES
-- месо и риба
('Пилешки гради','месо и риба',165,31,0,3.6),
('Пилешки батаци','месо и риба',209,26,0,11),
('Мисиркино месо','месо и риба',135,29,1,1),
('Говедско месо','месо и риба',250,26,0,15),
('Телешко месо','месо и риба',172,24,0,8),
('Свинско месо','месо и риба',242,27,0,14),
('Јагнешко месо','месо и риба',294,25,0,21),
('Мелено месо','месо и риба',260,25,0,17),
('Пастрмка','месо и риба',141,20,0,6),
('Лосос','месо и риба',208,20,0,13),
('Туна конзерва','месо и риба',116,26,0,1),
('Сардина','месо и риба',208,25,0,11),
('Ослич','месо и риба',82,18,0,0.8),
('Шкампи','месо и риба',99,24,0,0.3),
('Сланина','месо и риба',541,37,1,42),
('Пилешка шунка','месо и риба',110,17,2,4),
('Суџук','месо и риба',350,20,1,30),
('Виршли','месо и риба',290,12,3,26),
('Ќебапи','месо и риба',280,17,2,23),
('Плескавица','месо и риба',265,20,1,20),
-- млечни и јајца
('Јајце','млечни и јајца',155,13,1,11),
('Белка од јајце','млечни и јајца',52,11,0.7,0.2),
('Млеко 3.2%','млечни и јајца',61,3.2,4.8,3.2),
('Млеко 1.5%','млечни и јајца',47,3.4,5,1.5),
('Јогурт','млечни и јајца',60,3.5,4.7,3),
('Кисело млеко','млечни и јајца',62,3.5,4.5,3.3),
('Урда','млечни и јајца',98,11,3,4.5),
('Бело сирење','млечни и јајца',264,17,2,21),
('Кашкавал','млечни и јајца',350,25,2,27),
('Фета сирење','млечни и јајца',264,14,4,21),
('Павлака','млечни и јајца',193,2.8,3.5,19),
('Путер','млечни и јајца',717,0.9,0.1,81),
('Грчки јогурт','млечни и јајца',97,9,4,5),
('Моцарела','млечни и јајца',280,22,2,20),
('Пармезан','млечни и јајца',431,38,4,29),
-- житарки
('Бел ориз варен','житарки',130,2.7,28,0.3),
('Интегрален ориз варен','житарки',111,2.6,23,0.9),
('Овесни снегулки','житарки',389,17,66,7),
('Бел леб','житарки',265,9,49,3.2),
('Интегрален леб','житарки',247,13,41,3.4),
('Тестенини варени','житарки',131,5,25,1.1),
('Интегрални тестенини варени','житарки',124,5.3,26,1.4),
('Гриз','житарки',360,13,73,1),
('Пченкарен леб','житарки',265,6,48,4),
('Мусли','житарки',340,10,58,6),
('Корнфлекс','житарки',357,8,84,0.9),
('Киноа варена','житарки',120,4.4,21,1.9),
('Хељда варена','житарки',92,3.4,20,0.6),
('Компир варен','житарки',87,1.9,20,0.1),
('Компир печен','житарки',93,2.5,21,0.1),
('Помфрит','житарки',312,3.4,41,15),
('Палачинка','житарки',227,6,28,10),
('Бурек со месо','житарки',300,9,25,18),
('Бурек со сирење','житарки',310,8,26,19),
('Симит погача','житарки',290,8,55,4),
-- мешунки
('Грав варен','мешунки',127,8.7,23,0.5),
('Тавче гравче','мешунки',130,7,18,4),
('Леќа варена','мешунки',116,9,20,0.4),
('Наут варен','мешунки',164,8.9,27,2.6),
('Грашок','мешунки',81,5.4,14,0.4),
('Хумус','мешунки',166,8,14,10),
-- зеленчук
('Домат','зеленчук',18,0.9,3.9,0.2),
('Краставица','зеленчук',15,0.7,3.6,0.1),
('Пиперка','зеленчук',31,1,6,0.3),
('Морков','зеленчук',41,0.9,10,0.2),
('Брокула','зеленчук',34,2.8,7,0.4),
('Карфиол','зеленчук',25,1.9,5,0.3),
('Спанаќ','зеленчук',23,2.9,3.6,0.4),
('Зелка','зеленчук',25,1.3,6,0.1),
('Кромид','зеленчук',40,1.1,9,0.1),
('Лук','зеленчук',149,6.4,33,0.5),
('Тиквичка','зеленчук',17,1.2,3.1,0.3),
('Модар патлиџан','зеленчук',25,1,6,0.2),
('Печурки','зеленчук',22,3.1,3.3,0.3),
('Марула','зеленчук',15,1.4,2.9,0.2),
('Цвекло','зеленчук',43,1.6,10,0.2),
('Ајвар','зеленчук',120,1.5,12,7),
('Туршија','зеленчук',20,1,4,0.2),
-- овошје
('Јаболко','овошје',52,0.3,14,0.2),
('Банана','овошје',89,1.1,23,0.3),
('Портокал','овошје',47,0.9,12,0.1),
('Мандарина','овошје',53,0.8,13,0.3),
('Лимон','овошје',29,1.1,9,0.3),
('Грозје','овошје',69,0.7,18,0.2),
('Јагоди','овошје',32,0.7,7.7,0.3),
('Малини','овошје',52,1.2,12,0.7),
('Боровинки','овошје',57,0.7,14,0.3),
('Цреши','овошје',63,1.1,16,0.2),
('Праска','овошје',39,0.9,10,0.3),
('Кајсија','овошје',48,1.4,11,0.4),
('Слива','овошје',46,0.7,11,0.3),
('Лубеница','овошје',30,0.6,8,0.2),
('Диња','овошје',34,0.8,8,0.2),
('Киви','овошје',61,1.1,15,0.5),
('Ананас','овошје',50,0.5,13,0.1),
('Суво грозје','овошје',299,3.1,79,0.5),
('Урми','овошје',277,1.8,75,0.2),
-- јаткасти
('Ореви','јаткасти',654,15,14,65),
('Бадеми','јаткасти',579,21,22,50),
('Лешници','јаткасти',628,15,17,61),
('Кикирики','јаткасти',567,26,16,49),
('Путер од кикирики','јаткасти',588,25,20,50),
('Семки од сончоглед','јаткасти',584,21,20,51),
('Семки од тиква','јаткасти',559,30,11,49),
('Чиа семки','јаткасти',486,17,42,31),
-- јадења
('Пица','јадења',266,11,33,10),
('Хамбургер','јадења',295,17,24,14),
('Сендвич со шунка','јадења',250,12,30,9),
('Мусака','јадења',160,9,12,8),
('Пилав','јадења',180,6,30,4),
('Сарма','јадења',150,8,12,8),
('Полнети пиперки','јадења',120,7,10,6),
('Чорба од зеленчук','јадења',45,2,7,1),
('Пилешка супа','јадења',36,3,3.5,1.2),
('Риба на скара','јадења',150,22,0,7),
('Омлет со сирење','јадења',220,14,2,17),
('Тост сендвич','јадења',290,12,30,13),
-- друго
('Кока кола','друго',42,0,10.6,0),
('Сок од портокал','друго',45,0.7,10,0.2),
('Пиво','друго',43,0.5,3.6,0),
('Црвено вино','друго',85,0.1,2.6,0),
('Мед','друго',304,0.3,82,0),
('Шеќер','друго',387,0,100,0),
('Млечно чоколадо','друго',535,7.7,59,30),
('Темно чоколадо','друго',546,5,61,31),
('Сладолед','друго',207,3.5,24,11),
('Бисквити','друго',480,6,65,22),
('Кроасан','друго',406,8,46,21),
('Баклава','друго',430,6,55,22),
('Протеински прав','друго',380,75,8,5),
('Протеинско барче','друго',350,30,35,12),
('Маслиново масло','друго',884,0,0,100),
('Маслинки','друго',115,0.8,6,11)
ON CONFLICT (name_mk) DO UPDATE SET
  category = EXCLUDED.category,
  kcal_per_100 = EXCLUDED.kcal_per_100,
  protein_per_100 = EXCLUDED.protein_per_100,
  carbs_per_100 = EXCLUDED.carbs_per_100,
  fat_per_100 = EXCLUDED.fat_per_100;
```

- [ ] **Step 2: Apply twice** (apply-pattern, `FILE=foods_seed`). Expected `[]` both times.

- [ ] **Step 3: Verify** — query `SELECT COUNT(*) AS n, COUNT(DISTINCT category) AS cats FROM foods;` Expected: `n >= 125`, `cats = 9`.

---

### Task 3: Types + shared `TrendLineChart`

**Files:**
- Modify: `mobile/src/types/database.ts` (add fields + new interfaces)
- Modify: `mobile/src/types/social.ts` (Post.card, DmMessage.card)
- Create: `mobile/src/types/cards.ts`
- Create: `mobile/src/components/ui/TrendLineChart.tsx`
- Modify: `mobile/src/components/ui/index.ts` (export TrendLineChart)

**Interfaces:**
- Produces (used by all later tasks):
  - `Food`, `MealPlan`, `MealPlanItem`, `MealPlanAssignment`, `MealSlot`, `PrRecord`, `ExerciseHistoryPoint` in `types/database.ts`
  - `ShareCard` union in `types/cards.ts`
  - `TrendLineChart` component: `({ points, unit, height?, emptyText? })`, `points: { date: string; value: number }[]` ascending.

- [ ] **Step 1: Extend `types/database.ts`.** Add to `Profile` (after `daily_calorie_goal`): `daily_protein_goal?: number | null; daily_carbs_goal?: number | null; daily_fat_goal?: number | null;`. Add to `NutritionEntry`: `meal_plan_item_id?: string | null;`. Add to `Message`: `card?: import('./cards').ShareCard | null;`. Append new interfaces:

```ts
export type MealSlot = 'појадок' | 'ручек' | 'ужина' | 'вечера';
export const MEAL_SLOTS: MealSlot[] = ['појадок', 'ручек', 'ужина', 'вечера'];

export interface Food {
  id: string;
  name_mk: string;
  category: string;
  kcal_per_100: number;
  protein_per_100: number;
  carbs_per_100: number;
  fat_per_100: number;
  created_by: string | null;
  created_at: string;
}

export interface MealPlan {
  id: string;
  name: string;
  description: string | null;
  created_by: string;
  created_at: string;
  updated_at: string;
}

export interface MealPlanItem {
  id: string;
  plan_id: string;
  weekday: number; // 0 = Monday
  slot: MealSlot;
  name: string;
  calories: number;
  protein_g: number | null;
  carbs_g: number | null;
  fat_g: number | null;
  notes: string | null;
  sort_order: number;
  created_at: string;
}

export interface MealPlanAssignment {
  id: string;
  plan_id: string;
  user_id: string;
  assigned_by: string;
  starts_on: string;
  is_active: boolean;
  created_at: string;
}

export interface PrRecord {
  exercise_id: string;
  exercise_name: string;
  best_weight_kg: number;
  best_reps: number;
  achieved_at: string;
}

export interface ExerciseHistoryPoint {
  logged_at: string;
  top_weight_kg: number;
  top_reps: number;
}
```

- [ ] **Step 2: Create `types/cards.ts`:**

```ts
/** Structured share-card attachments (posts.card / messages.card / dm_messages.card). */
export type ShareCard =
  | { type: 'workout_summary'; v: 1; workout_name: string; date: string; duration_min: number; exercises: number; total_kg: number; prs: { exercise_name: string; weight_kg: number; reps: number }[] }
  | { type: 'pr'; v: 1; exercise_name: string; weight_kg: number; reps: number; date: string; prev_weight_kg: number | null }
  | { type: 'weight'; v: 1; weight_kg: number; delta_kg: number | null; period_label: string }
  | { type: 'measurement'; v: 1; label: string; value_cm: number; delta_cm: number | null }
  | { type: 'photo_compare'; v: 1; before_url: string; before_date: string; after_url: string; after_date: string }
  | { type: 'badge'; v: 1; badge_id: string };
```

- [ ] **Step 3: Extend `types/social.ts`.** Add `card?: import('./cards').ShareCard | null;` to both `Post` and `DmMessage`.

- [ ] **Step 4: Create `components/ui/TrendLineChart.tsx`** — the reusable chart (range pills + tap-to-inspect) used by measurements, strength and trainer views (the existing weight chart in ProgressScreen stays as-is; do NOT refactor it):

```tsx
import React, { useMemo, useState } from 'react';
import { View, Text, Pressable, StyleSheet, Dimensions } from 'react-native';
import { LineChart } from 'react-native-chart-kit';
import { COLORS, FONTS } from '../../utils/constants';

export interface TrendPoint { date: string; value: number }
type RangeKey = '1M' | '3M' | '6M' | 'ALL';
const RANGES: { key: RangeKey; label: string; days: number | null }[] = [
  { key: '1M', label: '1М', days: 30 },
  { key: '3M', label: '3М', days: 90 },
  { key: '6M', label: '6М', days: 180 },
  { key: 'ALL', label: 'Сè', days: null },
];
const chartConfig = {
  backgroundGradientFrom: '#000000',
  backgroundGradientFromOpacity: 0,
  backgroundGradientTo: '#000000',
  backgroundGradientToOpacity: 0,
  color: (opacity = 1) => `rgba(56, 189, 248, ${opacity})`,
  strokeWidth: 2.5,
  decimalPlaces: 1,
};

interface Props {
  points: TrendPoint[]; // ascending by date
  unit: string; // 'кг' | 'см'
  height?: number;
  width?: number;
  emptyText?: string;
}

export const TrendLineChart: React.FC<Props> = ({
  points,
  unit,
  height = 140,
  width = Dimensions.get('window').width - 72,
  emptyText = 'Потребни се барем две мерења за графикон.',
}) => {
  const [range, setRange] = useState<RangeKey>('3M');
  const [selected, setSelected] = useState<{ index: number; value: number } | null>(null);

  const visible = useMemo(() => {
    const days = RANGES.find((r) => r.key === range)?.days;
    if (!days) return points;
    const cutoff = Date.now() - days * 24 * 60 * 60 * 1000;
    return points.filter((p) => new Date(p.date).getTime() >= cutoff);
  }, [points, range]);

  return (
    <View>
      <View style={styles.pillRow}>
        {RANGES.map((r) => {
          const active = r.key === range;
          return (
            <Pressable
              key={r.key}
              onPress={() => { setRange(r.key); setSelected(null); }}
              style={[styles.pill, active && styles.pillActive]}
            >
              <Text style={[styles.pillText, active && styles.pillTextActive]}>{r.label}</Text>
            </Pressable>
          );
        })}
      </View>
      {visible.length >= 2 ? (
        <>
          <LineChart
            data={{ labels: visible.map(() => ''), datasets: [{ data: visible.map((p) => p.value), color: () => COLORS.primary, strokeWidth: 2.5 }] }}
            width={width}
            height={height}
            chartConfig={chartConfig}
            bezier
            withDots={false}
            withShadow={false}
            withInnerLines
            withVerticalLabels={false}
            withHorizontalLabels={false}
            onDataPointClick={(d) => setSelected({ index: d.index, value: d.value })}
            style={styles.chart}
          />
          {selected && visible[selected.index] ? (
            <View style={styles.inspectPill}>
              <Text style={styles.inspectText}>
                {new Date(visible[selected.index].date).toLocaleDateString('mk-MK')} — {selected.value.toLocaleString('mk-MK')} {unit}
              </Text>
            </View>
          ) : null}
        </>
      ) : (
        <Text style={styles.empty}>{emptyText}</Text>
      )}
    </View>
  );
};

const styles = StyleSheet.create({
  pillRow: { flexDirection: 'row', gap: 8, marginBottom: 10 },
  pill: { paddingHorizontal: 12, paddingVertical: 5, borderRadius: 999, backgroundColor: 'rgba(255,255,255,0.05)', borderWidth: 1, borderColor: 'rgba(255,255,255,0.08)' },
  pillActive: { backgroundColor: 'rgba(56,189,248,0.16)', borderColor: 'rgba(56,189,248,0.4)' },
  pillText: { fontFamily: FONTS.medium, fontSize: 12, color: COLORS.textSecondary },
  pillTextActive: { color: '#7DD3FC' },
  chart: { marginLeft: -12 },
  inspectPill: { alignSelf: 'flex-start', marginTop: 4, paddingHorizontal: 10, paddingVertical: 4, borderRadius: 999, backgroundColor: 'rgba(56,189,248,0.16)' },
  inspectText: { fontFamily: FONTS.medium, fontSize: 12, color: '#7DD3FC' },
  empty: { fontFamily: FONTS.regular, fontSize: 13, color: COLORS.textSecondary, paddingVertical: 16 },
});
```
Before finalizing, open `mobile/src/utils/constants.ts` and confirm the exact token names (`COLORS.primary`, `COLORS.textSecondary`, `FONTS.medium`, `FONTS.regular`) — if the real names differ, use the real ones.

- [ ] **Step 5: Export it** from `components/ui/index.ts`: `export { TrendLineChart } from './TrendLineChart';` (match the file's existing export style).

- [ ] **Step 6: Verify** — `cd mobile && npx tsc --noEmit`. Expected: exit 0, no output.

---

### Task 4: Share core — `ShareCardView`, `ShareSheet`, `useShare` + render integration

**Files:**
- Create: `mobile/src/components/social/ShareCardView.tsx`
- Create: `mobile/src/components/social/ShareSheet.tsx`
- Create: `mobile/src/hooks/useShare.ts`
- Modify: `mobile/src/components/social/PostCard.tsx` (render card between content and image)
- Modify: `mobile/src/screens/chat/ChatScreen.tsx` (render card in message bubble)
- Modify: `mobile/src/screens/social/DmChatScreen.tsx` (render card in message bubble)
- Modify: `mobile/src/screens/progress/AchievementsScreen.tsx` (share unlocked badge)

**Interfaces:**
- Consumes: `ShareCard` (Task 3), `useGroups()` from `hooks/useFeed.ts`, `useDmThreads()` from `hooks/useDm.ts`.
- Produces:
  - `<ShareCardView card={ShareCard} />` — renders any card type.
  - `<ShareSheet visible card={ShareCard} onClose={() => void} />` — destination picker + optional text, does the send.
  - `useShare()` → `{ share(dest: ShareDestination, card: ShareCard, text: string): Promise<{ success: boolean; error?: string }> }` where `ShareDestination = { kind: 'group'; groupId: string } | { kind: 'coach' } | { kind: 'dm'; otherUserId: string }`.

- [ ] **Step 1: Create `hooks/useShare.ts`:**

```ts
import { supabase } from '../services/supabase';
import { useAuthContext } from '../contexts/AuthContext';
import { ShareCard } from '../types/cards';

export type ShareDestination =
  | { kind: 'group'; groupId: string }
  | { kind: 'coach' }
  | { kind: 'dm'; otherUserId: string };

export const useShare = () => {
  const { user } = useAuthContext();

  const share = async (dest: ShareDestination, card: ShareCard, text: string) => {
    if (!user) return { success: false, error: 'Не сте најавени' };
    const content = text.trim();
    try {
      if (dest.kind === 'group') {
        const { error } = await supabase.from('posts').insert({
          author_id: user.id, group_id: dest.groupId, content, card,
        });
        if (error) throw error;
      } else if (dest.kind === 'coach') {
        // find-or-create the coach conversation (same logic as useChat)
        let { data: conv } = await supabase
          .from('conversations').select('id, trainer_id').eq('user_id', user.id).maybeSingle();
        if (!conv) {
          const { data: trainer } = await supabase
            .from('profiles').select('id').eq('is_trainer', true).limit(1).single();
          if (!trainer) throw new Error('Нема тренер');
          const { data: created, error: convErr } = await supabase
            .from('conversations')
            .insert({ user_id: user.id, trainer_id: trainer.id })
            .select('id, trainer_id').single();
          if (convErr) throw convErr;
          conv = created;
        }
        const { error } = await supabase.from('messages').insert({
          conversation_id: conv.id, sender_id: user.id, recipient_id: conv.trainer_id, content, card,
        });
        if (error) throw error;
      } else {
        const [one, two] = [user.id, dest.otherUserId].sort();
        let { data: conv } = await supabase
          .from('dm_conversations').select('id').eq('user_one', one).eq('user_two', two).maybeSingle();
        if (!conv) {
          const { data: created, error: convErr } = await supabase
            .from('dm_conversations').insert({ user_one: one, user_two: two }).select('id').single();
          if (convErr) throw convErr;
          conv = created;
        }
        const { error } = await supabase.from('dm_messages').insert({
          conversation_id: conv.id, sender_id: user.id, content, card,
        });
        if (error) throw error;
      }
      return { success: true };
    } catch (err: any) {
      return { success: false, error: err.message ?? 'Грешка при споделување' };
    }
  };

  return { share };
};
```
Note: `useChat.ts` may already export its find-or-create conversation logic; if a reusable function exists, call it instead of duplicating. Check first.

- [ ] **Step 2: Create `components/social/ShareCardView.tsx`** — a glass card per type. Full component:

```tsx
import React from 'react';
import { View, Text, StyleSheet } from 'react-native';
import { Image } from 'expo-image';
import { Trophy, Dumbbell, Scale, Ruler, Award, TrendingUp } from 'lucide-react-native';
import { ShareCard } from '../../types/cards';
import { ACHIEVEMENTS } from '../../utils/gamification';
import { COLORS, FONTS } from '../../utils/constants';

const kg = (n: number) => `${n.toLocaleString('mk-MK')} кг`;
const dateMk = (iso: string) => new Date(iso).toLocaleDateString('mk-MK');

export const ShareCardView: React.FC<{ card: ShareCard }> = ({ card }) => {
  switch (card.type) {
    case 'pr':
      return (
        <Frame icon={<Trophy size={18} color={COLORS.primary} />} title="Нов личен рекорд">
          <Text style={styles.big}>{card.exercise_name}</Text>
          <Text style={styles.value}>{kg(card.weight_kg)} × {card.reps}</Text>
          {card.prev_weight_kg != null && (
            <Text style={styles.meta}>Претходно: {kg(card.prev_weight_kg)}</Text>
          )}
        </Frame>
      );
    case 'workout_summary':
      return (
        <Frame icon={<Dumbbell size={18} color={COLORS.primary} />} title="Завршен тренинг">
          <Text style={styles.big}>{card.workout_name}</Text>
          <Text style={styles.meta}>
            {card.duration_min} мин · {card.exercises} вежби · {kg(card.total_kg)} вкупно
          </Text>
          {card.prs.map((p) => (
            <Text key={p.exercise_name} style={styles.prLine}>
              Рекорд: {p.exercise_name} {kg(p.weight_kg)} × {p.reps}
            </Text>
          ))}
        </Frame>
      );
    case 'weight':
      return (
        <Frame icon={<Scale size={18} color={COLORS.primary} />} title="Тежина">
          <Text style={styles.value}>{kg(card.weight_kg)}</Text>
          {card.delta_kg != null && (
            <Text style={styles.meta}>
              {card.delta_kg > 0 ? '+' : ''}{card.delta_kg.toLocaleString('mk-MK')} кг {card.period_label}
            </Text>
          )}
        </Frame>
      );
    case 'measurement':
      return (
        <Frame icon={<Ruler size={18} color={COLORS.primary} />} title="Мерење">
          <Text style={styles.big}>{card.label}</Text>
          <Text style={styles.value}>{card.value_cm.toLocaleString('mk-MK')} см</Text>
          {card.delta_cm != null && (
            <Text style={styles.meta}>
              {card.delta_cm > 0 ? '+' : ''}{card.delta_cm.toLocaleString('mk-MK')} см од почеток
            </Text>
          )}
        </Frame>
      );
    case 'photo_compare':
      return (
        <Frame icon={<TrendingUp size={18} color={COLORS.primary} />} title="Напредок">
          <View style={styles.photoRow}>
            <View style={styles.photoCol}>
              <Image source={{ uri: card.before_url }} style={styles.photo} contentFit="cover" />
              <Text style={styles.meta}>{dateMk(card.before_date)}</Text>
            </View>
            <View style={styles.photoCol}>
              <Image source={{ uri: card.after_url }} style={styles.photo} contentFit="cover" />
              <Text style={styles.meta}>{dateMk(card.after_date)}</Text>
            </View>
          </View>
        </Frame>
      );
    case 'badge': {
      const badge = ACHIEVEMENTS.find((a) => a.id === card.badge_id);
      if (!badge) return <Fallback />;
      const Icon = badge.icon;
      return (
        <Frame icon={<Award size={18} color={COLORS.primary} />} title="Ново достигнување">
          <View style={styles.badgeRow}>
            <Icon size={28} color={COLORS.primary} />
            <View style={{ flex: 1 }}>
              <Text style={styles.big}>{badge.title}</Text>
              <Text style={styles.meta}>{badge.description}</Text>
            </View>
          </View>
        </Frame>
      );
    }
    default:
      return <Fallback />;
  }
};

const Frame: React.FC<{ icon: React.ReactNode; title: string; children: React.ReactNode }> = ({ icon, title, children }) => (
  <View style={styles.frame}>
    <View style={styles.header}>
      {icon}
      <Text style={styles.title}>{title}</Text>
    </View>
    {children}
  </View>
);

const Fallback = () => (
  <View style={styles.frame}>
    <Text style={styles.meta}>Споделена активност</Text>
  </View>
);

const styles = StyleSheet.create({
  frame: { borderRadius: 16, padding: 14, marginTop: 8, backgroundColor: 'rgba(56,189,248,0.08)', borderWidth: 1, borderColor: 'rgba(56,189,248,0.25)', gap: 4 },
  header: { flexDirection: 'row', alignItems: 'center', gap: 8, marginBottom: 4 },
  title: { fontFamily: FONTS.medium, fontSize: 12, color: '#7DD3FC', textTransform: 'uppercase', letterSpacing: 0.5 },
  big: { fontFamily: FONTS.semiBold, fontSize: 16, color: COLORS.text },
  value: { fontFamily: FONTS.bold, fontSize: 22, color: COLORS.text },
  meta: { fontFamily: FONTS.regular, fontSize: 12, color: COLORS.textSecondary },
  prLine: { fontFamily: FONTS.medium, fontSize: 13, color: '#7DD3FC' },
  photoRow: { flexDirection: 'row', gap: 8 },
  photoCol: { flex: 1, gap: 4 },
  photo: { width: '100%', aspectRatio: 3 / 4, borderRadius: 12 },
  badgeRow: { flexDirection: 'row', alignItems: 'center', gap: 12 },
});
```
Confirm `Achievement.id`, `title`, `description`, `icon` field names against `utils/gamification.ts:87-94` (they match the Explore report) and the exact FONTS token names against `constants.ts`.

- [ ] **Step 3: Create `components/social/ShareSheet.tsx`** — a `Modal` + `GlassSheet` with: preview (`<ShareCardView card={card} />`), optional `TextInput` ("Додади текст…"), destination list, send button. Full component:

```tsx
import React, { useState } from 'react';
import { Modal, View, Text, TextInput, Pressable, ScrollView, StyleSheet, Alert } from 'react-native';
import { Users, MessageCircle, UserRound } from 'lucide-react-native';
import { GlassSheet } from '../ui/Glass';
import { ShareCardView } from './ShareCardView';
import { ShareCard } from '../../types/cards';
import { useShare, ShareDestination } from '../../hooks/useShare';
import { useGroups } from '../../hooks/useFeed';
import { useDmThreads } from '../../hooks/useDm';
import { useAuthContext } from '../../contexts/AuthContext';
import { COLORS, FONTS } from '../../utils/constants';

interface Props { visible: boolean; card: ShareCard | null; onClose: () => void }

export const ShareSheet: React.FC<Props> = ({ visible, card, onClose }) => {
  const { profile } = useAuthContext();
  const { share } = useShare();
  const { groups } = useGroups();
  const { threads } = useDmThreads();
  const [text, setText] = useState('');
  const [dest, setDest] = useState<ShareDestination | null>(null);
  const [sending, setSending] = useState(false);

  const handleSend = async () => {
    if (!card || !dest) return;
    setSending(true);
    const res = await share(dest, card, text);
    setSending(false);
    if (res.success) {
      setText('');
      setDest(null);
      onClose();
    } else {
      Alert.alert('Грешка', res.error ?? 'Обиди се повторно.');
    }
  };

  if (!card) return null;
  const isSelected = (d: ShareDestination) => JSON.stringify(d) === JSON.stringify(dest);

  return (
    <Modal visible={visible} transparent animationType="slide" onRequestClose={onClose}>
      <Pressable style={styles.backdrop} onPress={onClose} />
      <GlassSheet style={styles.sheet}>
        <Text style={styles.heading}>Сподели</Text>
        <ScrollView style={{ maxHeight: 420 }}>
          <ShareCardView card={card} />
          <TextInput
            style={styles.input}
            placeholder="Додади текст…"
            placeholderTextColor={COLORS.textSecondary}
            value={text}
            onChangeText={setText}
            multiline
          />
          <Text style={styles.section}>Испрати до</Text>
          {!profile?.is_trainer && (
            <DestRow
              icon={<MessageCircle size={18} color={COLORS.primary} />}
              label="Тренер"
              selected={isSelected({ kind: 'coach' })}
              onPress={() => setDest({ kind: 'coach' })}
            />
          )}
          {groups.map((g) => (
            <DestRow
              key={g.id}
              icon={<Users size={18} color={COLORS.primary} />}
              label={g.name}
              selected={isSelected({ kind: 'group', groupId: g.id })}
              onPress={() => setDest({ kind: 'group', groupId: g.id })}
            />
          ))}
          {threads.map((t) => (
            <DestRow
              key={t.other.id}
              icon={<UserRound size={18} color={COLORS.primary} />}
              label={t.other.full_name ?? t.other.username}
              selected={isSelected({ kind: 'dm', otherUserId: t.other.id })}
              onPress={() => setDest({ kind: 'dm', otherUserId: t.other.id })}
            />
          ))}
        </ScrollView>
        <Pressable
          style={[styles.sendBtn, (!dest || sending) && { opacity: 0.4 }]}
          disabled={!dest || sending}
          onPress={handleSend}
        >
          <Text style={styles.sendText}>{sending ? 'Се испраќа…' : 'Сподели'}</Text>
        </Pressable>
      </GlassSheet>
    </Modal>
  );
};

const DestRow: React.FC<{ icon: React.ReactNode; label: string; selected: boolean; onPress: () => void }> = ({ icon, label, selected, onPress }) => (
  <Pressable style={[styles.destRow, selected && styles.destRowActive]} onPress={onPress}>
    {icon}
    <Text style={styles.destLabel}>{label}</Text>
  </Pressable>
);

const styles = StyleSheet.create({
  backdrop: { flex: 1, backgroundColor: 'rgba(0,0,0,0.5)' },
  sheet: { position: 'absolute', left: 0, right: 0, bottom: 0, padding: 20, paddingBottom: 32, borderTopLeftRadius: 24, borderTopRightRadius: 24 },
  heading: { fontFamily: FONTS.headingBold, fontSize: 20, color: COLORS.text, marginBottom: 8 },
  input: { fontFamily: FONTS.regular, fontSize: 14, color: COLORS.text, backgroundColor: 'rgba(255,255,255,0.05)', borderRadius: 12, padding: 12, marginTop: 12, minHeight: 44 },
  section: { fontFamily: FONTS.medium, fontSize: 12, color: COLORS.textSecondary, textTransform: 'uppercase', letterSpacing: 0.5, marginTop: 16, marginBottom: 8 },
  destRow: { flexDirection: 'row', alignItems: 'center', gap: 10, padding: 12, borderRadius: 12, marginBottom: 6, backgroundColor: 'rgba(255,255,255,0.05)' },
  destRowActive: { backgroundColor: 'rgba(56,189,248,0.16)', borderWidth: 1, borderColor: 'rgba(56,189,248,0.4)' },
  destLabel: { fontFamily: FONTS.medium, fontSize: 14, color: COLORS.text },
  sendBtn: { marginTop: 12, backgroundColor: COLORS.primary, borderRadius: 14, paddingVertical: 14, alignItems: 'center' },
  sendText: { fontFamily: FONTS.semiBold, fontSize: 15, color: '#0B1220' },
});
```
Check `useDmThreads()` thread shape in `hooks/useDm.ts:11` — the Explore report says threads carry the other user's `public_profiles` row; adjust `t.other` to the real property name. Check `useGroups()` group row has `id`/`name`.

- [ ] **Step 4: Render cards in the three surfaces.**
  - `PostCard.tsx`: after the content `<Text>` (line ~79) and before the `image_url` block, add `{post.card ? <ShareCardView card={post.card} /> : null}` (+ import).
  - `ChatScreen.tsx`: locate the message-bubble render (the `renderItem`/map over `messages`); inside the bubble, after the text, add `{item.card ? <ShareCardView card={item.card} /> : null}`. When `content === ''` and `card` exists, skip rendering the empty text node.
  - `DmChatScreen.tsx`: same pattern for `dm_messages`.

- [ ] **Step 5: Badge share entry point.** In `AchievementsScreen.tsx`: only for unlocked badges belonging to the current user (`route.params?.userId` empty or equal to own id), add a small share icon (`Share2` from lucide) on the badge row/detail; pressing sets state `shareCard = { type: 'badge', v: 1, badge_id: achievement.id }` and opens `<ShareSheet visible={!!shareCard} card={shareCard} onClose={() => setShareCard(null)} />`.

- [ ] **Step 6: Verify** — `cd mobile && npx tsc --noEmit` → exit 0. Manual: in Expo (`npm start`), share a badge to the group "Dragon Тим" as gogevgelija@gmail.com, confirm the card renders in the group feed; DB check: `SELECT card FROM posts WHERE card IS NOT NULL ORDER BY created_at DESC LIMIT 1;` returns the badge card.

---

### Task 5: Nutrition depth — food search, macro bars, goals editor, weekly view

**Files:**
- Create: `mobile/src/hooks/useFoods.ts`
- Create: `mobile/src/hooks/useNutritionWeek.ts`
- Modify: `mobile/src/hooks/useNutrition.ts` (macro totals)
- Modify: `mobile/src/screens/nutrition/NutritionScreen.tsx`

**Interfaces:**
- Consumes: `foods` table (Tasks 1–2), `Food` type (Task 3), `useNutrition` (existing), `refreshProfile()` from AuthContext.
- Produces:
  - `useFoods()` → `{ results: Food[], search(q: string): void, loading }` (debounced ilike search).
  - `useNutritionWeek()` → `{ days: { date: string; calories: number; protein: number; carbs: number; fat: number }[], loading }` (last 7 local dates, zero-filled).
  - `useNutrition` additionally returns `totals: { protein: number; carbs: number; fat: number }`.

- [ ] **Step 1: Create `hooks/useFoods.ts`:**

```ts
import { useRef, useState } from 'react';
import { supabase } from '../services/supabase';
import { Food } from '../types/database';

export const useFoods = () => {
  const [results, setResults] = useState<Food[]>([]);
  const [loading, setLoading] = useState(false);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);

  const search = (q: string) => {
    if (timer.current) clearTimeout(timer.current);
    const query = q.trim();
    if (query.length < 2) {
      setResults([]);
      return;
    }
    timer.current = setTimeout(async () => {
      setLoading(true);
      const { data } = await supabase
        .from('foods')
        .select('*')
        .ilike('name_mk', `%${query}%`)
        .order('name_mk')
        .limit(15);
      setResults(data ?? []);
      setLoading(false);
    }, 250);
  };

  return { results, search, loading };
};
```

- [ ] **Step 2: Macro totals in `useNutrition.ts`.** Where `totalCalories` is computed (line ~44), also compute and return:

```ts
const totals = (data || []).reduce(
  (acc, e) => ({
    protein: acc.protein + (e.protein_g ?? 0),
    carbs: acc.carbs + (e.carbs_g ?? 0),
    fat: acc.fat + (e.fat_g ?? 0),
  }),
  { protein: 0, carbs: 0, fat: 0 }
);
```
Store in state `macroTotals` and include in the hook's return object.

- [ ] **Step 3: Create `hooks/useNutritionWeek.ts`:**

```ts
import { useEffect, useState } from 'react';
import { supabase } from '../services/supabase';
import { useAuthContext } from '../contexts/AuthContext';
import { localDateString } from '../utils/formatters';

export interface DayTotals { date: string; calories: number; protein: number; carbs: number; fat: number }

export const useNutritionWeek = () => {
  const { user } = useAuthContext();
  const [days, setDays] = useState<DayTotals[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    if (!user) return;
    (async () => {
      const dates: string[] = [];
      for (let i = 6; i >= 0; i--) {
        const d = new Date();
        d.setDate(d.getDate() - i);
        dates.push(localDateString(d));
      }
      const { data } = await supabase
        .from('nutrition_entries')
        .select('eaten_at, calories, protein_g, carbs_g, fat_g')
        .eq('user_id', user.id)
        .gte('eaten_at', dates[0]);
      const byDate = new Map(dates.map((dt) => [dt, { date: dt, calories: 0, protein: 0, carbs: 0, fat: 0 }]));
      (data ?? []).forEach((e) => {
        const day = byDate.get(e.eaten_at);
        if (!day) return;
        day.calories += e.calories;
        day.protein += e.protein_g ?? 0;
        day.carbs += e.carbs_g ?? 0;
        day.fat += e.fat_g ?? 0;
      });
      setDays([...byDate.values()]);
      setLoading(false);
    })();
  }, [user]);

  return { days, loading };
};
```
Check `localDateString`'s signature in `utils/formatters.ts` — if it takes no argument, add an optional `Date` parameter there (defaulting to `new Date()`), keeping existing callers working.

- [ ] **Step 4: Add-meal sheet — food search segment.** In `NutritionScreen.tsx`'s add-meal `Modal`, add a two-segment toggle at the top: `'Пребарај' | 'Рачно'` (local state, default `'Пребарај'`). Segment `Рачно` = existing fields unchanged. Segment `Пребарај`:
  - `TextInput` "Пребарај храна…" wired to `useFoods().search`
  - result rows: name + `${kcal_per_100} кал / 100 г`; tap selects the food
  - when selected: show food name + `TextInput` "Грами" (numeric, default 100) + live computed line `{kcal} кал · П {p} г · Ј {c} г · М {f} г` where each = `per_100 * grams / 100` rounded to 1 decimal
  - submit calls the existing `addEntry({ name: \`${food.name_mk} ${grams} г\`, calories: Math.round(kcal), protein_g, carbs_g, fat_g })`.

- [ ] **Step 5: Macro bars + goals editor.** Under the existing calorie total/goal block:
  - Three rows (Протеини / Јаглехидрати / Масти): `{current} / {goal} г` + thin progress bar (reuse the `goalBarFill` bar style; over 100% = `COLORS.error` if such token exists, else the red used by the calorie bar). Hide a row's goal part when that goal is null.
  - Make the whole totals block pressable → opens a new "Цели" `Modal` + `GlassSheet` with four numeric inputs (Калории, Протеини г, Јаглехидрати г, Масти г) prefilled from `profile`; save runs:
    ```ts
    await supabase.from('profiles').update({
      daily_calorie_goal: cal || null,
      daily_protein_goal: protein || null,
      daily_carbs_goal: carbs || null,
      daily_fat_goal: fat || null,
    }).eq('id', user.id);
    await refreshProfile();
    ```

- [ ] **Step 6: Weekly section.** Below the entries list (still inside the scroll), add "Оваа недела": 7 vertical bars (plain `View`s, height proportional to calories, max bar = week max; bar color `COLORS.primary` at 100% for the max-goal-respecting days, `rgba(56,189,248,0.35)` otherwise; day initials П В С Ч П С Н under bars) + a summary line `Просек: {avgCal} кал · П {avgP} г · Ј {avgC} г · М {avgF} г` from `useNutritionWeek`.

- [ ] **Step 7: Verify** — `npx tsc --noEmit` → 0. Manual at 360×800: search "пилешко", add 150 г, totals + macro bars update; set macro goals and confirm they persist after app reload; weekly bars render.

---

### Task 6: Client meal plan — "Мој план" on Nutrition screen

**Files:**
- Create: `mobile/src/hooks/useMealPlan.ts`
- Modify: `mobile/src/screens/nutrition/NutritionScreen.tsx` (plan section + week modal)

**Interfaces:**
- Consumes: `meal_plan_assignments`, `meal_plans`, `meal_plan_items`, `nutrition_entries.meal_plan_item_id` (Task 1); `MealPlanItem`, `MEAL_SLOTS` (Task 3); `useNutrition().refetch`.
- Produces: `useMealPlan()` → `{ plan: MealPlan | null, items: MealPlanItem[], todayItems: MealPlanItem[], checkedItemIds: Set<string>, checkOff(item): Promise<{success}>, unCheck(item): Promise<{success}>, loading, refetch }`.

- [ ] **Step 1: Create `hooks/useMealPlan.ts`:**

```ts
import { useCallback, useEffect, useState } from 'react';
import { supabase } from '../services/supabase';
import { MealPlan, MealPlanItem } from '../types/database';
import { useAuthContext } from '../contexts/AuthContext';
import { localDateString } from '../utils/formatters';

const todayWeekday = () => (new Date().getDay() + 6) % 7; // Monday = 0

export const useMealPlan = () => {
  const { user } = useAuthContext();
  const [plan, setPlan] = useState<MealPlan | null>(null);
  const [items, setItems] = useState<MealPlanItem[]>([]);
  const [checkedItemIds, setCheckedItemIds] = useState<Set<string>>(new Set());
  const [loading, setLoading] = useState(true);

  const refetch = useCallback(async () => {
    if (!user) return;
    setLoading(true);
    const { data: assignment } = await supabase
      .from('meal_plan_assignments')
      .select('plan_id')
      .eq('user_id', user.id)
      .eq('is_active', true)
      .maybeSingle();
    if (!assignment) {
      setPlan(null); setItems([]); setCheckedItemIds(new Set()); setLoading(false);
      return;
    }
    const [{ data: planRow }, { data: itemRows }, { data: todayEntries }] = await Promise.all([
      supabase.from('meal_plans').select('*').eq('id', assignment.plan_id).single(),
      supabase.from('meal_plan_items').select('*').eq('plan_id', assignment.plan_id)
        .order('weekday').order('sort_order'),
      supabase.from('nutrition_entries').select('meal_plan_item_id')
        .eq('user_id', user.id).eq('eaten_at', localDateString())
        .not('meal_plan_item_id', 'is', null),
    ]);
    setPlan(planRow ?? null);
    setItems(itemRows ?? []);
    setCheckedItemIds(new Set((todayEntries ?? []).map((e) => e.meal_plan_item_id as string)));
    setLoading(false);
  }, [user]);

  useEffect(() => { refetch(); }, [refetch]);

  const checkOff = async (item: MealPlanItem) => {
    if (!user) return { success: false };
    const { error } = await supabase.from('nutrition_entries').insert({
      user_id: user.id,
      eaten_at: localDateString(),
      name: item.name,
      calories: item.calories,
      protein_g: item.protein_g,
      carbs_g: item.carbs_g,
      fat_g: item.fat_g,
      meal_plan_item_id: item.id,
    });
    if (!error) setCheckedItemIds((prev) => new Set(prev).add(item.id));
    return { success: !error };
  };

  const unCheck = async (item: MealPlanItem) => {
    if (!user) return { success: false };
    const { error } = await supabase.from('nutrition_entries').delete()
      .eq('user_id', user.id).eq('eaten_at', localDateString())
      .eq('meal_plan_item_id', item.id);
    if (!error) {
      setCheckedItemIds((prev) => {
        const next = new Set(prev);
        next.delete(item.id);
        return next;
      });
    }
    return { success: !error };
  };

  const todayItems = items.filter((i) => i.weekday === todayWeekday());

  return { plan, items, todayItems, checkedItemIds, checkOff, unCheck, loading, refetch };
};
```

- [ ] **Step 2: Plan section in `NutritionScreen.tsx`.** Above the entries list (below quick-add), only when `plan` exists AND viewing today: card "Мој план — денес" with `plan.name` subtitle, items grouped by `MEAL_SLOTS` order (skip empty slots). Each row: slot label (small caps), item name, `{calories} кал`, and a check button — unchecked = circle outline, checked = filled check (`CheckCircle2`/`Circle` from lucide). Press: `await (checked ? unCheck : checkOff)(item); nutritionRefetch();` so diary totals update. Footer link "Цела недела →" opens a `Modal` + `GlassSheet` listing all 7 weekdays (Понеделник…Недела) with their items read-only (name + macros per item, day header bold).

- [ ] **Step 3: Verify** — `npx tsc --noEmit` → 0. Full flow needs Task 8's builder; for now insert a plan by SQL (management API):

```sql
WITH t AS (SELECT id FROM profiles WHERE is_trainer = true LIMIT 1),
     c AS (SELECT id FROM profiles WHERE email = 'gogevgelija@gmail.com'),
     p AS (INSERT INTO meal_plans (name, created_by) SELECT 'Тест план', t.id FROM t RETURNING id)
INSERT INTO meal_plan_assignments (plan_id, user_id, assigned_by)
SELECT p.id, c.id, t.id FROM p, c, t;
-- then add one item for every weekday/slot as needed:
INSERT INTO meal_plan_items (plan_id, weekday, slot, name, calories, protein_g)
SELECT id, d, 'појадок', 'Овесна каша со банана', 420, 15 FROM meal_plans, generate_series(0,6) d WHERE name = 'Тест план';
```
Then in the app: section shows today's items; tapping "check" adds a diary entry (calories jump by 420); unchecking removes it. DB check: `SELECT meal_plan_item_id FROM nutrition_entries WHERE meal_plan_item_id IS NOT NULL;`

---

### Task 7: Measurements — hook, Progress section, trends, share

**Files:**
- Create: `mobile/src/hooks/useMeasurements.ts`
- Create: `mobile/src/components/progress/MeasurementsCard.tsx`
- Modify: `mobile/src/screens/progress/ProgressScreen.tsx` (mount section between weight chart and photos)

**Interfaces:**
- Consumes: `body_measurements` table (existing, premium-gated writes), `BodyMeasurement` type (existing in `types/database.ts`), `TrendLineChart` (Task 3), `ShareSheet` (Task 4).
- Produces:
  - `useMeasurements(userId?: string)` → `{ entries: BodyMeasurement[], latest, addMeasurement(values: Partial<BodyMeasurement>): Promise<{success, error?}>, loading, refetch }` (ascending by date; `userId` param lets the trainer reuse it in Task 12).
  - `MEASUREMENT_FIELDS`: `{ key: keyof BodyMeasurement; label: string }[]` for the 7 cm columns, exported from the hook file.

- [ ] **Step 1: Create `hooks/useMeasurements.ts`:**

```ts
import { useCallback, useEffect, useState } from 'react';
import { supabase } from '../services/supabase';
import { BodyMeasurement } from '../types/database';
import { useAuthContext } from '../contexts/AuthContext';
import { localDateString } from '../utils/formatters';

export const MEASUREMENT_FIELDS = [
  { key: 'chest_cm', label: 'Гради' },
  { key: 'waist_cm', label: 'Половина' },
  { key: 'hips_cm', label: 'Колкови' },
  { key: 'left_arm_cm', label: 'Лева рака' },
  { key: 'right_arm_cm', label: 'Десна рака' },
  { key: 'left_leg_cm', label: 'Лева нога' },
  { key: 'right_leg_cm', label: 'Десна нога' },
] as const;
export type MeasurementKey = (typeof MEASUREMENT_FIELDS)[number]['key'];

export const useMeasurements = (userId?: string) => {
  const { user } = useAuthContext();
  const targetId = userId ?? user?.id;
  const [entries, setEntries] = useState<BodyMeasurement[]>([]);
  const [loading, setLoading] = useState(true);

  const refetch = useCallback(async () => {
    if (!targetId) return;
    setLoading(true);
    const { data } = await supabase
      .from('body_measurements')
      .select('*')
      .eq('user_id', targetId)
      .order('date', { ascending: true });
    setEntries(data ?? []);
    setLoading(false);
  }, [targetId]);

  useEffect(() => { refetch(); }, [refetch]);

  const addMeasurement = async (values: Partial<Record<MeasurementKey, number>>) => {
    if (!user) return { success: false, error: 'Не сте најавени' };
    const { error } = await supabase.from('body_measurements').upsert(
      { user_id: user.id, date: localDateString(), ...values },
      { onConflict: 'user_id,date' }
    );
    if (!error) await refetch();
    return { success: !error, error: error?.message };
  };

  const latest = entries.length ? entries[entries.length - 1] : null;
  return { entries, latest, addMeasurement, loading, refetch };
};
```

- [ ] **Step 2: Create `components/progress/MeasurementsCard.tsx`.** Props: `{ userId?: string; readOnly?: boolean }`. Renders a glass card "Мерења":
  - 7 rows from `MEASUREMENT_FIELDS`: label, latest value (`{v} см` or `—`), delta vs first entry (`↑`/`↓` styled text, green if toward goal is unknowable — use neutral `#7DD3FC` for negative and `COLORS.textSecondary` for positive)
  - tapping a row with ≥2 non-null values expands a `TrendLineChart` inline under it (`points = entries.filter(e => e[key] != null).map(e => ({ date: e.date, value: e[key]! }))`, `unit: 'см'`); tap again collapses; only one expanded at a time
  - a share icon on each expanded row → `ShareSheet` with `{ type: 'measurement', v: 1, label, value_cm: latest, delta_cm: latest - first }`
  - when `!readOnly`: "Додади мерења" button → `Modal` + `GlassSheet` with 7 numeric inputs (prefilled from `latest`), save → `addMeasurement(parsedValues)`; keep inputs optional (skip empty).
  - Free-tier: if the insert errors with RLS (`42501`), show Alert "Мерењата се дел од премиум." and offer `navigation.navigate('Upgrade')`.

- [ ] **Step 3: Mount in `ProgressScreen.tsx`** between the weight-chart card and the photos section: `<MeasurementsCard />`.

- [ ] **Step 3b: Weight share entry point.** In the existing weight-chart card header on `ProgressScreen.tsx`, add a share icon (`Share2` from lucide), visible when `entries.length > 0`. It opens `ShareSheet` with:

```ts
const latestW = latestEntry!.weight_kg;
const firstW = entries[entries.length - 1].weight_kg; // entries are date-desc in useProgress
const card = {
  type: 'weight' as const, v: 1 as const,
  weight_kg: latestW,
  delta_kg: entries.length > 1 ? Number((latestW - firstW).toFixed(1)) : null,
  period_label: 'од почеток',
};
```

- [ ] **Step 4: Verify** — `npx tsc --noEmit` → 0. Manual as demo user: add measurements twice (change waist), row shows delta, tap opens chart, share to trainer works (`SELECT card FROM messages WHERE card IS NOT NULL LIMIT 1;`).

---

### Task 8: Trainer meal plans — builder, library segment, assignment, compliance

**Files:**
- Create: `mobile/src/hooks/useMealPlanBuilder.ts`
- Create: `mobile/src/screens/trainer/MealPlanBuilderScreen.tsx`
- Modify: `mobile/src/navigation/TrainerNavigator.tsx` (3rd library segment "Исхрана")
- Modify: `mobile/src/screens/trainer/TrainerClientDetailScreen.tsx` (assign + compliance)

**Interfaces:**
- Consumes: meal plan tables (Task 1), `useFoods` (Task 5), `MealPlanItem`/`MEAL_SLOTS` (Task 3).
- Produces: `useMealPlanBuilder()` → `{ plans, itemsFor(planId): MealPlanItem[], createPlan(name), deletePlan(id), addItem(input), updateItem(id, patch), deleteItem(id), copyDay(planId, fromWeekday, toWeekday), assign(planId, userId), unassign(userId), complianceFor(userId): Promise<{eaten: number; planned: number}>, loading, refetch }`.

- [ ] **Step 1: Create `hooks/useMealPlanBuilder.ts`.** Full CRUD against the three tables; trainer RLS covers all writes:

```ts
import { useCallback, useEffect, useState } from 'react';
import { supabase } from '../services/supabase';
import { MealPlan, MealPlanItem, MealSlot } from '../types/database';
import { useAuthContext } from '../contexts/AuthContext';
import { localDateString } from '../utils/formatters';

export const useMealPlanBuilder = () => {
  const { user } = useAuthContext();
  const [plans, setPlans] = useState<MealPlan[]>([]);
  const [items, setItems] = useState<MealPlanItem[]>([]);
  const [loading, setLoading] = useState(true);

  const refetch = useCallback(async () => {
    setLoading(true);
    const [{ data: planRows }, { data: itemRows }] = await Promise.all([
      supabase.from('meal_plans').select('*').order('created_at', { ascending: false }),
      supabase.from('meal_plan_items').select('*').order('weekday').order('sort_order'),
    ]);
    setPlans(planRows ?? []);
    setItems(itemRows ?? []);
    setLoading(false);
  }, []);

  useEffect(() => { refetch(); }, [refetch]);

  const itemsFor = (planId: string) => items.filter((i) => i.plan_id === planId);

  const createPlan = async (name: string) => {
    if (!user) return { success: false };
    const { error } = await supabase.from('meal_plans').insert({ name, created_by: user.id });
    if (!error) await refetch();
    return { success: !error, error: error?.message };
  };

  const deletePlan = async (id: string) => {
    const { error } = await supabase.from('meal_plans').delete().eq('id', id);
    if (!error) await refetch();
    return { success: !error };
  };

  const addItem = async (input: {
    plan_id: string; weekday: number; slot: MealSlot; name: string;
    calories: number; protein_g?: number | null; carbs_g?: number | null; fat_g?: number | null; notes?: string;
  }) => {
    const sort_order = itemsFor(input.plan_id).filter(
      (i) => i.weekday === input.weekday && i.slot === input.slot
    ).length;
    const { error } = await supabase.from('meal_plan_items').insert({ ...input, sort_order });
    if (!error) await refetch();
    return { success: !error, error: error?.message };
  };

  const updateItem = async (id: string, patch: Partial<MealPlanItem>) => {
    const { error } = await supabase.from('meal_plan_items').update(patch).eq('id', id);
    if (!error) await refetch();
    return { success: !error };
  };

  const deleteItem = async (id: string) => {
    const { error } = await supabase.from('meal_plan_items').delete().eq('id', id);
    if (!error) await refetch();
    return { success: !error };
  };

  const copyDay = async (planId: string, fromWeekday: number, toWeekday: number) => {
    const source = itemsFor(planId).filter((i) => i.weekday === fromWeekday);
    await supabase.from('meal_plan_items').delete().eq('plan_id', planId).eq('weekday', toWeekday);
    if (source.length) {
      const { error } = await supabase.from('meal_plan_items').insert(
        source.map(({ id, created_at, ...rest }) => ({ ...rest, weekday: toWeekday }))
      );
      if (error) return { success: false, error: error.message };
    }
    await refetch();
    return { success: true };
  };

  const assign = async (planId: string, userId: string) => {
    if (!user) return { success: false };
    await supabase.from('meal_plan_assignments').update({ is_active: false })
      .eq('user_id', userId).eq('is_active', true);
    const { error } = await supabase.from('meal_plan_assignments').insert({
      plan_id: planId, user_id: userId, assigned_by: user.id,
    });
    return { success: !error, error: error?.message };
  };

  const unassign = async (userId: string) => {
    const { error } = await supabase.from('meal_plan_assignments').update({ is_active: false })
      .eq('user_id', userId).eq('is_active', true);
    return { success: !error };
  };

  /** eaten vs planned meals for the current week (Mon..today) */
  const complianceFor = async (userId: string) => {
    const { data: assignment } = await supabase.from('meal_plan_assignments')
      .select('plan_id').eq('user_id', userId).eq('is_active', true).maybeSingle();
    if (!assignment) return { eaten: 0, planned: 0 };
    const todayWd = (new Date().getDay() + 6) % 7;
    const monday = new Date();
    monday.setDate(monday.getDate() - todayWd);
    const { data: planItems } = await supabase.from('meal_plan_items')
      .select('id, weekday').eq('plan_id', assignment.plan_id).lte('weekday', todayWd);
    const { data: eatenRows } = await supabase.from('nutrition_entries')
      .select('id').eq('user_id', userId)
      .gte('eaten_at', localDateString(monday))
      .not('meal_plan_item_id', 'is', null);
    return { eaten: (eatenRows ?? []).length, planned: (planItems ?? []).length };
  };

  return { plans, itemsFor, createPlan, deletePlan, addItem, updateItem, deleteItem, copyDay, assign, unassign, complianceFor, loading, refetch };
};
```

- [ ] **Step 2: Create `screens/trainer/MealPlanBuilderScreen.tsx`** (rendered as a plain component inside the library tab, like `ExerciseEditorScreen` / `ProgramBuilderScreen` — study `ProgramBuilderScreen.tsx` first and copy its layout conventions):
  - top: plan list (name + item count + delete with confirm) + "Нов план" input/button
  - selecting a plan opens the editor below: weekday chips (Пон Вто Сре Чет Пет Саб Нед) → for the picked day, 4 slot sections (`MEAL_SLOTS`); each shows its items (name, `{кал} кал`, edit/delete icons) and an "Додади оброк" button
  - add/edit item = `Modal` + `GlassSheet` with the SAME two segments as the client add-meal sheet (`Пребарај` via `useFoods` with grams, or `Рачно` name+calories+macros+notes)
  - "Копирај ден" button → picker of source day → `copyDay(planId, from, selectedDay)` with confirm (it replaces the target day).

- [ ] **Step 3: Library segment.** In `TrainerNavigator.tsx`'s `TrainerLibraryScreen` (lines 34-62): change segment state to `'exercises' | 'programs' | 'meals'`, add third button "Исхрана", render `<MealPlanBuilderScreen />` when `'meals'`. Keep the existing `marginHorizontal: 20` on the segment row.

- [ ] **Step 4: Assign + compliance in `TrainerClientDetailScreen.tsx`.** New card "План за исхрана" under the program-assignment card:
  - shows current assignment (plan name) or "Нема доделен план"
  - "Додели план за исхрана" → list of `plans` (from `useMealPlanBuilder`) → confirm → `assign(planId, clientId)`; "Отстрани" → `unassign(clientId)`
  - compliance line loaded via `complianceFor(clientId)` on mount: "Оваа недела: {eaten}/{planned} оброци".

- [ ] **Step 5: Verify** — `npx tsc --noEmit` → 0. Manual as trainer (coachdragonn@gmail.com): create plan "Летен режим", add breakfast via food search, copy Monday to Tuesday, assign to Гоге; as client: plan appears on Nutrition, check off an item; back as trainer: compliance shows 1/N. Delete the Task 6 SQL test plan (`DELETE FROM meal_plans WHERE name = 'Тест план';`).

---

### Task 9: Strength history + PRs — hooks, ExerciseDetail chart, Рекорди section

**Files:**
- Create: `mobile/src/hooks/useExerciseHistory.ts`
- Modify: `mobile/src/screens/exercises/ExerciseDetailScreen.tsx` (Прогрес section)
- Modify: `mobile/src/screens/progress/ProgressScreen.tsx` (Рекорди section)

**Interfaces:**
- Consumes: RPCs `get_exercise_history`, `get_prs` (Task 1); `TrendLineChart` (Task 3); `ShareSheet` (Task 4); types `PrRecord`, `ExerciseHistoryPoint` (Task 3).
- Produces:
  - `useExerciseHistory(exerciseId: string, userId?: string)` → `{ history: ExerciseHistoryPoint[], best: ExerciseHistoryPoint | null, loading }`
  - `usePrs(userId?: string)` → `{ prs: PrRecord[], loading, refetch }` (same file).

- [ ] **Step 1: Create `hooks/useExerciseHistory.ts`:**

```ts
import { useCallback, useEffect, useState } from 'react';
import { supabase } from '../services/supabase';
import { ExerciseHistoryPoint, PrRecord } from '../types/database';

export const useExerciseHistory = (exerciseId: string, userId?: string) => {
  const [history, setHistory] = useState<ExerciseHistoryPoint[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    (async () => {
      const { data } = await supabase.rpc('get_exercise_history', {
        p_exercise_id: exerciseId,
        p_user_id: userId ?? null,
      });
      setHistory(data ?? []);
      setLoading(false);
    })();
  }, [exerciseId, userId]);

  const best = history.reduce<ExerciseHistoryPoint | null>(
    (acc, p) =>
      !acc ||
      p.top_weight_kg > acc.top_weight_kg ||
      (p.top_weight_kg === acc.top_weight_kg && p.top_reps > acc.top_reps)
        ? p
        : acc,
    null
  );

  return { history, best, loading };
};

export const usePrs = (userId?: string) => {
  const [prs, setPrs] = useState<PrRecord[]>([]);
  const [loading, setLoading] = useState(true);

  const refetch = useCallback(async () => {
    setLoading(true);
    const { data } = await supabase.rpc('get_prs', { p_user_id: userId ?? null });
    setPrs(data ?? []);
    setLoading(false);
  }, [userId]);

  useEffect(() => { refetch(); }, [refetch]);

  return { prs, loading, refetch };
};
```

- [ ] **Step 2: ExerciseDetail "Прогрес" section.** In `ExerciseDetailScreen.tsx`, below the existing description/video content, add a glass card "Твој прогрес" rendered only when `history.length > 0`:
  - `TrendLineChart` with `points={history.map(h => ({ date: h.logged_at, value: h.top_weight_kg }))}` and `unit="кг"`
  - line "Најдобро: {best.top_weight_kg} кг × {best.top_reps} ({date})"
  - share icon → `ShareSheet` with card `{ type: 'pr', v: 1, exercise_name, weight_kg: best.top_weight_kg, reps: best.top_reps, date: best.logged_at, prev_weight_kg: null }`. Get `exercise_name` from the screen's already-loaded exercise (`name_mk`).

- [ ] **Step 3: ProgressScreen "Рекорди" section.** After the measurements card (Task 7), a glass card "Рекорди" using `usePrs()`: rows sorted by `achieved_at` desc — exercise name, `{best_weight_kg} кг × {best_reps}`, date, share icon per row (same `pr` card as above). Empty state: "Заврши тренинзи со тежини за да добиеш рекорди."

- [ ] **Step 4: Verify** — `npx tsc --noEmit` → 0. SQL check the RPC directly: `SELECT * FROM get_prs('<demo-user-uuid>');` (as service role it needs the explicit param) returns rows from the demo seed logs. Manual: open Бенч прес detail → chart renders; Progress → Рекорди lists exercises; share a PR to the group.

---

### Task 10: Workout completion summary + PR detection + share

**Files:**
- Modify: `mobile/src/screens/workout/WorkoutExecutionScreen.tsx`

**Interfaces:**
- Consumes: `saveWorkoutLog` internals (lines 263-312), `usePrs` (Task 9), `ShareSheet`/`ShareCard` (Tasks 3-4).
- Produces: post-save summary modal with share; no API changes.

- [ ] **Step 1: Capture pre-workout bests.** On mount (after exercises load), fetch current PRs once: `const { prs } = usePrs();` and keep in a ref keyed by `exercise_id`.

- [ ] **Step 2: Build the summary.** In `saveWorkoutLog`, after the inserts succeed, compute:

```ts
const durationMin = Math.max(1, Math.round((Date.now() - new Date(startTime).getTime()) / 60000));
const allSets = Object.values(exerciseLogs).flat();
const totalKg = allSets.reduce((s, x) => s + x.weight_kg * x.reps, 0);
const newPrs = Object.entries(exerciseLogs).flatMap(([exerciseId, sets]) => {
  const top = sets.filter((s) => s.weight_kg > 0)
    .sort((a, b) => b.weight_kg - a.weight_kg || b.reps - a.reps)[0];
  if (!top) return [];
  const prev = prsByExercise.current.get(exerciseId);
  if (!prev || top.weight_kg > prev.best_weight_kg) {
    return [{ exercise_name: exerciseNameById(exerciseId), weight_kg: top.weight_kg, reps: top.reps, prev_weight_kg: prev?.best_weight_kg ?? null }];
  }
  return [];
});
```
(`exerciseNameById` = lookup in the screen's already-loaded exercise list.)

- [ ] **Step 3: Replace the success `Alert` (lines ~300-303) with a summary modal.** State `summary: {...} | null`; when set, render a `Modal` + `GlassSheet`: title "Тренингот е зачуван", stats rows (Времетраење, Вежби, Вкупно кг), PR lines ("Нов рекорд: Бенч прес 80 кг × 5"), and two buttons — "Сподели" (opens `ShareSheet` with a `workout_summary` card carrying `prs: newPrs`) and "Готово" (runs the existing `navigation.reset({ index: 0, routes: [{ name: 'Main' }] })`). The reset must run only from "Готово" (and after ShareSheet closes, return to the summary modal, not the app).

- [ ] **Step 4: Verify** — `npx tsc --noEmit` → 0. Manual: run a workout, log a heavier top set than the demo history, finish → summary shows the PR → share to trainer → card visible in trainer inbox thread.

---

### Task 11: Photos screen + compare + share

**Files:**
- Create: `mobile/src/screens/progress/ProgressPhotosScreen.tsx`
- Modify: `mobile/src/hooks/useProgressPhotos.ts` (add `deletePhoto`, accept `userId` for trainer read)
- Modify: `mobile/src/navigation/types.ts` (route `ProgressPhotos: { userId?: string } | undefined`)
- Modify: `mobile/src/navigation/AppNavigator.tsx` (register screen)
- Modify: `mobile/src/screens/progress/ProgressScreen.tsx` ("Види ги сите" link on the photos section)

**Interfaces:**
- Consumes: `useProgressPhotos` (existing: `photos`, `addPhoto(type)`, bucket `progress-photos`), `ShareSheet` (Task 4), `useProgress` entries for weight-at-date.
- Produces: `useProgressPhotos(userId?: string)` adds `deletePhoto(photo: ProgressPhoto)`; route `ProgressPhotos`.

- [ ] **Step 1: Extend `useProgressPhotos.ts`.** Add optional `userId` param (fetch for that user instead of self — trainer RLS permits; hide upload when viewing someone else). Add:

```ts
const deletePhoto = async (photo: ProgressPhoto) => {
  if (!user || photo.user_id !== user.id) return { success: false };
  await supabase.storage.from(PHOTOS_BUCKET).remove([photo.storage_path]);
  const { error } = await supabase.from('progress_photos').delete().eq('id', photo.id);
  if (!error) setPhotos((prev) => prev.filter((p) => p.id !== photo.id));
  return { success: !error };
};
```
Also add a signed-URL helper used when sharing (photos are private):

```ts
const signedUrl = async (storagePath: string) => {
  const { data } = await supabase.storage
    .from(PHOTOS_BUCKET)
    .createSignedUrl(storagePath, 60 * 60 * 24 * 365); // 1 year
  return data?.signedUrl ?? null;
};
```
Return both from the hook.

- [ ] **Step 2: Create `ProgressPhotosScreen.tsx`.** Stack screen (`SafeAreaView` + `AmbientBackground` + back arrow, per Global Constraints). Route params `{ userId?: string }` (trainer passes a client id — then read-only). Content:
  - filter chips: Сите / Напред / Страна / Грб
  - photos in a 3-column grid grouped by month (section header "Јули 2026" — build MK month names manually, `Intl` mk is unavailable: `['Јануари','Февруари','Март','Април','Мај','Јуни','Јули','Август','Септември','Октомври','Ноември','Декември']`)
  - top-right "Спореди": enters selection mode — tap two photos (selection badge 1/2) → compare view: the two images side-by-side full-width, each captioned with `formatDateMK(taken_at)` and the nearest `progress_entries.weight_kg` within ±14 days (omit weight if none); "Сподели" button → creates signed URLs for both then opens `ShareSheet` with `{ type: 'photo_compare', v: 1, before_url, before_date, after_url, after_date }` (chronologically earlier photo = before). Include a caption under the button: "Споделените фотографии ќе бидат видливи за примачите."
  - own view: "Додади" button with photo-type picker (front/side/back) → existing `addPhoto(type)`; long-press a photo → delete confirm → `deletePhoto`.

- [ ] **Step 3: Register route.** `navigation/types.ts`: add `ProgressPhotos: { userId?: string } | undefined;` to `RootStackParamList`. `AppNavigator.tsx`: `<Stack.Screen name="ProgressPhotos" component={ProgressPhotosScreen} />` next to the other stack screens.

- [ ] **Step 4: Link from ProgressScreen.** In the photos section header add "Види ги сите →" → `navigation.navigate('ProgressPhotos')`.

- [ ] **Step 5: Verify** — `npx tsc --noEmit` → 0. Manual as demo user: add 2 photos, compare, share to group; opening the shared post shows both images (signed URLs work for the other demo user marko.demo@dragon.app).

---

### Task 12: Trainer client progress view

**Files:**
- Modify: `mobile/src/screens/trainer/TrainerClientDetailScreen.tsx`

**Interfaces:**
- Consumes: `TrendLineChart` (Task 3), `MeasurementsCard` with `userId`/`readOnly` (Task 7), `usePrs(userId)` (Task 9), `useProgressPhotos(userId)` (Task 11), existing weight query in this screen (`progress_entries`).

- [ ] **Step 1: Replace the "Мерења" latest-weight-only card** with a "Напредок" area of four stacked cards:
  1. **Тежина** — fetch this client's `progress_entries` (already partially queried in this screen) ascending, render `TrendLineChart` (`unit="кг"`) + latest value/delta line.
  2. **Мерења** — `<MeasurementsCard userId={clientId} readOnly />`.
  3. **Фотографии** — horizontal strip of the client's photos via `useProgressPhotos(clientId)` (label + date under each); "Отвори" → `navigation.navigate('ProgressPhotos', { userId: clientId })`.
  4. **Рекорди** — `usePrs(clientId)` rows (exercise, weight × reps, date), no share icons.

- [ ] **Step 2: Verify** — `npx tsc --noEmit` → 0. Manual as trainer: open Гоге's detail → all four cards render with the demo data; open photos full-screen; confirm no write actions are visible on another user's data.

---

### Task 13: Demo seed + final verification

**Files:**
- Create: `supabase/phase2c_demo_seed.sql`

**Interfaces:**
- Consumes: everything above; demo accounts gogevgelija@gmail.com (client), coachdragonn@gmail.com or trainer profile (`is_trainer = true`), existing exercises (Бенч прес etc. from demo data).

- [ ] **Step 1: Write `phase2c_demo_seed.sql`** — re-runnable (delete-then-insert scoped to demo rows):

```sql
-- DRAGON — Phase 2C demo seed. Re-runnable.
DO $$
DECLARE
  v_client UUID;
  v_trainer UUID;
  v_plan UUID;
BEGIN
  SELECT id INTO v_client FROM profiles WHERE email = 'gogevgelija@gmail.com';
  SELECT id INTO v_trainer FROM profiles WHERE is_trainer = true LIMIT 1;
  IF v_client IS NULL OR v_trainer IS NULL THEN RAISE EXCEPTION 'demo accounts missing'; END IF;

  -- macro goals
  UPDATE profiles SET daily_protein_goal = 160, daily_carbs_goal = 250, daily_fat_goal = 70
  WHERE id = v_client;

  -- meal plan
  DELETE FROM meal_plans WHERE name = 'Демо режим на исхрана';
  INSERT INTO meal_plans (name, description, created_by)
  VALUES ('Демо режим на исхрана', 'Балансиран план за градење мускули', v_trainer)
  RETURNING id INTO v_plan;

  INSERT INTO meal_plan_items (plan_id, weekday, slot, name, calories, protein_g, carbs_g, fat_g)
  SELECT v_plan, d.wd, m.slot, m.name, m.cal, m.p, m.c, m.f
  FROM generate_series(0, 6) AS d(wd)
  CROSS JOIN (VALUES
    ('појадок', 'Овесна каша со банана и путер од кикирики', 520, 18, 68, 18),
    ('ручек', 'Пилешки гради со ориз и салата', 650, 45, 70, 14),
    ('ужина', 'Грчки јогурт со ореви и мед', 320, 15, 25, 17),
    ('вечера', 'Печена риба со варен компир и брокула', 480, 35, 40, 16)
  ) AS m(slot, name, cal, p, c, f);

  UPDATE meal_plan_assignments SET is_active = false WHERE user_id = v_client AND is_active;
  INSERT INTO meal_plan_assignments (plan_id, user_id, assigned_by)
  VALUES (v_plan, v_client, v_trainer);

  -- check off today's breakfast (compliance + diary demo)
  DELETE FROM nutrition_entries WHERE user_id = v_client AND meal_plan_item_id IS NOT NULL AND eaten_at = CURRENT_DATE;
  INSERT INTO nutrition_entries (user_id, name, calories, protein_g, carbs_g, fat_g, eaten_at, meal_plan_item_id)
  SELECT v_client, i.name, i.calories, i.protein_g, i.carbs_g, i.fat_g, CURRENT_DATE, i.id
  FROM meal_plan_items i
  WHERE i.plan_id = v_plan
    AND i.weekday = (EXTRACT(ISODOW FROM CURRENT_DATE)::int - 1)
    AND i.slot = 'појадок';

  -- body measurements trend (3 dated entries; upsert on user+date)
  INSERT INTO body_measurements (user_id, date, chest_cm, waist_cm, hips_cm, left_arm_cm, right_arm_cm, left_leg_cm, right_leg_cm)
  VALUES
    (v_client, CURRENT_DATE - 60, 102, 92, 101, 36, 36.5, 58, 58),
    (v_client, CURRENT_DATE - 30, 103, 89, 100, 36.8, 37.2, 58.5, 58.5),
    (v_client, CURRENT_DATE, 104, 86.5, 99, 37.5, 38, 59, 59)
  ON CONFLICT (user_id, date) DO UPDATE SET
    chest_cm = EXCLUDED.chest_cm, waist_cm = EXCLUDED.waist_cm, hips_cm = EXCLUDED.hips_cm,
    left_arm_cm = EXCLUDED.left_arm_cm, right_arm_cm = EXCLUDED.right_arm_cm,
    left_leg_cm = EXCLUDED.left_leg_cm, right_leg_cm = EXCLUDED.right_leg_cm;
END $$;
```
Note: the existing `demo_seed.sql` already creates workout logs with progressively heavier sets — those feed `get_prs`/`get_exercise_history` without changes. If it doesn't (check by running `SELECT * FROM get_prs(v_client)` manually), add 3 dated `workout_logs` + `workout_log_exercises` rows with rising bench weights (60 → 70 → 80 kg) in this file, following the `sets_completed` shape `[{"set":1,"weight_kg":80,"reps":5}]`.

- [ ] **Step 2: Apply twice** (apply-pattern, `FILE=phase2c_demo_seed`). Expected `[]` both times.

- [ ] **Step 3: Full sweep** — `cd mobile && npx tsc --noEmit` → 0. Then start the app and walk both roles at 360×800:
  - client: Nutrition (plan section, check-off, macro bars, weekly, food search) → Progress (weight chart untouched, measurements + trends, Рекорди, photos link) → photos compare + share → ExerciseDetail chart → finish a workout → summary + PR share → Achievements badge share
  - trainer: Library → Исхрана builder → client detail (assign plan, compliance, progress cards) → inbox shows shared cards
  - social: group feed shows shared cards; DM share works.
  - Re-run BOTH `phase2c_depth.sql` and `foods_seed.sql` one more time (idempotency after data exists). Expected `[]`.

- [ ] **Step 4: Update project docs** — add a short "Phase 2C — Depth (July 2026)" section to `README.md` listing the new tables/RPCs and screens, so the next session has current state. Do NOT touch the stale PROGRESS.md.
