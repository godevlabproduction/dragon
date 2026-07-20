/**
 * App Navigator (Root)
 *
 * Checks auth state and shows either Auth or Main navigator
 * Also includes modal screens (Upgrade, WorkoutExecution) and the
 * first-run OnboardingGate for new clients.
 * Uses native-stack for native screen transitions.
 */

import React from 'react';
import { View, ActivityIndicator } from 'react-native';
import { createNativeStackNavigator } from '@react-navigation/native-stack';
import { useAuthContext } from '../contexts/AuthContext';
import { RootStackParamList } from './types';
import AuthNavigator from './AuthNavigator';
import MainNavigator from './MainNavigator';
import TrainerNavigator from './TrainerNavigator';
import UpgradeScreen from '../screens/home/UpgradeScreen';
import WorkoutExecutionScreen from '../screens/workout/WorkoutExecutionScreen';
import NutritionScreen from '../screens/nutrition/NutritionScreen';
import ChatScreen from '../screens/chat/ChatScreen';
import ExerciseDetailScreen from '../screens/exercises/ExerciseDetailScreen';
import { TrainerClientsScreen, TrainerClientDetailScreen, ProgramDetailScreen, GroupManageScreen } from '../screens/trainer';
import {
  GroupScreen,
  CommentsScreen,
  FriendsScreen,
  DmChatScreen,
  MiniProfileScreen,
  NotificationsScreen,
  MessagesScreen,
} from '../screens/social';
import AchievementsScreen from '../screens/progress/AchievementsScreen';
import HomeEditScreen from '../screens/home/HomeEditScreen';
import ProgressPhotosScreen from '../screens/progress/ProgressPhotosScreen';
import OnboardingGate from '../components/onboarding/OnboardingGate';
import { useTheme } from '../theme/ThemeContext';

const Stack = createNativeStackNavigator<RootStackParamList>();

const AppNavigator: React.FC = () => {
  const { user, profile, loading } = useAuthContext();
  const { colors } = useTheme();
  const isTrainer = Boolean(profile?.is_trainer);

  // Show loading spinner while checking auth state
  if (loading) {
    return (
      <View style={{ flex: 1, justifyContent: 'center', alignItems: 'center', backgroundColor: colors.background }}>
        <ActivityIndicator size="large" color={colors.primary} />
      </View>
    );
  }

  return (
    <>
      <Stack.Navigator screenOptions={{ headerShown: false }}>
        {user ? (
          <>
            <Stack.Screen name="Main" component={isTrainer ? TrainerNavigator : MainNavigator} />
            <Stack.Screen name="Upgrade" component={UpgradeScreen} />
            <Stack.Screen name="WorkoutExecution" component={WorkoutExecutionScreen} />
            <Stack.Screen name="Nutrition" component={NutritionScreen} />
            <Stack.Screen name="Chat" component={ChatScreen} />
            <Stack.Screen name="ExerciseDetail" component={ExerciseDetailScreen} />
            <Stack.Screen name="TrainerClients" component={TrainerClientsScreen} />
            <Stack.Screen name="TrainerClientDetail" component={TrainerClientDetailScreen} />
            <Stack.Screen name="ProgramDetail" component={ProgramDetailScreen} />
            <Stack.Screen name="Group" component={GroupScreen} />
            <Stack.Screen name="GroupManage" component={GroupManageScreen} />
            <Stack.Screen name="Comments" component={CommentsScreen} />
            <Stack.Screen name="Friends" component={FriendsScreen} />
            <Stack.Screen name="DmChat" component={DmChatScreen} />
            <Stack.Screen name="MiniProfile" component={MiniProfileScreen} />
            <Stack.Screen name="Notifications" component={NotificationsScreen} />
            <Stack.Screen name="Messages" component={MessagesScreen} />
            <Stack.Screen name="Achievements" component={AchievementsScreen} />
            <Stack.Screen name="HomeEdit" component={HomeEditScreen} />
            <Stack.Screen name="ProgressPhotos" component={ProgressPhotosScreen} />
          </>
        ) : (
          <Stack.Screen name="Auth" component={AuthNavigator} />
        )}
      </Stack.Navigator>
      {user && !isTrainer && <OnboardingGate />}
    </>
  );
};

export default AppNavigator;
