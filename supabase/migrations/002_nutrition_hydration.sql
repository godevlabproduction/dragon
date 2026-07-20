-- ============================================================
-- PERSONAL TRAINER APP - NUTRITION & HYDRATION
-- ============================================================
-- Adds manual nutrition logging and water intake tracking
-- ============================================================

-- ============================================================
-- NUTRITION_ENTRIES TABLE
-- ============================================================
-- Simple manual meal log

CREATE TABLE nutrition_entries (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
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

COMMENT ON TABLE nutrition_entries IS 'Manual meal log entries';

-- ============================================================
-- WATER_INTAKE TABLE
-- ============================================================
-- One row per tap (+250ml default); undo = delete last row

CREATE TABLE water_intake (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  amount_ml INTEGER NOT NULL CHECK (amount_ml > 0),
  logged_at DATE NOT NULL DEFAULT CURRENT_DATE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX idx_water_intake_user_date ON water_intake(user_id, logged_at);

COMMENT ON TABLE water_intake IS 'Water intake log; one row per tap (default +250ml), undo deletes last row';

-- ============================================================
-- RLS (ROW LEVEL SECURITY) POLICIES
-- ============================================================

ALTER TABLE nutrition_entries ENABLE ROW LEVEL SECURITY;
ALTER TABLE water_intake ENABLE ROW LEVEL SECURITY;

-- ============================================================
-- NUTRITION_ENTRIES POLICIES
-- ============================================================

-- Users: CRUD their own nutrition entries
CREATE POLICY "users_manage_own_nutrition_entries"
ON nutrition_entries FOR ALL
USING (user_id = auth.uid());

-- Trainers: read all nutrition entries
CREATE POLICY "trainers_read_all_nutrition_entries"
ON nutrition_entries FOR SELECT
USING (
  EXISTS (
    SELECT 1 FROM profiles
    WHERE id = auth.uid() AND is_trainer = true
  )
);

-- ============================================================
-- WATER_INTAKE POLICIES
-- ============================================================

-- Users: CRUD their own water intake
CREATE POLICY "users_manage_own_water_intake"
ON water_intake FOR ALL
USING (user_id = auth.uid());

-- Trainers: read all water intake
CREATE POLICY "trainers_read_all_water_intake"
ON water_intake FOR SELECT
USING (
  EXISTS (
    SELECT 1 FROM profiles
    WHERE id = auth.uid() AND is_trainer = true
  )
);
