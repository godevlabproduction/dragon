/**
 * WorkoutCard ('workout') · today's workout hero.
 * Ported from the inline HomeScreen hero: resolves today's workout from the
 * weekly plan (workout_days → day_number), shows a rest-day state, and starts
 * the workout via WorkoutExecution.
 */

import React, { useCallback, useMemo, useState } from 'react';
import {
  View,
  Text,
  StyleSheet,
  ImageBackground,
  TouchableOpacity,
} from 'react-native';
import { LinearGradient } from 'expo-linear-gradient';
import { useNavigation, useFocusEffect } from '@react-navigation/native';
import { Clock, Dumbbell, Play } from 'lucide-react-native';
import { Button } from '../../common';
import { useAuthContext } from '../../../contexts/AuthContext';
import { useWeeklyPlan } from '../../../hooks/useWeeklyPlan';
import { useFocusRefetch } from '../../../hooks/useFocusRefetch';
import { loadSession, SavedWorkoutSession } from '../../../services/workoutSession';
import { FONTS, SPACING } from '../../../utils/constants';
import { useTheme } from '../../../theme/ThemeContext';
import type { AppColors } from '../../../theme/palettes';

// Content sits over a permanent dark image scrim (see LinearGradient below),
// so labels/title stay light in BOTH themes · hence the fixed white values.
const ON_SCRIM = 'rgba(255,255,255,0.75)';

// One photo of the gym per weekday, so the card is not the same every day.
const HERO_IMAGES = [
  require('../../../../assets/brand/gore-siroka.jpg'),
  require('../../../../assets/brand/logo-ogledalo-siroka.jpg'),
  require('../../../../assets/brand/hero-mashini.jpg'),
  require('../../../../assets/brand/sala.jpg'),
  require('../../../../assets/brand/pateki.jpg'),
  require('../../../../assets/brand/recepcija.jpg'),
  require('../../../../assets/brand/logo-dzid-siroka.jpg'),
];

export const WorkoutCard: React.FC = () => {
  const navigation = useNavigation<any>();
  const { user } = useAuthContext();
  const { weeklyPlan, weeklyPlans, loading, refetch } = useWeeklyPlan();
  const { colors } = useTheme();
  const styles = React.useMemo(() => makeStyles(colors), [colors]);

  // A newly activated plan (MyPrograms) must show up when Home refocuses.
  useFocusRefetch(refetch, 5_000);

  // Unfinished session (<12h) persisted by WorkoutExecution · offers a
  // "Продолжи тренинг" resume. Re-checked on every focus so finishing or
  // abandoning a workout drops the button immediately on return.
  const [savedSession, setSavedSession] = useState<SavedWorkoutSession | null>(null);
  useFocusEffect(
    useCallback(() => {
      let active = true;
      loadSession(user?.id).then((session) => {
        if (active) setSavedSession(session);
      });
      return () => {
        active = false;
      };
    }, [user?.id])
  );

  const todaysWorkout = useMemo(() => {
    if (!weeklyPlan) return null;
    const today = new Date();
    const dayNumber = today.getDay() === 0 ? 7 : today.getDay();
    // Several programs can run at once · one resting today must not hide
    // another's workout.
    const todaysDays = weeklyPlans.flatMap(
      plan => plan.workout_days?.filter(day => day.day_number === dayNumber) ?? []
    );
    const todaysDay = todaysDays.find(day => !day.is_rest_day && day.workout) ?? todaysDays[0];
    if (!todaysDay) return null;
    if (todaysDay.is_rest_day || !todaysDay.workout) {
      return { isRestDay: true as const };
    }
    return {
      isRestDay: false as const,
      workoutId: todaysDay.workout.id,
      title: todaysDay.workout.name,
      duration: todaysDay.workout.estimated_duration_minutes,
      exerciseCount: todaysDay.workout.workout_exercises?.length || 0,
    };
  }, [weeklyPlan, weeklyPlans]);

  const hasWorkout = !!todaysWorkout && !todaysWorkout.isRestDay;

  const handleStart = () => {
    if (todaysWorkout && !todaysWorkout.isRestDay) {
      navigation.navigate('WorkoutExecution', { workoutId: todaysWorkout.workoutId });
    }
  };

  const handleStartFree = () => {
    navigation.navigate('WorkoutExecution', { adhoc: true, workoutName: 'Слободен тренинг' });
  };

  // Same params the session was started with · WorkoutExecution matches them
  // against the saved session on mount and restores it silently.
  const handleContinue = () => {
    if (!savedSession) return;
    if (savedSession.adhoc) {
      navigation.navigate('WorkoutExecution', {
        adhoc: true,
        workoutName: savedSession.workoutName,
      });
    } else {
      navigation.navigate('WorkoutExecution', {
        workoutId: savedSession.workoutId,
        workoutName: savedSession.workoutName,
      });
    }
  };

  return (
    <View>
      <TouchableOpacity
        style={styles.heroCard}
        activeOpacity={0.9}
        onPress={hasWorkout ? handleStart : handleStartFree}
      >
        <ImageBackground
          source={HERO_IMAGES[new Date().getDay()]}
          style={styles.heroImage}
          imageStyle={styles.heroImageRadius}
        >
          <LinearGradient
            colors={['rgba(12,14,8,0.05)', 'rgba(12,14,8,0.50)', 'rgba(12,14,8,0.94)']}
            locations={[0, 0.55, 1]}
            style={StyleSheet.absoluteFill}
          />
          <View style={styles.heroContent}>
            <View style={styles.heroTextBlock}>
              <Text style={styles.heroLabel}>ДЕНЕШЕН ТРЕНИНГ</Text>
              {hasWorkout && todaysWorkout && !todaysWorkout.isRestDay ? (
                <>
                  <Text style={styles.heroTitle} numberOfLines={2}>
                    {todaysWorkout.title}
                  </Text>
                  <View style={styles.heroMetaRow}>
                    <View style={styles.heroMetaItem}>
                      <Clock size={16} color={ON_SCRIM} />
                      <Text style={styles.heroMetaText}>
                        {todaysWorkout.duration ? `${todaysWorkout.duration} мин` : '--'}
                      </Text>
                    </View>
                    <View style={styles.heroMetaItem}>
                      <Dumbbell size={16} color={ON_SCRIM} />
                      <Text style={styles.heroMetaText}>{todaysWorkout.exerciseCount} вежби</Text>
                    </View>
                  </View>
                </>
              ) : (
                <Text style={styles.heroTitle}>
                  {loading ? 'Се вчитува...' : weeklyPlan ? 'Ден за одмор' : 'Слободен тренинг'}
                </Text>
              )}
            </View>
            {hasWorkout && (
              <View style={styles.playButton}>
                <Play size={22} color={colors.onPrimary} fill={colors.onPrimary} />
              </View>
            )}
          </View>
        </ImageBackground>
      </TouchableOpacity>

      {savedSession ? (
        <>
          <Button
            title="Продолжи тренинг"
            onPress={handleContinue}
            fullWidth
            style={styles.primaryButton}
          />
          <Button
            title="Започни тренинг"
            onPress={hasWorkout ? handleStart : handleStartFree}
            variant="outline"
            fullWidth
            style={styles.secondaryButton}
          />
        </>
      ) : (
        <Button
          title="Започни тренинг"
          onPress={hasWorkout ? handleStart : handleStartFree}
          fullWidth
          style={styles.primaryButton}
        />
      )}
      <Button
        title="Мои планови"
        onPress={() => navigation.navigate('MyPrograms')}
        variant="outline"
        fullWidth
        style={styles.secondaryButton}
      />
    </View>
  );
};

const makeStyles = (c: AppColors) => StyleSheet.create({
  heroCard: {
    width: '100%',
    aspectRatio: 16 / 10,
    borderRadius: 24,
    overflow: 'hidden',
    marginBottom: SPACING.sm,
  },
  heroImage: {
    width: '100%',
    height: '100%',
    justifyContent: 'flex-end',
  },
  heroImageRadius: {
    borderRadius: 24,
  },
  heroContent: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'flex-end',
    padding: 20,
  },
  heroTextBlock: {
    flexShrink: 1,
  },
  heroLabel: {
    fontSize: FONTS.sizes.sm,
    fontFamily: FONTS.bodyBold,
    color: '#8CCB75',
    letterSpacing: 1,
    textTransform: 'uppercase',
    marginBottom: SPACING.xs,
  },
  heroTitle: {
    fontSize: 28,
    fontFamily: FONTS.heading,
    color: c.white,
  },
  heroMetaRow: {
    flexDirection: 'row',
    marginTop: SPACING.sm,
  },
  heroMetaItem: {
    flexDirection: 'row',
    alignItems: 'center',
    marginRight: SPACING.md,
  },
  heroMetaText: {
    marginLeft: 6,
    fontFamily: FONTS.body,
    color: ON_SCRIM,
    fontSize: FONTS.sizes.sm,
  },
  playButton: {
    width: 48,
    height: 48,
    borderRadius: 24,
    backgroundColor: c.primary,
    alignItems: 'center',
    justifyContent: 'center',
  },
  secondaryButton: {
    marginTop: SPACING.sm,
  },
  primaryButton: {
    height: 56,
    borderRadius: 28,
    alignItems: 'center',
    justifyContent: 'center',
  },
});
