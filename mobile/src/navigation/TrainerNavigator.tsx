/**
 * Trainer Navigator
 *
 * Bottom tabs for the trainer experience: Преглед, Клиенти, Пораки,
 * Библиотека, Профил. Shown instead of MainNavigator when
 * profile.is_trainer is true.
 */

import React, { useState } from 'react';
import { View, Text, TouchableOpacity, StyleSheet } from 'react-native';
import { createBottomTabNavigator } from '@react-navigation/bottom-tabs';
import { FONTS } from '../utils/constants';
import { useTheme } from '../theme/ThemeContext';
import type { AppColors } from '../theme/palettes';
import BottomBar from '../components/navigation/BottomBar';
import { ScreenContainer } from '../components/ui';

import TrainerDashboardScreen from '../screens/trainer/TrainerDashboardScreen';
import TrainerClientsScreen from '../screens/trainer/TrainerClientsScreen';
import TrainerInboxScreen from '../screens/trainer/TrainerInboxScreen';
import ExerciseEditorScreen from '../screens/trainer/ExerciseEditorScreen';
import ProgramBuilderScreen from '../screens/trainer/ProgramBuilderScreen';
import MealPlanBuilderScreen from '../screens/trainer/MealPlanBuilderScreen';
import MealTemplateLibraryScreen from '../screens/trainer/MealTemplateLibraryScreen';
import TrainerFeedScreen from '../screens/trainer/TrainerFeedScreen';
import ProfileScreen from '../screens/profile/ProfileScreen';

export type TrainerTabParamList = {
  TrainerDashboard: undefined;
  TrainerClientsTab: undefined;
  TrainerInbox: undefined;
  TrainerFeed: undefined;
  TrainerLibrary: undefined;
  Profile: undefined;
};

/** Library tab: segmented Вежби / Програми / Исхрана / Оброци hosting the four editors. */
const TrainerLibraryScreen: React.FC = () => {
  const { colors } = useTheme();
  const styles = React.useMemo(() => makeStyles(colors), [colors]);
  const [segment, setSegment] = useState<'exercises' | 'programs' | 'meals' | 'mealTemplates'>('exercises');

  return (
    <ScreenContainer scrollable={false} withHeader>
      <View style={styles.segmentRow}>
        <TouchableOpacity
          style={[styles.segment, segment === 'exercises' && styles.segmentActive]}
          onPress={() => setSegment('exercises')}
          activeOpacity={0.8}
        >
          <Text style={[styles.segmentText, segment === 'exercises' && styles.segmentTextActive]}>
            Вежби
          </Text>
        </TouchableOpacity>
        <TouchableOpacity
          style={[styles.segment, segment === 'programs' && styles.segmentActive]}
          onPress={() => setSegment('programs')}
          activeOpacity={0.8}
        >
          <Text style={[styles.segmentText, segment === 'programs' && styles.segmentTextActive]}>
            Програми
          </Text>
        </TouchableOpacity>
        <TouchableOpacity
          style={[styles.segment, segment === 'meals' && styles.segmentActive]}
          onPress={() => setSegment('meals')}
          activeOpacity={0.8}
        >
          <Text style={[styles.segmentText, segment === 'meals' && styles.segmentTextActive]}>
            Исхрана
          </Text>
        </TouchableOpacity>
        <TouchableOpacity
          style={[styles.segment, segment === 'mealTemplates' && styles.segmentActive]}
          onPress={() => setSegment('mealTemplates')}
          activeOpacity={0.8}
        >
          <Text style={[styles.segmentText, segment === 'mealTemplates' && styles.segmentTextActive]}>
            Оброци
          </Text>
        </TouchableOpacity>
      </View>
      {segment === 'exercises' ? (
        <ExerciseEditorScreen />
      ) : segment === 'programs' ? (
        <ProgramBuilderScreen />
      ) : segment === 'meals' ? (
        <MealPlanBuilderScreen />
      ) : (
        <MealTemplateLibraryScreen />
      )}
    </ScreenContainer>
  );
};

const Tab = createBottomTabNavigator<TrainerTabParamList>();

const TrainerNavigator: React.FC = () => {
  const { colors } = useTheme();
  return (
    <Tab.Navigator
      tabBar={props => <BottomBar {...props} />}
      screenOptions={{
        headerShown: false,
        tabBarHideOnKeyboard: true,
        lazy: true,
        freezeOnBlur: true,
      }}
      sceneContainerStyle={{ backgroundColor: colors.background }}
    >
      <Tab.Screen name="TrainerDashboard" component={TrainerDashboardScreen} />
      <Tab.Screen name="TrainerClientsTab" component={TrainerClientsScreen} />
      <Tab.Screen name="TrainerInbox" component={TrainerInboxScreen} />
      <Tab.Screen name="TrainerFeed" component={TrainerFeedScreen} />
      <Tab.Screen name="TrainerLibrary" component={TrainerLibraryScreen} />
      <Tab.Screen name="Profile" component={ProfileScreen} />
    </Tab.Navigator>
  );
};

const makeStyles = (c: AppColors) => StyleSheet.create({
  segmentRow: {
    flexDirection: 'row',
    backgroundColor: c.surface,
    borderRadius: 9999,
    borderWidth: 1,
    borderColor: c.border,
    padding: 4,
    marginHorizontal: 20,
    marginTop: 4,
    marginBottom: 16,
  },
  segment: {
    flex: 1,
    alignItems: 'center',
    paddingVertical: 8,
    borderRadius: 9999,
  },
  segmentActive: {
    backgroundColor: c.primaryTint,
    borderWidth: 1,
    borderColor: c.primaryTintBorder,
  },
  segmentText: {
    fontFamily: FONTS.bodyBold,
    fontSize: FONTS.sizes.sm,
    color: c.textSecondary,
  },
  segmentTextActive: {
    color: c.primaryLight,
  },
});

export default TrainerNavigator;
