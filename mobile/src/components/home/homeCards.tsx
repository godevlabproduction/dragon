/**
 * Home dashboard card registry · maps each HomeCardKey to its label, icon and
 * self-contained card component. The Home screen and the layout-edit screen
 * both read from here so cards stay in one place.
 */

import React from 'react';
import {
  LucideIcon,
  Dumbbell,
  Flame,
  Droplet,
  Utensils,
  Scale,
  Trophy,
  CalendarDays,
  Ruler,
  TrendingUp,
  PieChart,
  Target,
  Award,
} from 'lucide-react-native';
import { HomeCardKey } from './homeLayout';
import { CoachCard } from './cards/CoachCard';
import { WorkoutCard } from './cards/WorkoutCard';
import { WeeklyGoalCard } from './cards/WeeklyGoalCard';
import { CaloriesCard } from './cards/CaloriesCard';
import { HydrationCard } from './cards/HydrationCard';
import { MacrosCard } from './cards/MacrosCard';
import { WeightCard } from './cards/WeightCard';
import { StreakCard } from './cards/StreakCard';
import { WeeklyCard } from './cards/WeeklyCard';
import { MealPlanCard } from './cards/MealPlanCard';
import { RecordsCard } from './cards/RecordsCard';
import { MeasurementsCard } from './cards/MeasurementsCard';

export interface HomeCardMeta {
  key: HomeCardKey;
  label: string;
  icon: LucideIcon;
  Component: React.FC;
}

export const HOME_CARDS: Record<HomeCardKey, HomeCardMeta> = {
  coach: { key: 'coach', label: 'Тренер', icon: Award, Component: CoachCard },
  workout: { key: 'workout', label: 'Денешен тренинг', icon: Dumbbell, Component: WorkoutCard },
  weeklygoal: { key: 'weeklygoal', label: 'Неделна цел', icon: Target, Component: WeeklyGoalCard },
  calories: { key: 'calories', label: 'Калории денес', icon: Flame, Component: CaloriesCard },
  hydration: { key: 'hydration', label: 'Хидратација', icon: Droplet, Component: HydrationCard },
  macros: { key: 'macros', label: 'Макроси', icon: PieChart, Component: MacrosCard },
  weight: { key: 'weight', label: 'Тежина', icon: Scale, Component: WeightCard },
  streak: { key: 'streak', label: 'Серија и ниво', icon: TrendingUp, Component: StreakCard },
  weekly: { key: 'weekly', label: 'Неделен напредок', icon: CalendarDays, Component: WeeklyCard },
  mealplan: { key: 'mealplan', label: 'Оброци денес', icon: Utensils, Component: MealPlanCard },
  records: { key: 'records', label: 'Рекорди', icon: Trophy, Component: RecordsCard },
  measurements: { key: 'measurements', label: 'Мерења', icon: Ruler, Component: MeasurementsCard },
};
