-- ============================================================
-- DRAGON / PERSONAL TRAINER APP — FULL SETUP (NEW PROJECT)
-- ============================================================
-- Consolidates 001_initial_schema + 002_nutrition_hydration,
-- plus fixes and additions for the fresh Supabase project:
--   * SECURITY DEFINER helpers (is_trainer / user_tier) so the
--     profiles policies can't hit RLS recursion
--   * INSERT policy on profiles (the app creates its own profile
--     row at signup — see mobile/src/services/auth.ts ensureProfile)
--   * exercises.video_url column (Cloudflare R2 hosted videos);
--     youtube_url kept as fallback
--   * progress-photos storage bucket + policies
--   * realtime publication for chat messages
--
-- HOW TO RUN:
--   PART A: paste & run in the SQL Editor right after creating
--           the project.
--   PART B: FIRST create the trainer's user (Dashboard → Auth →
--           Add user, or sign up in the app), THEN edit the email
--           at the top of Part B and run it.
-- ============================================================


-- ████████████████████████████████████████████████████████████
-- PART A — SCHEMA, POLICIES, STORAGE  (run first)
-- ████████████████████████████████████████████████████████████

-- Extensions
CREATE EXTENSION IF NOT EXISTS "uuid-ossp";
CREATE EXTENSION IF NOT EXISTS "pg_net";

-- ============================================================
-- ENUMS
-- ============================================================

CREATE TYPE subscription_tier AS ENUM ('free', 'premium');
CREATE TYPE subscription_status AS ENUM ('active', 'canceled', 'expired', 'trial');
CREATE TYPE difficulty_level AS ENUM ('beginner', 'intermediate', 'advanced');
CREATE TYPE photo_type AS ENUM ('front', 'side', 'back');
CREATE TYPE device_type AS ENUM ('ios', 'android');

-- ============================================================
-- TABLES
-- ============================================================

CREATE TABLE profiles (
  id UUID PRIMARY KEY REFERENCES auth.users(id) ON DELETE CASCADE,
  email TEXT NOT NULL,
  username TEXT UNIQUE NOT NULL,
  full_name TEXT,
  subscription_tier subscription_tier NOT NULL DEFAULT 'free',
  subscription_status subscription_status NOT NULL DEFAULT 'trial',
  subscription_expires_at TIMESTAMPTZ,
  revenuecat_customer_id TEXT,
  is_trainer BOOLEAN NOT NULL DEFAULT false,
  avatar_url TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX idx_profiles_subscription ON profiles(subscription_tier, subscription_status);
CREATE INDEX idx_profiles_trainer ON profiles(is_trainer) WHERE is_trainer = true;
CREATE INDEX idx_profiles_revenuecat ON profiles(revenuecat_customer_id) WHERE revenuecat_customer_id IS NOT NULL;

COMMENT ON TABLE profiles IS 'User profiles - extends auth.users with app-specific data';
COMMENT ON COLUMN profiles.is_trainer IS 'TRUE for trainer accounts (admin access), FALSE for clients';

-- Exercise library. Videos: video_url (Cloudflare R2 MP4) preferred,
-- youtube_url as legacy/fallback. At least one should be set.
CREATE TABLE exercises (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  name_en TEXT NOT NULL,
  name_mk TEXT NOT NULL,
  description_mk TEXT,
  muscle_groups TEXT[] NOT NULL,
  difficulty difficulty_level NOT NULL DEFAULT 'beginner',
  youtube_url TEXT,
  video_url TEXT,
  thumbnail_url TEXT,
  is_starter_exercise BOOLEAN NOT NULL DEFAULT false,
  created_by UUID NOT NULL REFERENCES profiles(id) ON DELETE CASCADE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  CONSTRAINT exercise_has_video CHECK (youtube_url IS NOT NULL OR video_url IS NOT NULL)
);

CREATE INDEX idx_exercises_muscle_groups ON exercises USING GIN(muscle_groups);
CREATE INDEX idx_exercises_starter ON exercises(is_starter_exercise) WHERE is_starter_exercise = true;
CREATE INDEX idx_exercises_difficulty ON exercises(difficulty);

COMMENT ON COLUMN exercises.video_url IS 'Direct MP4 URL (Cloudflare R2)';
COMMENT ON COLUMN exercises.youtube_url IS 'Legacy/fallback YouTube URL';
COMMENT ON COLUMN exercises.is_starter_exercise IS 'TRUE = available to free tier users (max 20)';

CREATE TABLE programs (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  name TEXT NOT NULL,
  description TEXT,
  duration_weeks INT NOT NULL CHECK (duration_weeks > 0),
  days_per_week INT NOT NULL CHECK (days_per_week BETWEEN 1 AND 7),
  difficulty difficulty_level NOT NULL,
  is_starter BOOLEAN NOT NULL DEFAULT false,
  created_by UUID NOT NULL REFERENCES profiles(id) ON DELETE CASCADE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX idx_programs_starter ON programs(is_starter) WHERE is_starter = true;
CREATE INDEX idx_programs_difficulty ON programs(difficulty);

CREATE TABLE workouts (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  program_id UUID REFERENCES programs(id) ON DELETE SET NULL,
  name TEXT NOT NULL,
  description TEXT,
  estimated_duration_minutes INT,
  created_by UUID NOT NULL REFERENCES profiles(id) ON DELETE CASCADE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX idx_workouts_program ON workouts(program_id);

CREATE TABLE workout_exercises (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  workout_id UUID NOT NULL REFERENCES workouts(id) ON DELETE CASCADE,
  exercise_id UUID NOT NULL REFERENCES exercises(id) ON DELETE CASCADE,
  order_index INT NOT NULL,
  sets INT NOT NULL CHECK (sets > 0),
  reps TEXT NOT NULL,
  rest_seconds INT DEFAULT 60,
  notes TEXT
);

CREATE INDEX idx_workout_exercises_workout ON workout_exercises(workout_id, order_index);
CREATE INDEX idx_workout_exercises_exercise ON workout_exercises(exercise_id);

COMMENT ON COLUMN workout_exercises.reps IS 'Can be "8-10" or "12" or "AMRAP"';

CREATE TABLE weekly_plans (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  user_id UUID NOT NULL REFERENCES profiles(id) ON DELETE CASCADE,
  program_id UUID REFERENCES programs(id) ON DELETE SET NULL,
  week_number INT NOT NULL,
  start_date DATE NOT NULL,
  end_date DATE NOT NULL,
  coach_notes TEXT,
  assigned_by UUID NOT NULL REFERENCES profiles(id),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  CONSTRAINT valid_week_dates CHECK (end_date > start_date)
);

CREATE INDEX idx_weekly_plans_user_date ON weekly_plans(user_id, start_date DESC);
CREATE INDEX idx_weekly_plans_assigned_by ON weekly_plans(assigned_by);

COMMENT ON COLUMN weekly_plans.coach_notes IS 'Trainer notes for this week (Macedonian)';

CREATE TABLE workout_days (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  weekly_plan_id UUID NOT NULL REFERENCES weekly_plans(id) ON DELETE CASCADE,
  day_number INT NOT NULL CHECK (day_number BETWEEN 1 AND 7),
  day_name TEXT NOT NULL,
  workout_id UUID REFERENCES workouts(id) ON DELETE SET NULL,
  is_rest_day BOOLEAN NOT NULL DEFAULT false
);

CREATE INDEX idx_workout_days_plan ON workout_days(weekly_plan_id, day_number);

COMMENT ON COLUMN workout_days.day_number IS '1=Monday, 7=Sunday';

CREATE TABLE workout_logs (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  user_id UUID NOT NULL REFERENCES profiles(id) ON DELETE CASCADE,
  workout_id UUID NOT NULL REFERENCES workouts(id),
  weekly_plan_id UUID REFERENCES weekly_plans(id) ON DELETE SET NULL,
  started_at TIMESTAMPTZ NOT NULL,
  completed_at TIMESTAMPTZ,
  notes TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX idx_workout_logs_user_date ON workout_logs(user_id, started_at DESC);
CREATE INDEX idx_workout_logs_weekly_plan ON workout_logs(weekly_plan_id);

CREATE TABLE workout_log_exercises (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  workout_log_id UUID NOT NULL REFERENCES workout_logs(id) ON DELETE CASCADE,
  exercise_id UUID NOT NULL REFERENCES exercises(id),
  sets_completed JSONB NOT NULL DEFAULT '[]'::jsonb,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX idx_workout_log_exercises_log ON workout_log_exercises(workout_log_id);
CREATE INDEX idx_workout_log_exercises_exercise ON workout_log_exercises(exercise_id);

COMMENT ON COLUMN workout_log_exercises.sets_completed IS 'Array: [{"set": 1, "weight_kg": 80, "reps": 10}]';

CREATE TABLE progress_entries (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  user_id UUID NOT NULL REFERENCES profiles(id) ON DELETE CASCADE,
  date DATE NOT NULL,
  weight_kg DECIMAL(5,2) NOT NULL CHECK (weight_kg > 0),
  height_cm DECIMAL(5,2),
  bmi DECIMAL(4,2),
  notes TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE(user_id, date)
);

CREATE INDEX idx_progress_entries_user_date ON progress_entries(user_id, date DESC);

CREATE TABLE body_measurements (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  user_id UUID NOT NULL REFERENCES profiles(id) ON DELETE CASCADE,
  date DATE NOT NULL,
  chest_cm DECIMAL(5,2),
  waist_cm DECIMAL(5,2),
  hips_cm DECIMAL(5,2),
  left_arm_cm DECIMAL(5,2),
  right_arm_cm DECIMAL(5,2),
  left_leg_cm DECIMAL(5,2),
  right_leg_cm DECIMAL(5,2),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE(user_id, date)
);

CREATE INDEX idx_body_measurements_user_date ON body_measurements(user_id, date DESC);

CREATE TABLE progress_photos (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  user_id UUID NOT NULL REFERENCES profiles(id) ON DELETE CASCADE,
  photo_url TEXT NOT NULL,
  photo_type photo_type NOT NULL,
  taken_at DATE NOT NULL,
  storage_path TEXT NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX idx_progress_photos_user_date ON progress_photos(user_id, taken_at DESC);

CREATE TABLE conversations (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  user_id UUID NOT NULL REFERENCES profiles(id) ON DELETE CASCADE,
  trainer_id UUID NOT NULL REFERENCES profiles(id) ON DELETE CASCADE,
  last_message_at TIMESTAMPTZ,
  unread_count_user INT NOT NULL DEFAULT 0,
  unread_count_trainer INT NOT NULL DEFAULT 0,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE(user_id, trainer_id)
);

CREATE INDEX idx_conversations_user ON conversations(user_id);
CREATE INDEX idx_conversations_trainer ON conversations(trainer_id, last_message_at DESC);

CREATE TABLE messages (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  conversation_id UUID NOT NULL REFERENCES conversations(id) ON DELETE CASCADE,
  sender_id UUID NOT NULL REFERENCES profiles(id),
  recipient_id UUID NOT NULL REFERENCES profiles(id),
  content TEXT NOT NULL,
  image_url TEXT,
  read_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX idx_messages_conversation ON messages(conversation_id, created_at DESC);
CREATE INDEX idx_messages_unread ON messages(recipient_id, read_at) WHERE read_at IS NULL;
CREATE INDEX idx_messages_sender ON messages(sender_id);

CREATE TABLE push_tokens (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  user_id UUID NOT NULL REFERENCES profiles(id) ON DELETE CASCADE,
  expo_push_token TEXT UNIQUE NOT NULL,
  device_type device_type NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX idx_push_tokens_user ON push_tokens(user_id);

CREATE TABLE app_settings (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  key TEXT UNIQUE NOT NULL,
  value JSONB NOT NULL,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

INSERT INTO app_settings (key, value) VALUES
  ('pricing', '{"monthly_eur": 9.99, "yearly_eur": 89.99}'::jsonb),
  ('free_tier_limits', '{"max_exercises": 20, "max_weight_entries_per_day": 1, "workout_history_days": 7}'::jsonb);

-- Nutrition & hydration (from migration 002)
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

CREATE TABLE water_intake (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  amount_ml INTEGER NOT NULL CHECK (amount_ml > 0),
  logged_at DATE NOT NULL DEFAULT CURRENT_DATE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX idx_water_intake_user_date ON water_intake(user_id, logged_at);

-- ============================================================
-- HELPER FUNCTIONS (SECURITY DEFINER)
-- ============================================================
-- Used inside RLS policies. SECURITY DEFINER bypasses RLS on
-- profiles, which prevents infinite recursion when a policy ON
-- profiles needs to look up the caller's own profile row.

CREATE OR REPLACE FUNCTION public.is_trainer()
RETURNS BOOLEAN AS $$
  SELECT COALESCE(
    (SELECT is_trainer FROM public.profiles WHERE id = auth.uid()),
    false
  );
$$ LANGUAGE sql SECURITY DEFINER STABLE;

CREATE OR REPLACE FUNCTION public.user_tier()
RETURNS subscription_tier AS $$
  SELECT COALESCE(
    (SELECT subscription_tier FROM public.profiles WHERE id = auth.uid()),
    'free'::subscription_tier
  );
$$ LANGUAGE sql SECURITY DEFINER STABLE;

-- ============================================================
-- TRIGGERS
-- ============================================================

CREATE OR REPLACE FUNCTION update_updated_at_column()
RETURNS TRIGGER AS $$
BEGIN
  NEW.updated_at = NOW();
  RETURN NEW;
END;
$$ LANGUAGE plpgsql;

CREATE TRIGGER update_profiles_updated_at
  BEFORE UPDATE ON profiles
  FOR EACH ROW
  EXECUTE FUNCTION update_updated_at_column();

CREATE OR REPLACE FUNCTION update_conversation_timestamp()
RETURNS TRIGGER AS $$
BEGIN
  UPDATE conversations
  SET last_message_at = NEW.created_at
  WHERE id = NEW.conversation_id;
  RETURN NEW;
END;
$$ LANGUAGE plpgsql;

CREATE TRIGGER update_conversation_on_message
  AFTER INSERT ON messages
  FOR EACH ROW
  EXECUTE FUNCTION update_conversation_timestamp();

CREATE OR REPLACE FUNCTION increment_unread_count()
RETURNS TRIGGER AS $$
BEGIN
  UPDATE conversations
  SET unread_count_user = unread_count_user + 1
  WHERE id = NEW.conversation_id
    AND NEW.recipient_id = user_id
    AND NEW.sender_id != user_id;

  UPDATE conversations
  SET unread_count_trainer = unread_count_trainer + 1
  WHERE id = NEW.conversation_id
    AND NEW.recipient_id = trainer_id
    AND NEW.sender_id != trainer_id;

  RETURN NEW;
END;
$$ LANGUAGE plpgsql;

CREATE TRIGGER increment_unread_on_message
  AFTER INSERT ON messages
  FOR EACH ROW
  EXECUTE FUNCTION increment_unread_count();

CREATE OR REPLACE FUNCTION calculate_bmi()
RETURNS TRIGGER AS $$
BEGIN
  IF NEW.height_cm IS NOT NULL AND NEW.height_cm > 0 THEN
    NEW.bmi = ROUND((NEW.weight_kg / ((NEW.height_cm / 100.0) * (NEW.height_cm / 100.0)))::numeric, 2);
  END IF;
  RETURN NEW;
END;
$$ LANGUAGE plpgsql;

CREATE TRIGGER calculate_bmi_on_insert
  BEFORE INSERT ON progress_entries
  FOR EACH ROW
  EXECUTE FUNCTION calculate_bmi();

CREATE TRIGGER calculate_bmi_on_update
  BEFORE UPDATE ON progress_entries
  FOR EACH ROW
  WHEN (NEW.weight_kg IS DISTINCT FROM OLD.weight_kg OR NEW.height_cm IS DISTINCT FROM OLD.height_cm)
  EXECUTE FUNCTION calculate_bmi();

CREATE OR REPLACE FUNCTION check_free_tier_weight_limit()
RETURNS TRIGGER AS $$
DECLARE
  user_tier subscription_tier;
  existing_count INT;
BEGIN
  SELECT subscription_tier INTO user_tier
  FROM profiles
  WHERE id = NEW.user_id;

  IF user_tier = 'free' THEN
    SELECT COUNT(*) INTO existing_count
    FROM progress_entries
    WHERE user_id = NEW.user_id AND date = NEW.date;

    IF existing_count >= 1 THEN
      RAISE EXCEPTION 'Free tier: maximum 1 weight entry per day. Upgrade to premium for unlimited tracking.';
    END IF;
  END IF;

  RETURN NEW;
END;
$$ LANGUAGE plpgsql;

CREATE TRIGGER enforce_free_weight_limit
  BEFORE INSERT ON progress_entries
  FOR EACH ROW
  EXECUTE FUNCTION check_free_tier_weight_limit();

-- ============================================================
-- ROW LEVEL SECURITY
-- ============================================================

ALTER TABLE profiles ENABLE ROW LEVEL SECURITY;
ALTER TABLE exercises ENABLE ROW LEVEL SECURITY;
ALTER TABLE programs ENABLE ROW LEVEL SECURITY;
ALTER TABLE workouts ENABLE ROW LEVEL SECURITY;
ALTER TABLE workout_exercises ENABLE ROW LEVEL SECURITY;
ALTER TABLE weekly_plans ENABLE ROW LEVEL SECURITY;
ALTER TABLE workout_days ENABLE ROW LEVEL SECURITY;
ALTER TABLE workout_logs ENABLE ROW LEVEL SECURITY;
ALTER TABLE workout_log_exercises ENABLE ROW LEVEL SECURITY;
ALTER TABLE progress_entries ENABLE ROW LEVEL SECURITY;
ALTER TABLE body_measurements ENABLE ROW LEVEL SECURITY;
ALTER TABLE progress_photos ENABLE ROW LEVEL SECURITY;
ALTER TABLE conversations ENABLE ROW LEVEL SECURITY;
ALTER TABLE messages ENABLE ROW LEVEL SECURITY;
ALTER TABLE push_tokens ENABLE ROW LEVEL SECURITY;
ALTER TABLE app_settings ENABLE ROW LEVEL SECURITY;
ALTER TABLE nutrition_entries ENABLE ROW LEVEL SECURITY;
ALTER TABLE water_intake ENABLE ROW LEVEL SECURITY;

-- ---------- profiles ----------
-- NOTE: the app inserts its own profile row at signup, hence the
-- INSERT policy. is_trainer() (SECURITY DEFINER) avoids recursion.

CREATE POLICY "users_read_own_profile"
ON profiles FOR SELECT
USING (auth.uid() = id);

CREATE POLICY "users_insert_own_profile"
ON profiles FOR INSERT
WITH CHECK (auth.uid() = id AND is_trainer = false);

CREATE POLICY "users_update_own_profile"
ON profiles FOR UPDATE
USING (auth.uid() = id);

CREATE POLICY "trainers_read_all_profiles"
ON profiles FOR SELECT
USING (public.is_trainer());

CREATE POLICY "trainers_update_all_profiles"
ON profiles FOR UPDATE
USING (public.is_trainer());

-- ---------- exercises ----------

CREATE POLICY "free_users_read_starter_exercises"
ON exercises FOR SELECT
USING (public.user_tier() = 'free' AND is_starter_exercise = true);

CREATE POLICY "premium_users_read_all_exercises"
ON exercises FOR SELECT
USING (public.user_tier() = 'premium');

CREATE POLICY "trainers_manage_exercises"
ON exercises FOR ALL
USING (public.is_trainer());

-- ---------- programs ----------

CREATE POLICY "free_users_read_starter_programs"
ON programs FOR SELECT
USING (public.user_tier() = 'free' AND is_starter = true);

CREATE POLICY "premium_users_read_all_programs"
ON programs FOR SELECT
USING (public.user_tier() = 'premium');

CREATE POLICY "trainers_manage_programs"
ON programs FOR ALL
USING (public.is_trainer());

-- ---------- workouts ----------

CREATE POLICY "users_read_workouts"
ON workouts FOR SELECT
USING (
  program_id IN (
    SELECT id FROM programs
    WHERE (public.user_tier() = 'free' AND is_starter = true)
       OR (public.user_tier() = 'premium')
  )
  OR program_id IS NULL
);

CREATE POLICY "trainers_manage_workouts"
ON workouts FOR ALL
USING (public.is_trainer());

-- ---------- workout_exercises ----------

CREATE POLICY "users_read_workout_exercises"
ON workout_exercises FOR SELECT
USING (workout_id IN (SELECT id FROM workouts));

CREATE POLICY "trainers_manage_workout_exercises"
ON workout_exercises FOR ALL
USING (public.is_trainer());

-- ---------- weekly_plans ----------

CREATE POLICY "users_read_own_weekly_plans"
ON weekly_plans FOR SELECT
USING (user_id = auth.uid());

CREATE POLICY "trainers_manage_weekly_plans"
ON weekly_plans FOR ALL
USING (public.is_trainer());

-- ---------- workout_days ----------

CREATE POLICY "users_read_own_workout_days"
ON workout_days FOR SELECT
USING (
  weekly_plan_id IN (
    SELECT id FROM weekly_plans WHERE user_id = auth.uid()
  )
);

CREATE POLICY "trainers_manage_workout_days"
ON workout_days FOR ALL
USING (public.is_trainer());

-- ---------- workout_logs ----------

CREATE POLICY "users_manage_own_workout_logs"
ON workout_logs FOR ALL
USING (user_id = auth.uid());

CREATE POLICY "trainers_read_all_workout_logs"
ON workout_logs FOR SELECT
USING (public.is_trainer());

-- ---------- workout_log_exercises ----------

CREATE POLICY "users_manage_own_workout_log_exercises"
ON workout_log_exercises FOR ALL
USING (
  workout_log_id IN (
    SELECT id FROM workout_logs WHERE user_id = auth.uid()
  )
);

CREATE POLICY "trainers_read_all_workout_log_exercises"
ON workout_log_exercises FOR SELECT
USING (public.is_trainer());

-- ---------- progress_entries ----------

CREATE POLICY "users_manage_own_progress_entries"
ON progress_entries FOR ALL
USING (user_id = auth.uid());

CREATE POLICY "trainers_read_all_progress"
ON progress_entries FOR SELECT
USING (public.is_trainer());

-- ---------- body_measurements (premium) ----------

CREATE POLICY "premium_users_manage_measurements"
ON body_measurements FOR ALL
USING (user_id = auth.uid() AND public.user_tier() = 'premium');

CREATE POLICY "trainers_read_all_measurements"
ON body_measurements FOR SELECT
USING (public.is_trainer());

-- ---------- progress_photos (premium) ----------

CREATE POLICY "premium_users_manage_photos"
ON progress_photos FOR ALL
USING (user_id = auth.uid() AND public.user_tier() = 'premium');

CREATE POLICY "trainers_read_all_photos"
ON progress_photos FOR SELECT
USING (public.is_trainer());

-- ---------- conversations (premium) ----------

CREATE POLICY "premium_users_manage_conversations"
ON conversations FOR ALL
USING (user_id = auth.uid() AND public.user_tier() = 'premium');

CREATE POLICY "trainers_manage_conversations"
ON conversations FOR ALL
USING (public.is_trainer());

-- ---------- messages (premium) ----------

CREATE POLICY "premium_users_manage_messages"
ON messages FOR ALL
USING (
  (sender_id = auth.uid() OR recipient_id = auth.uid())
  AND public.user_tier() = 'premium'
);

CREATE POLICY "trainers_manage_messages"
ON messages FOR ALL
USING (public.is_trainer());

-- ---------- push_tokens ----------

CREATE POLICY "users_manage_own_push_tokens"
ON push_tokens FOR ALL
USING (user_id = auth.uid());

CREATE POLICY "trainers_read_all_push_tokens"
ON push_tokens FOR SELECT
USING (public.is_trainer());

-- ---------- app_settings ----------

CREATE POLICY "everyone_read_app_settings"
ON app_settings FOR SELECT
USING (true);

CREATE POLICY "trainers_update_app_settings"
ON app_settings FOR UPDATE
USING (public.is_trainer());

-- ---------- nutrition_entries ----------

CREATE POLICY "users_manage_own_nutrition_entries"
ON nutrition_entries FOR ALL
USING (user_id = auth.uid());

CREATE POLICY "trainers_read_all_nutrition_entries"
ON nutrition_entries FOR SELECT
USING (public.is_trainer());

-- ---------- water_intake ----------

CREATE POLICY "users_manage_own_water_intake"
ON water_intake FOR ALL
USING (user_id = auth.uid());

CREATE POLICY "trainers_read_all_water_intake"
ON water_intake FOR SELECT
USING (public.is_trainer());

-- ============================================================
-- HELPER FUNCTIONS (app-facing)
-- ============================================================

CREATE OR REPLACE FUNCTION decrement_unread_count(
  conversation_id_param UUID,
  is_trainer_param BOOLEAN
)
RETURNS VOID AS $$
BEGIN
  IF is_trainer_param THEN
    UPDATE conversations
    SET unread_count_trainer = GREATEST(unread_count_trainer - 1, 0)
    WHERE id = conversation_id_param;
  ELSE
    UPDATE conversations
    SET unread_count_user = GREATEST(unread_count_user - 1, 0)
    WHERE id = conversation_id_param;
  END IF;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER;

CREATE OR REPLACE FUNCTION get_user_subscription_status(user_id_param UUID)
RETURNS TABLE (
  is_premium BOOLEAN,
  status subscription_status,
  expires_at TIMESTAMPTZ
) AS $$
BEGIN
  RETURN QUERY
  SELECT
    (subscription_tier = 'premium') AS is_premium,
    subscription_status AS status,
    subscription_expires_at AS expires_at
  FROM profiles
  WHERE id = user_id_param;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER;

-- ============================================================
-- REALTIME (chat)
-- ============================================================
-- The app subscribes to postgres_changes on messages.

ALTER PUBLICATION supabase_realtime ADD TABLE messages;
ALTER PUBLICATION supabase_realtime ADD TABLE conversations;

-- ============================================================
-- STORAGE: progress-photos bucket + policies
-- ============================================================
-- Private bucket; files live under <user_id>/... so the folder
-- name is used for per-user access control.

INSERT INTO storage.buckets (id, name, public)
VALUES ('progress-photos', 'progress-photos', false)
ON CONFLICT (id) DO NOTHING;

CREATE POLICY "users_upload_own_progress_photos"
ON storage.objects FOR INSERT
WITH CHECK (
  bucket_id = 'progress-photos'
  AND auth.uid()::text = (storage.foldername(name))[1]
);

CREATE POLICY "users_read_own_progress_photos"
ON storage.objects FOR SELECT
USING (
  bucket_id = 'progress-photos'
  AND (
    auth.uid()::text = (storage.foldername(name))[1]
    OR public.is_trainer()
  )
);

CREATE POLICY "users_delete_own_progress_photos"
ON storage.objects FOR DELETE
USING (
  bucket_id = 'progress-photos'
  AND auth.uid()::text = (storage.foldername(name))[1]
);

-- ████████████████████████████████████████████████████████████
-- END OF PART A
-- ████████████████████████████████████████████████████████████



-- ████████████████████████████████████████████████████████████
-- PART B — TRAINER ACCOUNT + STARTER EXERCISES
-- ████████████████████████████████████████████████████████████
-- BEFORE RUNNING:
--   1. Create the trainer's user: Dashboard → Authentication →
--      Users → Add user (email + password, check "auto-confirm"),
--      or sign up normally in the app.
--   2. Replace the email below if different.
-- Safe to re-run: it skips exercises that already exist.
-- ████████████████████████████████████████████████████████████

DO $$
DECLARE
  trainer_email TEXT := 'coachdragonn@gmail.com';
  trainer_id UUID;
BEGIN
  SELECT id INTO trainer_id FROM auth.users WHERE email = trainer_email;

  IF trainer_id IS NULL THEN
    RAISE EXCEPTION 'No auth user with email %. Create the user first (Auth → Add user), then re-run Part B.', trainer_email;
  END IF;

  -- Create or promote the trainer profile
  INSERT INTO profiles (id, email, username, full_name, subscription_tier, subscription_status, is_trainer)
  VALUES (trainer_id, trainer_email, 'dragan', 'Dragan Jovanov', 'premium', 'active', true)
  ON CONFLICT (id) DO UPDATE
    SET is_trainer = true,
        subscription_tier = 'premium',
        subscription_status = 'active';

  -- Starter exercises (free tier sees these; max 20 per app limit).
  -- video_url is NULL until videos are uploaded to Cloudflare R2 —
  -- youtube_url holds a placeholder that MUST be replaced with
  -- Dragan's real video links.
  INSERT INTO exercises (name_en, name_mk, description_mk, muscle_groups, difficulty, youtube_url, is_starter_exercise, created_by)
  SELECT seed.*, trainer_id FROM (VALUES
    ('Squat',            'Чучањ',                'Стој со стапалата во ширина на рамената. Спушти се како да седнуваш на стол, со исправен грб. Врати се во почетна позиција.', ARRAY['Нозе'],        'beginner'::difficulty_level,     'https://youtube.com/watch?v=REPLACE_ME', true),
    ('Push-up',          'Склекови',             'Постави ги дланките малку пошироко од рамената. Спушти го телото додека градите речиси го допрат подот. Турни се нагоре.',      ARRAY['Гради', 'Раце'], 'beginner'::difficulty_level,   'https://youtube.com/watch?v=REPLACE_ME', true),
    ('Plank',            'Планк',                'Потпри се на подлактиците и прстите од нозете. Држи го телото право како даска. Стегни ги стомачните мускули.',                 ARRAY['Стомак'],      'beginner'::difficulty_level,     'https://youtube.com/watch?v=REPLACE_ME', true),
    ('Lunge',            'Исчекор',              'Направи голем чекор напред и спушти го задното колено кон подот. Врати се и повтори со другата нога.',                           ARRAY['Нозе'],        'beginner'::difficulty_level,     'https://youtube.com/watch?v=REPLACE_ME', true),
    ('Deadlift',         'Мртво кревање',        'Со исправен грб, наведни се и фати ја шипката. Крени ја со истегнување на колковите и колената истовремено.',                    ARRAY['Грб', 'Нозе'],  'intermediate'::difficulty_level, 'https://youtube.com/watch?v=REPLACE_ME', true),
    ('Bench Press',      'Бенч прес',            'Легни на клупа. Спушти ја шипката до градите со контрола, па турни ја нагоре до целосно истегнати раце.',                        ARRAY['Гради'],       'intermediate'::difficulty_level, 'https://youtube.com/watch?v=REPLACE_ME', true),
    ('Bent-over Row',    'Веслање во претклон',  'Во претклон со исправен грб, повлечи ја шипката кон стомакот. Спушти ја со контрола.',                                           ARRAY['Грб'],         'intermediate'::difficulty_level, 'https://youtube.com/watch?v=REPLACE_ME', true),
    ('Shoulder Press',   'Потисок над глава',    'Од висина на рамената, турни ги тегчињата над глава до целосно истегнати раце. Спушти ги со контрола.',                          ARRAY['Раменици'],    'beginner'::difficulty_level,     'https://youtube.com/watch?v=REPLACE_ME', true),
    ('Biceps Curl',      'Бицепс подигнување',   'Со истегнати раце и тегчиња во дланките, свиткај ги лактите и крени ги тегчињата кон рамената.',                                 ARRAY['Раце'],        'beginner'::difficulty_level,     'https://youtube.com/watch?v=REPLACE_ME', true),
    ('Triceps Dip',      'Трицепс потпори',      'Потпри се на раб од клупа зад тебе. Спушти го телото со виткање на лактите, па турни се нагоре.',                                ARRAY['Раце'],        'beginner'::difficulty_level,     'https://youtube.com/watch?v=REPLACE_ME', true),
    ('Glute Bridge',     'Мост за задница',      'Легни на грб со свиткани колена. Крени ги колковите нагоре, стегни ја задницата, па спушти се полека.',                          ARRAY['Нозе', 'Стомак'], 'beginner'::difficulty_level,   'https://youtube.com/watch?v=REPLACE_ME', true),
    ('Mountain Climbers','Планинари',            'Од позиција за склек, наизменично повлекувај ги колената кон градите со брзо темпо.',                                            ARRAY['Стомак', 'Кардио'], 'beginner'::difficulty_level, 'https://youtube.com/watch?v=REPLACE_ME', true)
  ) AS seed(name_en, name_mk, description_mk, muscle_groups, difficulty, youtube_url, is_starter_exercise)
  WHERE NOT EXISTS (
    SELECT 1 FROM exercises e WHERE e.name_en = seed.name_en
  );

  RAISE NOTICE 'Trainer % promoted; starter exercises seeded.', trainer_email;
END $$;
