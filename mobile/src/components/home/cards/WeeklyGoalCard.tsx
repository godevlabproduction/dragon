/**
 * WeeklyGoalCard ('weeklygoal') · the weekly training-goal ring, extracted
 * from WorkoutCard. Counts completed workout_logs since Monday against
 * profiles.weekly_workout_goal, celebrates when the goal is reached, and lets
 * the user edit the goal (1–7) via a bottom sheet.
 *
 * Below the ring: "Мои цели" · custom manual goals (user_goals table).
 * Tap a goal to bump progress +1, long-press to edit or delete it, and
 * "Додади цел" opens the GoalForm screen (наслов, цел, период неделно/месечно).
 */

import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  View,
  Text,
  StyleSheet,
  TouchableOpacity,
  Modal,
  Pressable,
} from 'react-native';
import { useNavigation, useFocusEffect } from '@react-navigation/native';
import { Pencil, Plus, X } from 'lucide-react-native';
import { startOfWeek } from 'date-fns';
import { CircularProgress, SelectChip, useToast } from '../../common';
import { GlassSheet } from '../../ui/Glass';
import { supabase } from '../../../services/supabase';
import { useAuthContext } from '../../../contexts/AuthContext';
import { useFocusRefetch } from '../../../hooks/useFocusRefetch';
import { useUserGoals, UserGoal, UserGoalPeriod } from '../../../hooks/useUserGoals';
import { hapticSuccess } from '../../../utils/haptics';
import { FONTS, SPACING, BORDER_RADIUS } from '../../../utils/constants';
import { formatNumberMK } from '../../../utils/formatters';
import { useTheme } from '../../../theme/ThemeContext';
import type { AppColors } from '../../../theme/palettes';

const GOAL_OPTIONS = [1, 2, 3, 4, 5, 6, 7];

const PERIOD_LABEL: Record<UserGoalPeriod, string> = {
  weekly: 'Неделно',
  monthly: 'Месечно',
};

export const WeeklyGoalCard: React.FC = () => {
  const navigation = useNavigation<any>();
  const { user, profile, refreshProfile } = useAuthContext();
  const { colors } = useTheme();
  const styles = React.useMemo(() => makeStyles(colors), [colors]);
  const toast = useToast();

  // ----- Weekly goal ring (profiles.weekly_workout_goal) -----
  const weeklyGoal = profile?.weekly_workout_goal ?? 3;
  const [weekCount, setWeekCount] = useState<number | null>(null);
  const [goalSheetVisible, setGoalSheetVisible] = useState(false);
  const [savingGoal, setSavingGoal] = useState(false);
  // Fire the success haptic only once per "goal reached" transition.
  const celebratedRef = useRef(false);

  const fetchWeekCount = useCallback(async () => {
    if (!user) return;
    const monday = startOfWeek(new Date(), { weekStartsOn: 1 });
    const { count, error } = await supabase
      .from('workout_logs')
      .select('id', { count: 'exact', head: true })
      .eq('user_id', user.id)
      .not('completed_at', 'is', null)
      .gte('completed_at', monday.toISOString());
    if (!error) setWeekCount(count ?? 0);
  }, [user]);

  useFocusRefetch(fetchWeekCount, 5_000);

  const goalReached = weekCount != null && weeklyGoal > 0 && weekCount >= weeklyGoal;

  useEffect(() => {
    if (goalReached) {
      if (!celebratedRef.current) {
        celebratedRef.current = true;
        hapticSuccess();
      }
    } else {
      celebratedRef.current = false;
    }
  }, [goalReached]);

  const handleSelectGoal = async (goal: number) => {
    if (!user || savingGoal) return;
    setSavingGoal(true);
    const { error } = await supabase
      .from('profiles')
      .update({ weekly_workout_goal: goal })
      .eq('id', user.id);
    if (!error) {
      await refreshProfile();
      setGoalSheetVisible(false);
    }
    setSavingGoal(false);
  };

  // ----- Custom goals (user_goals) -----
  const { goals, refetch: refetchGoals, incrementGoal } = useUserGoals();

  useFocusRefetch(refetchGoals, 30_000);
  useFocusEffect(
    useCallback(() => {
      refetchGoals();
    }, [refetchGoals])
  );

  const openAddGoal = () => {
    navigation.navigate('GoalForm', {});
  };

  const openEditGoal = (goal: UserGoal) => {
    navigation.navigate('GoalForm', { goal });
  };

  const handleIncrement = async (goal: UserGoal) => {
    const result = await incrementGoal(goal);
    if (!result.success) {
      toast.error('Не успеа. Обиди се повторно.');
      return;
    }
    if (goal.progress + 1 === goal.target) hapticSuccess();
  };

  if (!user || weekCount == null) return null;

  return (
    <View>
      <TouchableOpacity
        style={styles.goalCard}
        onPress={() => setGoalSheetVisible(true)}
        activeOpacity={0.8}
        accessibilityRole="button"
        accessibilityLabel={`Неделна цел: ${weekCount} од ${weeklyGoal} тренинзи. Промени цел`}
      >
        <CircularProgress
          value={Math.min(weekCount, weeklyGoal)}
          maxValue={weeklyGoal}
          size={52}
          strokeWidth={6}
          colors={goalReached ? [colors.success] : [colors.primary]}
        >
          <Text style={[styles.goalRingText, goalReached && { color: colors.success }]}>
            {weekCount}/{weeklyGoal}
          </Text>
        </CircularProgress>
        <View style={styles.goalTextBlock}>
          <Text style={styles.goalLabel}>НЕДЕЛНА ЦЕЛ</Text>
          <Text style={[styles.goalTitle, goalReached && { color: colors.success }]}>
            {goalReached
              ? 'Целта е постигната!'
              : `${weekCount}/${weeklyGoal} тренинзи оваа недела`}
          </Text>
        </View>
        <View style={styles.goalEditIcon}>
          <Pencil size={16} color={colors.textMuted} />
        </View>
      </TouchableOpacity>

      {/* ----- Мои цели (user_goals) ----- */}
      <View style={styles.customCard}>
        <View style={styles.customHeader}>
          <Text style={styles.goalLabel}>МОИ ЦЕЛИ</Text>
          <TouchableOpacity
            style={styles.addBtn}
            onPress={openAddGoal}
            activeOpacity={0.7}
            hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}
            accessibilityRole="button"
            accessibilityLabel="Додади цел"
          >
            <Plus size={14} color={colors.primary} />
            <Text style={styles.addBtnText}>Додади цел</Text>
          </TouchableOpacity>
        </View>

        {goals.length === 0 ? (
          <Text style={styles.customEmpty}>
            Постави своја цел, на пр. 3 пливања месечно.
          </Text>
        ) : (
          <View style={styles.customList}>
            {goals.map(goal => {
              const done = goal.progress >= goal.target;
              const pct = Math.min(100, (goal.progress / goal.target) * 100);
              return (
                <TouchableOpacity
                  key={goal.id}
                  style={styles.customRow}
                  activeOpacity={0.7}
                  onPress={() => handleIncrement(goal)}
                  onLongPress={() => openEditGoal(goal)}
                  delayLongPress={350}
                  accessibilityRole="button"
                  accessibilityLabel={`${goal.title}: ${goal.progress} од ${goal.target}. Допри за +1, држи за измена`}
                >
                  <View style={styles.customRowTop}>
                    <Text style={styles.customRowTitle} numberOfLines={1}>
                      {goal.title}
                    </Text>
                    <Text style={styles.customRowPeriod}>{PERIOD_LABEL[goal.period]}</Text>
                    <Text
                      style={[styles.customRowCount, done && { color: colors.success }]}
                    >
                      {formatNumberMK(goal.progress)}/{formatNumberMK(goal.target)}
                    </Text>
                  </View>
                  <View style={styles.customTrack}>
                    <View
                      style={[
                        styles.customFill,
                        {
                          width: `${pct}%`,
                          backgroundColor: done ? colors.success : colors.primary,
                        },
                      ]}
                    />
                  </View>
                </TouchableOpacity>
              );
            })}
            <Text style={styles.customHint}>Допри за +1 · држи за измена</Text>
          </View>
        )}
      </View>

      {/* Weekly workout-goal picker */}
      <Modal
        visible={goalSheetVisible}
        animationType="slide"
        transparent
        onRequestClose={() => setGoalSheetVisible(false)}
      >
        <View style={styles.goalSheetOverlay}>
          <Pressable
            style={StyleSheet.absoluteFill}
            onPress={() => setGoalSheetVisible(false)}
            accessibilityLabel="Затвори"
          />
          <GlassSheet style={styles.goalSheet}>
            <View style={styles.goalSheetHandle} />
            <View style={styles.goalSheetHeader}>
              <Text style={styles.goalSheetTitle}>Неделна цел</Text>
              <TouchableOpacity
                onPress={() => setGoalSheetVisible(false)}
                hitSlop={{ top: 10, bottom: 10, left: 10, right: 10 }}
                accessibilityRole="button"
                accessibilityLabel="Затвори"
              >
                <X size={22} color={colors.textMuted} />
              </TouchableOpacity>
            </View>
            <Text style={styles.goalSheetHint}>Колку тренинзи неделно ти е целта?</Text>
            <View style={styles.goalChipsRow}>
              {GOAL_OPTIONS.map(goal => (
                <SelectChip
                  key={goal}
                  label={String(goal)}
                  selected={goal === weeklyGoal}
                  onPress={() => handleSelectGoal(goal)}
                />
              ))}
            </View>
          </GlassSheet>
        </View>
      </Modal>
    </View>
  );
};

const makeStyles = (c: AppColors) => StyleSheet.create({
  goalCard: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: SPACING.md,
    padding: SPACING.md,
    backgroundColor: c.surface,
    borderWidth: 1,
    borderColor: c.border,
    borderRadius: BORDER_RADIUS.xl,
  },
  goalRingText: {
    fontFamily: FONTS.bodyBold,
    fontSize: FONTS.sizes.xs,
    color: c.primary,
  },
  goalTextBlock: {
    flex: 1,
    minWidth: 0,
  },
  goalLabel: {
    fontFamily: FONTS.bodyBold,
    fontSize: FONTS.sizes.xxs,
    letterSpacing: 0.8,
    color: c.textMuted,
  },
  goalTitle: {
    fontFamily: FONTS.bodySemiBold,
    fontSize: FONTS.sizes.sm,
    color: c.text,
    marginTop: 2,
  },
  goalEditIcon: {
    width: 44,
    height: 44,
    alignItems: 'center',
    justifyContent: 'center',
  },
  // ----- Мои цели -----
  customCard: {
    marginTop: SPACING.sm,
    padding: SPACING.md,
    backgroundColor: c.surface,
    borderWidth: 1,
    borderColor: c.border,
    borderRadius: BORDER_RADIUS.xl,
  },
  customHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  addBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
  },
  addBtnText: {
    fontFamily: FONTS.bodyBold,
    fontSize: FONTS.sizes.sm,
    color: c.primary,
  },
  customEmpty: {
    fontFamily: FONTS.body,
    fontSize: FONTS.sizes.sm,
    color: c.textMuted,
    marginTop: SPACING.sm,
  },
  customList: {
    marginTop: SPACING.sm,
  },
  customRow: {
    paddingVertical: SPACING.sm,
  },
  customRowTop: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: SPACING.sm,
  },
  customRowTitle: {
    flex: 1,
    minWidth: 0,
    fontFamily: FONTS.bodyMedium,
    fontSize: FONTS.sizes.sm,
    color: c.text,
  },
  customRowPeriod: {
    fontFamily: FONTS.body,
    fontSize: FONTS.sizes.xs,
    color: c.textMuted,
  },
  customRowCount: {
    fontFamily: FONTS.bodyBold,
    fontSize: FONTS.sizes.sm,
    color: c.primary,
    minWidth: 40,
    textAlign: 'right',
  },
  customTrack: {
    height: 5,
    borderRadius: BORDER_RADIUS.sm,
    backgroundColor: c.surfaceHigh,
    overflow: 'hidden',
    marginTop: 6,
  },
  customFill: {
    height: '100%',
    borderRadius: BORDER_RADIUS.sm,
  },
  customHint: {
    fontFamily: FONTS.body,
    fontSize: FONTS.sizes.xxs,
    color: c.textMuted,
    marginTop: SPACING.xs,
  },
  // ----- Sheets -----
  goalSheetOverlay: {
    flex: 1,
    justifyContent: 'flex-end',
    backgroundColor: c.scrim,
  },
  goalSheet: {
    paddingHorizontal: SPACING.lg,
    paddingTop: SPACING.sm,
    paddingBottom: SPACING.xl,
  },
  goalSheetHandle: {
    alignSelf: 'center',
    width: 40,
    height: 4,
    borderRadius: 2,
    backgroundColor: c.surfaceHighest,
    marginBottom: SPACING.sm,
  },
  goalSheetHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: SPACING.sm,
  },
  goalSheetTitle: {
    fontFamily: FONTS.heading,
    fontSize: FONTS.sizes.lg,
    color: c.text,
  },
  goalSheetHint: {
    fontFamily: FONTS.body,
    fontSize: FONTS.sizes.sm,
    color: c.textMuted,
    marginBottom: SPACING.md,
  },
  goalChipsRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: SPACING.sm,
  },
});
