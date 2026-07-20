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

-- ============================================================
-- STORAGE: trainer read access to client progress photos
-- (table policy trainers_read_all_photos already exists; this
-- is the storage.objects counterpart so signed URLs work)
-- ============================================================
DROP POLICY IF EXISTS "trainers_read_progress_photo_objects" ON storage.objects;
CREATE POLICY "trainers_read_progress_photo_objects" ON storage.objects
FOR SELECT TO authenticated
USING (bucket_id = 'progress-photos' AND public.is_trainer());
