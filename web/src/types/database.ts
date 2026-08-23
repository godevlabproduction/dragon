/**
 * Database Types
 *
 * TypeScript types matching Supabase schema (same as mobile)
 */

export type SubscriptionTier = 'free' | 'premium';
export type SubscriptionStatus = 'active' | 'canceled' | 'expired' | 'trial';
export type Difficulty = 'beginner' | 'intermediate' | 'advanced';
export type PhotoType = 'front' | 'side' | 'back';

export interface Profile {
  id: string;
  email: string;
  username: string;
  subscription_tier: SubscriptionTier;
  subscription_status: SubscriptionStatus;
  subscription_expires_at?: string;
  revenuecat_customer_id?: string;
  is_trainer: boolean;
  created_at: string;
  updated_at: string;
}

export interface Exercise {
  id: string;
  name_en: string;
  name_mk: string;
  description_mk?: string;
  muscle_groups: string[];
  difficulty: Difficulty;
  youtube_url: string;
  is_starter_exercise: boolean;
  created_by: string;
  created_at: string;
}

export interface Program {
  id: string;
  name: string;
  description?: string;
  duration_weeks: number;
  days_per_week: number;
  difficulty: Difficulty;
  is_starter: boolean;
  created_by: string;
  created_at: string;
}

export interface Workout {
  id: string;
  program_id: string;
  name: string;
  description?: string;
  week_number: number;
  day_number: number;
  estimated_duration_minutes?: number;
  created_at: string;
}

export interface WorkoutExercise {
  id: string;
  workout_id: string;
  exercise_id: string;
  order_index: number;
  sets: number;
  reps: string;
  rest_seconds?: number;
  notes?: string;
}

export interface WeeklyPlan {
  id: string;
  user_id: string;
  program_id: string;
  week_number: number;
  start_date: string;
  end_date: string;
  coach_notes?: string;
  assigned_by: string;
  created_at: string;
}

export interface WorkoutDay {
  id: string;
  weekly_plan_id: string;
  day_number: number;
  day_name: string;
  workout_id?: string;
  is_rest_day: boolean;
}

export interface ProgressEntry {
  id: string;
  user_id: string;
  date: string;
  weight_kg: number;
  bmi?: number;
}

export interface Conversation {
  id: string;
  user_id: string;
  trainer_id: string;
  last_message_at?: string;
  unread_count_user: number;
  unread_count_trainer: number;
  created_at: string;
}

export interface Message {
  id: string;
  conversation_id: string;
  sender_id: string;
  recipient_id: string;
  content: string;
  image_url?: string;
  read_at?: string;
  created_at: string;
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
