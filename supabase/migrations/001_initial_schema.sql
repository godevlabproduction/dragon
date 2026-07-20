-- ============================================================
-- PERSONAL TRAINER APP - INITIAL SCHEMA
-- ============================================================
-- This migration creates the complete database schema for a
-- personal trainer mobile app with free/paid tiers
-- ============================================================

-- Enable UUID extension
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
-- PROFILES TABLE
-- ============================================================
-- Extends Supabase auth.users with app-specific data
-- One profile per user (trainer or client)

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
COMMENT ON COLUMN profiles.subscription_tier IS 'free = limited features, premium = full access';

-- ============================================================
-- EXERCISES TABLE
-- ============================================================
-- Exercise library created by trainer
-- YouTube unlisted videos for demos

CREATE TABLE exercises (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  name_en TEXT NOT NULL,
  name_mk TEXT NOT NULL,
  description_mk TEXT,
  muscle_groups TEXT[] NOT NULL,
  difficulty difficulty_level NOT NULL DEFAULT 'beginner',
  youtube_url TEXT NOT NULL,
  thumbnail_url TEXT,
  is_starter_exercise BOOLEAN NOT NULL DEFAULT false,
  created_by UUID NOT NULL REFERENCES profiles(id) ON DELETE CASCADE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX idx_exercises_muscle_groups ON exercises USING GIN(muscle_groups);
CREATE INDEX idx_exercises_starter ON exercises(is_starter_exercise) WHERE is_starter_exercise = true;
CREATE INDEX idx_exercises_difficulty ON exercises(difficulty);

COMMENT ON TABLE exercises IS 'Exercise library with YouTube video demos';
COMMENT ON COLUMN exercises.is_starter_exercise IS 'TRUE = available to free tier users (max 20)';
COMMENT ON COLUMN exercises.youtube_url IS 'Unlisted YouTube video URL';

-- ============================================================
-- PROGRAMS TABLE
-- ============================================================
-- Reusable workout program templates
-- Created by trainer, assigned to users via weekly_plans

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

COMMENT ON TABLE programs IS 'Reusable workout program templates';
COMMENT ON COLUMN programs.is_starter IS 'TRUE = starter program for free tier';

-- ============================================================
-- WORKOUTS TABLE
-- ============================================================
-- Individual workout sessions (e.g., "Push Day", "Leg Day")
-- Belong to programs, contain multiple exercises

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

COMMENT ON TABLE workouts IS 'Individual workout sessions';
COMMENT ON COLUMN workouts.program_id IS 'NULL = standalone workout not part of program';

-- ============================================================
-- WORKOUT_EXERCISES TABLE
-- ============================================================
-- Junction table: which exercises belong to which workout
-- Defines sets, reps, order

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

COMMENT ON TABLE workout_exercises IS 'Exercises within a workout with sets/reps';
COMMENT ON COLUMN workout_exercises.reps IS 'Can be "8-10" or "12" or "AMRAP"';
COMMENT ON COLUMN workout_exercises.order_index IS 'Display order within workout';

-- ============================================================
-- WEEKLY_PLANS TABLE
-- ============================================================
-- User-specific weekly workout assignments
-- Trainer assigns programs to users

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

COMMENT ON TABLE weekly_plans IS 'User-specific weekly workout assignments';
COMMENT ON COLUMN weekly_plans.coach_notes IS 'Trainer notes for this week (Macedonian)';

-- ============================================================
-- WORKOUT_DAYS TABLE
-- ============================================================
-- Specific workouts for each day of the week
-- Mon-Sun assignment

CREATE TABLE workout_days (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  weekly_plan_id UUID NOT NULL REFERENCES weekly_plans(id) ON DELETE CASCADE,
  day_number INT NOT NULL CHECK (day_number BETWEEN 1 AND 7),
  day_name TEXT NOT NULL,
  workout_id UUID REFERENCES workouts(id) ON DELETE SET NULL,
  is_rest_day BOOLEAN NOT NULL DEFAULT false
);

CREATE INDEX idx_workout_days_plan ON workout_days(weekly_plan_id, day_number);

COMMENT ON TABLE workout_days IS 'Daily workout assignments within weekly plan';
COMMENT ON COLUMN workout_days.day_number IS '1=Monday, 7=Sunday';
COMMENT ON COLUMN workout_days.day_name IS 'Macedonian day name (e.g., Понеделник)';

-- ============================================================
-- WORKOUT_LOGS TABLE
-- ============================================================
-- User workout completion tracking
-- Records when user starts/completes workouts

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

COMMENT ON TABLE workout_logs IS 'User workout completion tracking';
COMMENT ON COLUMN workout_logs.completed_at IS 'NULL = workout in progress';

-- ============================================================
-- WORKOUT_LOG_EXERCISES TABLE
-- ============================================================
-- Detailed set/rep tracking per exercise
-- Stores actual weights lifted and reps completed

CREATE TABLE workout_log_exercises (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  workout_log_id UUID NOT NULL REFERENCES workout_logs(id) ON DELETE CASCADE,
  exercise_id UUID NOT NULL REFERENCES exercises(id),
  sets_completed JSONB NOT NULL DEFAULT '[]'::jsonb,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX idx_workout_log_exercises_log ON workout_log_exercises(workout_log_id);
CREATE INDEX idx_workout_log_exercises_exercise ON workout_log_exercises(exercise_id);

COMMENT ON TABLE workout_log_exercises IS 'Detailed set/rep tracking';
COMMENT ON COLUMN workout_log_exercises.sets_completed IS 'Array: [{"set": 1, "weight_kg": 80, "reps": 10}]';

-- ============================================================
-- PROGRESS_ENTRIES TABLE
-- ============================================================
-- Weight and BMI tracking
-- Free tier: 1 entry per day, Premium: unlimited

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

COMMENT ON TABLE progress_entries IS 'Weight and BMI tracking';
COMMENT ON COLUMN progress_entries.bmi IS 'Auto-calculated from weight_kg and height_cm';

-- ============================================================
-- BODY_MEASUREMENTS TABLE
-- ============================================================
-- Body measurements tracking (Premium only)
-- Chest, waist, arms, legs, etc.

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

COMMENT ON TABLE body_measurements IS 'Body measurements (Premium only)';

-- ============================================================
-- PROGRESS_PHOTOS TABLE
-- ============================================================
-- Progress photos (Premium only)
-- Stored in Supabase Storage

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

COMMENT ON TABLE progress_photos IS 'Progress photos (Premium only)';
COMMENT ON COLUMN progress_photos.photo_type IS 'front, side, or back pose';

-- ============================================================
-- CONVERSATIONS TABLE
-- ============================================================
-- 1-on-1 chat conversations (Premium only)
-- One conversation per user-trainer pair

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

COMMENT ON TABLE conversations IS '1-on-1 chat conversations (Premium only)';

-- ============================================================
-- MESSAGES TABLE
-- ============================================================
-- Chat messages within conversations
-- Realtime subscriptions for instant updates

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

COMMENT ON TABLE messages IS 'Chat messages';
COMMENT ON COLUMN messages.image_url IS 'Optional image attachment (Supabase Storage)';

-- ============================================================
-- PUSH_TOKENS TABLE
-- ============================================================
-- Expo push notification tokens
-- One token per device

CREATE TABLE push_tokens (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  user_id UUID NOT NULL REFERENCES profiles(id) ON DELETE CASCADE,
  expo_push_token TEXT UNIQUE NOT NULL,
  device_type device_type NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX idx_push_tokens_user ON push_tokens(user_id);

COMMENT ON TABLE push_tokens IS 'Expo push notification tokens';

-- ============================================================
-- APP_SETTINGS TABLE
-- ============================================================
-- Global app configuration
-- Pricing, free tier limits, etc.

CREATE TABLE app_settings (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  key TEXT UNIQUE NOT NULL,
  value JSONB NOT NULL,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

COMMENT ON TABLE app_settings IS 'Global app configuration';

-- Insert default settings
INSERT INTO app_settings (key, value) VALUES
  ('pricing', '{"monthly_eur": 9.99, "yearly_eur": 89.99}'::jsonb),
  ('free_tier_limits', '{"max_exercises": 20, "max_weight_entries_per_day": 1, "workout_history_days": 7}'::jsonb);

-- ============================================================
-- TRIGGERS
-- ============================================================

-- Trigger: Update updated_at timestamp on profiles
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

-- Trigger: Update conversation timestamp when message is sent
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

-- Trigger: Increment unread count when message is sent
CREATE OR REPLACE FUNCTION increment_unread_count()
RETURNS TRIGGER AS $$
BEGIN
  -- If recipient is user (not trainer), increment user unread count
  UPDATE conversations
  SET unread_count_user = unread_count_user + 1
  WHERE id = NEW.conversation_id
    AND NEW.recipient_id = user_id
    AND NEW.sender_id != user_id;

  -- If recipient is trainer, increment trainer unread count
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

-- Trigger: Auto-calculate BMI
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

-- Trigger: Enforce free tier daily weight limit
CREATE OR REPLACE FUNCTION check_free_tier_weight_limit()
RETURNS TRIGGER AS $$
DECLARE
  user_tier subscription_tier;
  existing_count INT;
BEGIN
  -- Get user subscription tier
  SELECT subscription_tier INTO user_tier
  FROM profiles
  WHERE id = NEW.user_id;

  -- Only enforce for free tier
  IF user_tier = 'free' THEN
    -- Check if user already has entry for this date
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
-- RLS (ROW LEVEL SECURITY) POLICIES
-- ============================================================

-- Enable RLS on all tables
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

-- ============================================================
-- PROFILES POLICIES
-- ============================================================

-- Users can read their own profile
CREATE POLICY "users_read_own_profile"
ON profiles FOR SELECT
USING (auth.uid() = id);

-- Users can update their own profile
CREATE POLICY "users_update_own_profile"
ON profiles FOR UPDATE
USING (auth.uid() = id);

-- Trainers can read all profiles
CREATE POLICY "trainers_read_all_profiles"
ON profiles FOR SELECT
USING (
  EXISTS (
    SELECT 1 FROM profiles
    WHERE id = auth.uid() AND is_trainer = true
  )
);

-- Trainers can update all profiles (subscription management)
CREATE POLICY "trainers_update_all_profiles"
ON profiles FOR UPDATE
USING (
  EXISTS (
    SELECT 1 FROM profiles
    WHERE id = auth.uid() AND is_trainer = true
  )
);

-- ============================================================
-- EXERCISES POLICIES
-- ============================================================

-- Free users: only starter exercises (max 20)
CREATE POLICY "free_users_read_starter_exercises"
ON exercises FOR SELECT
USING (
  EXISTS (
    SELECT 1 FROM profiles
    WHERE id = auth.uid()
      AND subscription_tier = 'free'
  )
  AND is_starter_exercise = true
);

-- Premium users: all exercises
CREATE POLICY "premium_users_read_all_exercises"
ON exercises FOR SELECT
USING (
  EXISTS (
    SELECT 1 FROM profiles
    WHERE id = auth.uid()
      AND subscription_tier = 'premium'
  )
);

-- Trainers: full CRUD
CREATE POLICY "trainers_manage_exercises"
ON exercises FOR ALL
USING (
  EXISTS (
    SELECT 1 FROM profiles
    WHERE id = auth.uid() AND is_trainer = true
  )
);

-- ============================================================
-- PROGRAMS POLICIES
-- ============================================================

-- Free users: only starter programs
CREATE POLICY "free_users_read_starter_programs"
ON programs FOR SELECT
USING (
  EXISTS (
    SELECT 1 FROM profiles
    WHERE id = auth.uid() AND subscription_tier = 'free'
  )
  AND is_starter = true
);

-- Premium users: all programs
CREATE POLICY "premium_users_read_all_programs"
ON programs FOR SELECT
USING (
  EXISTS (
    SELECT 1 FROM profiles
    WHERE id = auth.uid() AND subscription_tier = 'premium'
  )
);

-- Trainers: full CRUD
CREATE POLICY "trainers_manage_programs"
ON programs FOR ALL
USING (
  EXISTS (
    SELECT 1 FROM profiles
    WHERE id = auth.uid() AND is_trainer = true
  )
);

-- ============================================================
-- WORKOUTS POLICIES
-- ============================================================

-- Users read workouts (filtered by program access)
CREATE POLICY "users_read_workouts"
ON workouts FOR SELECT
USING (
  -- Can access if program is accessible
  program_id IN (
    SELECT id FROM programs
    WHERE (
      -- Free users: starter programs
      (EXISTS (SELECT 1 FROM profiles WHERE id = auth.uid() AND subscription_tier = 'free') AND is_starter = true)
      OR
      -- Premium users: all programs
      (EXISTS (SELECT 1 FROM profiles WHERE id = auth.uid() AND subscription_tier = 'premium'))
    )
  )
  OR program_id IS NULL -- Standalone workouts
);

-- Trainers: full CRUD
CREATE POLICY "trainers_manage_workouts"
ON workouts FOR ALL
USING (
  EXISTS (
    SELECT 1 FROM profiles
    WHERE id = auth.uid() AND is_trainer = true
  )
);

-- ============================================================
-- WORKOUT_EXERCISES POLICIES
-- ============================================================

-- Users read workout exercises (filtered by workout access)
CREATE POLICY "users_read_workout_exercises"
ON workout_exercises FOR SELECT
USING (
  workout_id IN (
    SELECT id FROM workouts
  )
);

-- Trainers: full CRUD
CREATE POLICY "trainers_manage_workout_exercises"
ON workout_exercises FOR ALL
USING (
  EXISTS (
    SELECT 1 FROM profiles
    WHERE id = auth.uid() AND is_trainer = true
  )
);

-- ============================================================
-- WEEKLY_PLANS POLICIES
-- ============================================================

-- Users read their own weekly plans
CREATE POLICY "users_read_own_weekly_plans"
ON weekly_plans FOR SELECT
USING (user_id = auth.uid());

-- Trainers: full CRUD on weekly plans
CREATE POLICY "trainers_manage_weekly_plans"
ON weekly_plans FOR ALL
USING (
  EXISTS (
    SELECT 1 FROM profiles
    WHERE id = auth.uid() AND is_trainer = true
  )
);

-- ============================================================
-- WORKOUT_DAYS POLICIES
-- ============================================================

-- Users read workout_days for their weekly plans
CREATE POLICY "users_read_own_workout_days"
ON workout_days FOR SELECT
USING (
  weekly_plan_id IN (
    SELECT id FROM weekly_plans WHERE user_id = auth.uid()
  )
);

-- Trainers: full CRUD
CREATE POLICY "trainers_manage_workout_days"
ON workout_days FOR ALL
USING (
  EXISTS (
    SELECT 1 FROM profiles
    WHERE id = auth.uid() AND is_trainer = true
  )
);

-- ============================================================
-- WORKOUT_LOGS POLICIES
-- ============================================================

-- Users: CRUD their own workout logs
CREATE POLICY "users_manage_own_workout_logs"
ON workout_logs FOR ALL
USING (user_id = auth.uid());

-- Trainers: read all workout logs
CREATE POLICY "trainers_read_all_workout_logs"
ON workout_logs FOR SELECT
USING (
  EXISTS (
    SELECT 1 FROM profiles
    WHERE id = auth.uid() AND is_trainer = true
  )
);

-- ============================================================
-- WORKOUT_LOG_EXERCISES POLICIES
-- ============================================================

-- Users: CRUD workout_log_exercises for their logs
CREATE POLICY "users_manage_own_workout_log_exercises"
ON workout_log_exercises FOR ALL
USING (
  workout_log_id IN (
    SELECT id FROM workout_logs WHERE user_id = auth.uid()
  )
);

-- Trainers: read all
CREATE POLICY "trainers_read_all_workout_log_exercises"
ON workout_log_exercises FOR SELECT
USING (
  EXISTS (
    SELECT 1 FROM profiles
    WHERE id = auth.uid() AND is_trainer = true
  )
);

-- ============================================================
-- PROGRESS_ENTRIES POLICIES
-- ============================================================

-- Users: CRUD their own progress
CREATE POLICY "users_manage_own_progress_entries"
ON progress_entries FOR ALL
USING (user_id = auth.uid());

-- Trainers: read all progress
CREATE POLICY "trainers_read_all_progress"
ON progress_entries FOR SELECT
USING (
  EXISTS (
    SELECT 1 FROM profiles
    WHERE id = auth.uid() AND is_trainer = true
  )
);

-- ============================================================
-- BODY_MEASUREMENTS POLICIES (PREMIUM ONLY)
-- ============================================================

-- Premium users: CRUD their own measurements
CREATE POLICY "premium_users_manage_measurements"
ON body_measurements FOR ALL
USING (
  user_id = auth.uid()
  AND EXISTS (
    SELECT 1 FROM profiles
    WHERE id = auth.uid() AND subscription_tier = 'premium'
  )
);

-- Trainers: read all measurements
CREATE POLICY "trainers_read_all_measurements"
ON body_measurements FOR SELECT
USING (
  EXISTS (
    SELECT 1 FROM profiles
    WHERE id = auth.uid() AND is_trainer = true
  )
);

-- ============================================================
-- PROGRESS_PHOTOS POLICIES (PREMIUM ONLY)
-- ============================================================

-- Premium users: CRUD their own photos
CREATE POLICY "premium_users_manage_photos"
ON progress_photos FOR ALL
USING (
  user_id = auth.uid()
  AND EXISTS (
    SELECT 1 FROM profiles
    WHERE id = auth.uid() AND subscription_tier = 'premium'
  )
);

-- Trainers: read all photos
CREATE POLICY "trainers_read_all_photos"
ON progress_photos FOR SELECT
USING (
  EXISTS (
    SELECT 1 FROM profiles
    WHERE id = auth.uid() AND is_trainer = true
  )
);

-- ============================================================
-- CONVERSATIONS POLICIES (PREMIUM ONLY)
-- ============================================================

-- Premium users: CRUD their own conversations
CREATE POLICY "premium_users_manage_conversations"
ON conversations FOR ALL
USING (
  user_id = auth.uid()
  AND EXISTS (
    SELECT 1 FROM profiles
    WHERE id = auth.uid() AND subscription_tier = 'premium'
  )
);

-- Trainers: CRUD all conversations
CREATE POLICY "trainers_manage_conversations"
ON conversations FOR ALL
USING (
  EXISTS (
    SELECT 1 FROM profiles
    WHERE id = auth.uid() AND is_trainer = true
  )
);

-- ============================================================
-- MESSAGES POLICIES (PREMIUM ONLY)
-- ============================================================

-- Premium users: CRUD messages in their conversations
CREATE POLICY "premium_users_manage_messages"
ON messages FOR ALL
USING (
  (sender_id = auth.uid() OR recipient_id = auth.uid())
  AND EXISTS (
    SELECT 1 FROM profiles
    WHERE id = auth.uid() AND subscription_tier = 'premium'
  )
);

-- Trainers: CRUD all messages
CREATE POLICY "trainers_manage_messages"
ON messages FOR ALL
USING (
  EXISTS (
    SELECT 1 FROM profiles
    WHERE id = auth.uid() AND is_trainer = true
  )
);

-- ============================================================
-- PUSH_TOKENS POLICIES
-- ============================================================

-- Users: CRUD their own push tokens
CREATE POLICY "users_manage_own_push_tokens"
ON push_tokens FOR ALL
USING (user_id = auth.uid());

-- Trainers: read all push tokens (for notifications)
CREATE POLICY "trainers_read_all_push_tokens"
ON push_tokens FOR SELECT
USING (
  EXISTS (
    SELECT 1 FROM profiles
    WHERE id = auth.uid() AND is_trainer = true
  )
);

-- ============================================================
-- APP_SETTINGS POLICIES
-- ============================================================

-- Everyone can read app settings
CREATE POLICY "everyone_read_app_settings"
ON app_settings FOR SELECT
USING (true);

-- Only trainers can update app settings
CREATE POLICY "trainers_update_app_settings"
ON app_settings FOR UPDATE
USING (
  EXISTS (
    SELECT 1 FROM profiles
    WHERE id = auth.uid() AND is_trainer = true
  )
);

-- ============================================================
-- HELPER FUNCTIONS
-- ============================================================

-- Function to decrement unread count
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

-- Function to get user subscription status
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
-- SEED DATA (Development/Testing)
-- ============================================================

-- Note: In production, trainer account should be created via Supabase Auth Dashboard
-- This is just for reference

COMMENT ON SCHEMA public IS 'Personal Trainer App Schema - Created: 2026-01-09';
