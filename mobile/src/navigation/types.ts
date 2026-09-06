/**
 * Navigation Types
 * Define screen params for type-safe navigation
 */

import { BottomTabScreenProps } from '@react-navigation/bottom-tabs';
import { CompositeScreenProps } from '@react-navigation/native';
import { StackScreenProps } from '@react-navigation/stack';
import type { ShareCard } from '../types/cards';
import type { MealPlanItem, NutritionEntry, Exercise, MealSlot, Workout, WorkoutExercise, MealTemplate } from '../types/database';
import type { UserGoal } from '../hooks/useUserGoals';

// Root Navigator (checks auth state and includes modal screens)
export type RootStackParamList = {
  Auth: undefined;
  Main: undefined;
  WorkoutExecution: { workoutId?: string; adhoc?: boolean };
  Nutrition: undefined;
  Chat: { conversationId?: string; title?: string } | undefined;
  ExerciseDetail: { exerciseId: string };
  TrainerClients: undefined;
  ProgramDetail: { programId: string; programName: string };
  AssignedProgramDetail: { programId: string; programName: string };
  WeightSettings: undefined;
  WeightDetail: undefined;
  MyPrograms: undefined;
  WorkoutHistory: undefined;
  TrainerClientDetail: { clientId: string; clientName: string };
  // Phase 2 social
  Group: { groupId: string; groupName: string };
  GroupManage: { groupId: string; groupName: string };
  Comments: { postId: string };
  Friends: undefined;
  DmChat: { otherUserId: string; otherName: string };
  MiniProfile: { userId: string };
  Notifications: undefined;
  Messages: undefined;
  Achievements: { userId?: string } | undefined;
  HomeEdit: undefined;
  ProgressPhotos: { userId?: string } | undefined;
  CardDetail: { card: ShareCard };
  ShareCard: { card: ShareCard };
  ExercisePicker: { workoutId: string };
  MealDetail: { item: MealPlanItem };
  AddMeasurements: undefined;
  GoalForm: { goal?: UserGoal } | undefined;
  AddMealEntry: { date: string };
  EditMealEntry: { entry: NutritionEntry };
  NutritionGoals: undefined;
  WeeklyMealPlan: undefined;
  PersonalData: undefined;
  ExerciseForm: { exercise?: Exercise } | undefined;
  MealPlanItemForm: { planId: string; weekday: number; slot: MealSlot; item?: MealPlanItem };
  AssignMealPlan: { planId: string; planName: string };
  ProgramForm: undefined;
  WorkoutForm: { programId: string; workout?: Workout };
  WorkoutExerciseForm: { workoutExercise: WorkoutExercise };
  MealTemplateForm: { template?: MealTemplate } | undefined;
  AdhocExercisePicker: {
    addedExerciseIds: string[];
    initialSets: number;
    onPick: (exercise: any, sets: number) => void;
  };
  ComposePost: {
    title: string;
    onSubmit: (opts: {
      content: string;
      imageUri?: string;
      imageMimeType?: string;
      onImageProgress?: (pct: number) => void;
    }) => Promise<{ success: boolean; error?: string }>;
  };
  CoachStory: undefined;
  // Moved out of MainTabParamList (client bottom tabs) — see that type's
  // comment. Not touched for the trainer navigator, which keeps its own
  // tab-based Profile.
  Profile: undefined;
  RecipeDetail: { mealId: string };
  MyRecipeForm: { recipe?: MealTemplate } | undefined;
};

// Auth Navigator (Login flow)
export type AuthStackParamList = {
  Welcome: undefined;
  Login: undefined;
  SignUp: undefined;
  OTP: { email: string; username: string };
  CoachStory: undefined;
};

// Main Navigator (Bottom tabs)
// Profile moved to the root stack (reachable via the header avatar, see
// AppHeader.tsx) to make room for Food — see CoachStory for the same
// header-avatar pattern this reuses.
export type MainTabParamList = {
  Home: undefined;
  Exercises: undefined;
  Program: undefined;
  Food: undefined;
  Progress: undefined;
  Community: undefined;
};

// Home Stack (nested in Home tab)
export type HomeStackParamList = {
  HomeMain: undefined;
};

// Program Stack (nested in Program tab)
export type ProgramStackParamList = {
  ProgramMain: undefined;
  WorkoutExecution: { workoutId?: string; workoutName?: string; adhoc?: boolean };
};

// Chat Stack
export type ChatStackParamList = {
  ChatMain: undefined;
  ChatLocked: undefined;
};

// Type helpers for screens
export type RootStackScreenProps<T extends keyof RootStackParamList> = StackScreenProps<
  RootStackParamList,
  T
>;

export type AuthStackScreenProps<T extends keyof AuthStackParamList> = StackScreenProps<
  AuthStackParamList,
  T
>;

export type MainTabScreenProps<T extends keyof MainTabParamList> = CompositeScreenProps<
  BottomTabScreenProps<MainTabParamList, T>,
  RootStackScreenProps<keyof RootStackParamList>
>;

export type HomeStackScreenProps<T extends keyof HomeStackParamList> = CompositeScreenProps<
  StackScreenProps<HomeStackParamList, T>,
  MainTabScreenProps<'Home'>
>;

export type ProgramStackScreenProps<T extends keyof ProgramStackParamList> = CompositeScreenProps<
  StackScreenProps<ProgramStackParamList, T>,
  MainTabScreenProps<'Program'>
>;
