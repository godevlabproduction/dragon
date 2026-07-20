/**
 * App Models
 *
 * App-specific types and interfaces
 */

export interface AuthCredentials {
  email: string;
  username: string;
}

export interface OTPVerification {
  email: string;
  token: string;
}

export interface UserProfile {
  id: string;
  username: string;
  email: string;
  fullName: string | null;
  isPremium: boolean;
  isTrainer: boolean;
}

export interface ExerciseFilter {
  muscleGroup?: string;
  difficulty?: string;
  searchQuery?: string;
}

export interface WorkoutProgress {
  workoutId: string;
  exercisesCompleted: number;
  totalExercises: number;
  startedAt: string;
  isComplete: boolean;
}

export interface ChatMessage {
  id: string;
  senderId: string;
  content: string;
  imageUrl?: string;
  timestamp: string;
  isRead: boolean;
  isSent: boolean;
}

export interface ProgressStats {
  currentWeight: number;
  weightChange: number;
  bmi: number;
  lastUpdated: string;
}

export interface SubscriptionInfo {
  isPremium: boolean;
  status: 'active' | 'canceled' | 'expired' | 'trial';
  expiresAt: string | null;
  price: string;
}

export interface NotificationPayload {
  type: 'new_message' | 'new_plan' | 'workout_reminder' | 'progress_reminder';
  data: any;
}

export const MUSCLE_GROUPS_MK = [
  'Гради',
  'Раце',
  'Рамена',
  'Грб',
  'Нозе',
  'Стомак',
  'Глутеус',
  'Кардио',
];

export const MUSCLE_GROUPS_EN = [
  'Chest',
  'Arms',
  'Shoulders',
  'Back',
  'Legs',
  'Abs',
  'Glutes',
  'Cardio',
];

export const DIFFICULTY_LEVELS_MK = ['Почетник', 'Среден', 'Напреден'];
export const DIFFICULTY_LEVELS_EN = ['Beginner', 'Intermediate', 'Advanced'];

export const DAYS_OF_WEEK_MK = [
  'Понеделник',
  'Вторник',
  'Среда',
  'Четврток',
  'Петок',
  'Сабота',
  'Недела',
];
