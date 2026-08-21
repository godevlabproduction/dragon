/**
 * Main Navigator
 *
 * Bottom tab navigation: Home, Exercises, Program, Progress, Profile
 */

import React from 'react';
import { createBottomTabNavigator } from '@react-navigation/bottom-tabs';
import { MainTabParamList } from './types';
import { useTheme } from '../theme/ThemeContext';
import BottomBar from '../components/navigation/BottomBar';

// Import actual screens
import HomeScreen from '../screens/home/HomeScreen';
import ExercisesScreen from '../screens/exercises/ExercisesScreen';
import ProgramScreen from '../screens/program/ProgramScreen';
import ProgressScreen from '../screens/progress/ProgressScreen';
import FeedScreen from '../screens/social/FeedScreen';
import ProfileScreen from '../screens/profile/ProfileScreen';

const Tab = createBottomTabNavigator<MainTabParamList>();

const MainNavigator: React.FC = () => {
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
      <Tab.Screen name="Home" component={HomeScreen} options={{ tabBarLabel: 'Почетна' }} />
      <Tab.Screen name="Exercises" component={ExercisesScreen} options={{ tabBarLabel: 'Вежби' }} />
      <Tab.Screen name="Program" component={ProgramScreen} options={{ tabBarLabel: 'План' }} />
      <Tab.Screen name="Progress" component={ProgressScreen} options={{ tabBarLabel: 'Напредок' }} />
      <Tab.Screen name="Community" component={FeedScreen} options={{ tabBarLabel: 'Заедница' }} />
      <Tab.Screen name="Profile" component={ProfileScreen} options={{ tabBarLabel: 'Профил' }} />
    </Tab.Navigator>
  );
};

export default MainNavigator;
