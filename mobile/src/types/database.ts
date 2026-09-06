/**
 * Database Types
 *
 * TypeScript types matching Supabase schema
 * Generated from database schema
 */

export type SubscriptionTier = 'free' | 'premium';
export type SubscriptionStatus = 'active' | 'canceled' | 'expired' | 'trial';
export type DifficultyLevel = 'beginner' | 'intermediate' | 'advanced';
export type PhotoType = 'front' | 'side' | 'back';
export type DeviceType = 'ios' | 'android';

export interface Profile {
  id: string;
  email: string;
  username: string;
  full_name: string | null;
  subscription_tier: SubscriptionTier;
  subscription_status: SubscriptionStatus;
  subscription_expires_at: string | null;
  revenuecat_customer_id: string | null;
  is_trainer: boolean;
  avatar_url: string | null;
  daily_calorie_goal?: number | null;
  daily_protein_goal?: number | null;
  daily_carbs_goal?: number | null;
  daily_fat_goal?: number | null;
  home_layout?: { key: string; visible: boolean }[] | null;
  height_cm?: number | null;
  fitness_goal?: string | null;
  experience_level?: string | null;
  gender?: 'male' | 'female' | null;
  /** YYYY-MM-DD */
  birth_date?: string | null;
  weekly_workout_goal?: number | null;
  /** 1 (Mon) .. 7 (Sun) · client-set reminder day, doesn't restrict logging. */
  weekly_weighin_day?: number | null;
  /** When true, the reminder is daily and weekly_weighin_day is ignored. */
  weekly_weighin_daily?: boolean;
  /** Client-set goal weight, used for progress + projected-date display. */
  target_weight_kg?: number | null;
  created_at: string;
  updated_at: string;
}

export interface Exercise {
  id: string;
  name_en: string;
  name_mk: string;
  description_mk: string | null;
  /** Newline-separated performance steps (MK). When set, description_mk is a short intro. */
  instructions_mk?: string | null;
  muscle_groups: string[];
  /** Sub-muscle in EN (delts, lats, biceps, quads...). Null for legacy rows. */
  target?: string | null;
  difficulty: DifficultyLevel;
  youtube_url: string | null;
  video_url: string | null;
  /** Per-gender demo animations. Fall back to video_url when absent. */
  video_url_male?: string | null;
  video_url_female?: string | null;
  thumbnail_url: string | null;
  equipment?: string | null;
  is_starter_exercise: boolean;
  created_by: string;
  created_at: string;
}

export interface Program {
  id: string;
  name: string;
  description: string | null;
  duration_weeks: number;
  days_per_week: number;
  difficulty: DifficultyLevel;
  is_starter: boolean;
  created_by: string;
  created_at: string;
}

export interface Workout {
  id: string;
  program_id: string | null;
  name: string;
  description: string | null;
  estimated_duration_minutes: number | null;
  /** 1 (Mon) .. 7 (Sun), one or more · which day(s) of the week this
   * workout is placed on in the program's weekly grid (e.g. a Back/Biceps
   * workout run twice a week). Null/empty when never explicitly placed. */
  day_numbers: number[] | null;
  created_by: string;
  created_at: string;
}

export interface SetDetail {
  set: number;
  weight_kg: number | null;
  reps: string | null;
  rest_seconds: number | null;
}

export interface WorkoutExercise {
  id: string;
  workout_id: string;
  exercise_id: string;
  order_index: number;
  sets: number;
  reps: string;
  rest_seconds: number;
  notes: string | null;
  /** Optional per-set weight/rest breakdown · null = use the flat fields above for every set. */
  set_details: SetDetail[] | null;
  exercise?: Exercise; // Joined data
}

export interface WeeklyPlan {
  id: string;
  user_id: string;
  program_id: string | null;
  week_number: number;
  start_date: string;
  end_date: string;
  coach_notes: string | null;
  assigned_by: string;
  created_at: string;
  program?: { name: string } | null; // Joined data
  workout_days?: WorkoutDay[]; // Joined data
}

export interface WorkoutDay {
  id: string;
  weekly_plan_id: string;
  day_number: number;
  day_name: string;
  workout_id: string | null;
  is_rest_day: boolean;
  workout?: Workout; // Joined data
}

export interface WorkoutLog {
  id: string;
  user_id: string;
  workout_id: string;
  weekly_plan_id: string | null;
  started_at: string;
  completed_at: string | null;
  notes: string | null;
  created_at: string;
  workout?: Workout; // Joined data
}

export interface WorkoutLogExercise {
  id: string;
  workout_log_id: string;
  exercise_id: string;
  sets_completed: SetData[];
  created_at: string;
  exercise?: Exercise; // Joined data
}

export interface SetData {
  set: number;
  weight_kg: number;
  reps: number;
}

export interface ProgressEntry {
  id: string;
  user_id: string;
  date: string;
  weight_kg: number;
  height_cm: number | null;
  bmi: number | null;
  notes: string | null;
  created_at: string;
}

export interface BodyMeasurement {
  id: string;
  user_id: string;
  date: string;
  chest_cm: number | null;
  waist_cm: number | null;
  hips_cm: number | null;
  left_arm_cm: number | null;
  right_arm_cm: number | null;
  left_leg_cm: number | null;
  right_leg_cm: number | null;
  created_at: string;
}

export interface ProgressPhoto {
  id: string;
  user_id: string;
  photo_url: string;
  photo_type: PhotoType;
  taken_at: string;
  storage_path: string;
  created_at: string;
}

export interface Conversation {
  id: string;
  user_id: string;
  trainer_id: string;
  last_message_at: string | null;
  unread_count_user: number;
  unread_count_trainer: number;
  created_at: string;
  /** User ids that muted this thread · checked by the push trigger to suppress OS notifications. */
  muted_by: string[];
}

/** emoji -> array of user ids who reacted with it, e.g. {"❤️": ["uuid1"]} */
export type MessageReactions = Record<string, string[]>;

export interface Message {
  id: string;
  conversation_id: string;
  sender_id: string;
  recipient_id: string;
  content: string;
  image_url: string | null;
  media_url?: string | null;
  media_type?: 'image' | 'audio' | 'video' | null;
  media_meta?: Record<string, unknown> | null;
  card?: import('./cards').ShareCard | null;
  read_at: string | null;
  reactions: MessageReactions;
  reply_to_id: string | null;
  edited_at: string | null;
  created_at: string;
}

export interface PushToken {
  id: string;
  user_id: string;
  expo_push_token: string;
  device_type: DeviceType;
  created_at: string;
}

export interface AppSettings {
  id: string;
  key: string;
  value: any; // JSON
  updated_at: string;
}

export interface NutritionEntry {
  id: string;
  user_id: string;
  name: string;
  calories: number;
  protein_g: number | null;
  carbs_g: number | null;
  fat_g: number | null;
  eaten_at: string; // YYYY-MM-DD
  meal_plan_item_id?: string | null;
  created_at: string;
}

export interface WaterIntake {
  id: string;
  user_id: string;
  amount_ml: number;
  logged_at: string; // YYYY-MM-DD
  created_at: string;
}

// Joined/Extended Types

export interface WorkoutWithExercises extends Workout {
  workout_exercises: WorkoutExercise[];
}

export interface WeeklyPlanWithDays extends Omit<WeeklyPlan, 'workout_days'> {
  workout_days: WorkoutDayWithWorkout[];
}

export interface WorkoutDayWithWorkout extends Omit<WorkoutDay, 'workout'> {
  workout: WorkoutWithExercises | null;
}

export interface WorkoutLogWithExercises extends WorkoutLog {
  workout_log_exercises: WorkoutLogExercise[];
}

// Meal plans + nutrition (Phase 2C)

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

export interface MealComponent {
  food_id: string | null; // null = a one-off ingredient not in the foods table
  name: string;
  grams: number;
  kcal: number;
  protein: number;
  carbs: number;
  fat: number;
}

/** A coach's reusable "whole meal" · same table the web Meals screen uses. */
export interface MealTemplate {
  id: string;
  created_by: string;
  name: string;
  calories: number;
  protein_g: number | null;
  carbs_g: number | null;
  fat_g: number | null;
  components: MealComponent[];
  prep_notes: string | null;
  image_url: string | null;
  /** Freeform coach label ("Пред тренинг" etc.) for grouping the client-
   * facing library into sub-sections. Only meaningful for trainer-authored
   * rows — a client's own personal recipes stay a flat list. */
  category: string | null;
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
  prep_notes: string | null;
  /** Meal photo copied from the coach's meal template (R2 public URL). */
  image_url?: string | null;
  /** Ingredient breakdown, copied from a meal_templates row when picked and
   *  independently editable from there — same shape/pattern as
   *  MealTemplate.components. */
  components: MealComponent[];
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

export interface CoachStory {
  id: string;
  trainer_id: string;
  hero_photo_url: string | null;
  bio: string | null;
  achievements: string[];
  quotes: string[];
  updated_at: string;
}
