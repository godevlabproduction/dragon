/**
 * App Navigator (Root)
 *
 * Checks auth state and shows either Auth or Main navigator
 * Also includes modal screens (WorkoutExecution) and the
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
import WorkoutExecutionScreen from '../screens/workout/WorkoutExecutionScreen';
import NutritionScreen from '../screens/nutrition/NutritionScreen';
import MyProgramsScreen from '../screens/program/MyProgramsScreen';
import AssignedProgramDetailScreen from '../screens/program/AssignedProgramDetailScreen';
import WeightSettingsScreen from '../screens/progress/WeightSettingsScreen';
import WeightDetailScreen from '../screens/progress/WeightDetailScreen';
import WorkoutHistoryScreen from '../screens/workout/WorkoutHistoryScreen';
import ChatScreen from '../screens/chat/ChatScreen';
import CardDetailScreen from '../screens/chat/CardDetailScreen';
import ExercisePickerScreen from '../screens/trainer/ExercisePickerScreen';
import MealDetailScreen from '../screens/nutrition/MealDetailScreen';
import AddMeasurementsScreen from '../screens/progress/AddMeasurementsScreen';
import GoalFormScreen from '../screens/home/GoalFormScreen';
import AddMealEntryScreen from '../screens/nutrition/AddMealEntryScreen';
import EditMealEntryScreen from '../screens/nutrition/EditMealEntryScreen';
import NutritionGoalsScreen from '../screens/nutrition/NutritionGoalsScreen';
import WeeklyMealPlanScreen from '../screens/nutrition/WeeklyMealPlanScreen';
import PersonalDataScreen from '../screens/profile/PersonalDataScreen';
import ExerciseFormScreen from '../screens/trainer/ExerciseFormScreen';
import MealPlanItemFormScreen from '../screens/trainer/MealPlanItemFormScreen';
import AssignMealPlanScreen from '../screens/trainer/AssignMealPlanScreen';
import ProgramFormScreen from '../screens/trainer/ProgramFormScreen';
import WorkoutFormScreen from '../screens/trainer/WorkoutFormScreen';
import WorkoutExerciseFormScreen from '../screens/trainer/WorkoutExerciseFormScreen';
import AdhocExercisePickerScreen from '../screens/workout/AdhocExercisePickerScreen';
import MealTemplateFormScreen from '../screens/trainer/MealTemplateFormScreen';
import ComposePostScreen from '../screens/social/ComposePostScreen';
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
  ShareCardScreen,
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
      <Stack.Navigator screenOptions={{ headerShown: false, freezeOnBlur: true, contentStyle: { backgroundColor: colors.background } }}>
        {user ? (
          <>
            <Stack.Screen name="Main" component={isTrainer ? TrainerNavigator : MainNavigator} />
            <Stack.Screen name="WorkoutExecution" component={WorkoutExecutionScreen} />
            <Stack.Screen name="Nutrition" component={NutritionScreen} />
            <Stack.Screen name="MyPrograms" component={MyProgramsScreen} />
            <Stack.Screen name="WorkoutHistory" component={WorkoutHistoryScreen} />
            <Stack.Screen name="Chat" component={ChatScreen} />
            <Stack.Screen name="ExerciseDetail" component={ExerciseDetailScreen} />
            <Stack.Screen name="TrainerClients" component={TrainerClientsScreen} />
            <Stack.Screen name="TrainerClientDetail" component={TrainerClientDetailScreen} />
            <Stack.Screen name="ProgramDetail" component={ProgramDetailScreen} />
            <Stack.Screen name="AssignedProgramDetail" component={AssignedProgramDetailScreen} />
            <Stack.Screen name="WeightSettings" component={WeightSettingsScreen} />
            <Stack.Screen name="WeightDetail" component={WeightDetailScreen} />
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
            <Stack.Screen name="CardDetail" component={CardDetailScreen} />
            <Stack.Screen name="ShareCard" component={ShareCardScreen} />
            <Stack.Screen name="ExercisePicker" component={ExercisePickerScreen} />
            <Stack.Screen name="MealDetail" component={MealDetailScreen} />
            <Stack.Screen name="AddMeasurements" component={AddMeasurementsScreen} />
            <Stack.Screen name="GoalForm" component={GoalFormScreen} />
            <Stack.Screen name="AddMealEntry" component={AddMealEntryScreen} />
            <Stack.Screen name="EditMealEntry" component={EditMealEntryScreen} />
            <Stack.Screen name="NutritionGoals" component={NutritionGoalsScreen} />
            <Stack.Screen name="WeeklyMealPlan" component={WeeklyMealPlanScreen} />
            <Stack.Screen name="PersonalData" component={PersonalDataScreen} />
            <Stack.Screen name="ExerciseForm" component={ExerciseFormScreen} />
            <Stack.Screen name="MealPlanItemForm" component={MealPlanItemFormScreen} />
            <Stack.Screen name="AssignMealPlan" component={AssignMealPlanScreen} />
            <Stack.Screen name="ProgramForm" component={ProgramFormScreen} />
            <Stack.Screen name="WorkoutForm" component={WorkoutFormScreen} />
            <Stack.Screen name="WorkoutExerciseForm" component={WorkoutExerciseFormScreen} />
            <Stack.Screen name="AdhocExercisePicker" component={AdhocExercisePickerScreen} />
            <Stack.Screen name="MealTemplateForm" component={MealTemplateFormScreen} />
            <Stack.Screen name="ComposePost" component={ComposePostScreen} />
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
