/**
 * Navigation Types
 * Define screen params for type-safe navigation
 */

import { BottomTabScreenProps } from '@react-navigation/bottom-tabs';
import { CompositeScreenProps } from '@react-navigation/native';
import { StackScreenProps } from '@react-navigation/stack';

// Root Navigator (checks auth state and includes modal screens)
export type RootStackParamList = {
  Auth: undefined;
  Main: undefined;
  Upgrade: undefined;
  WorkoutExecution: { workoutId: string };
  Nutrition: undefined;
  Chat: { conversationId?: string; title?: string } | undefined;
  ExerciseDetail: { exerciseId: string };
  TrainerClients: undefined;
  ProgramDetail: { programId: string; programName: string };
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
};

// Auth Navigator (Login flow)
export type AuthStackParamList = {
  Welcome: undefined;
  Login: undefined;
  SignUp: undefined;
  OTP: { email: string; username: string };
};

// Main Navigator (Bottom tabs)
export type MainTabParamList = {
  Home: undefined;
  Exercises: undefined;
  Program: undefined;
  Progress: undefined;
  Community: undefined;
  Profile: undefined;
};

// Home Stack (nested in Home tab)
export type HomeStackParamList = {
  HomeMain: undefined;
  Upgrade: undefined;
};

// Program Stack (nested in Program tab)
export type ProgramStackParamList = {
  ProgramMain: undefined;
  WorkoutExecution: { workoutId: string; workoutName: string };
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
