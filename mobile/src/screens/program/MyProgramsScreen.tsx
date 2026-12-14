/**
 * MyProgramsScreen · the client's own training plans.
 *
 * A client can now train three ways: a coach-assigned plan, a self-made plan
 * (this screen), or a free workout. Here they create programs they own
 * (RLS: programs.created_by = auth.uid()), build the workouts via the shared
 * ProgramDetail builder, and activate a program for the current week -
 * which creates their own weekly_plan + workout_days (Пон/Сре/Пет pattern),
 * exactly like a coach assignment.
 */

import React, { useCallback, useState } from 'react';
import { View, Text, StyleSheet, FlatList, TouchableOpacity } from 'react-native';
import { useNavigation } from '@react-navigation/native';
import { ClipboardList, Play, Trash2, Dumbbell, Utensils, ChevronRight } from 'lucide-react-native';
import { supabase } from '../../services/supabase';
import { useAuthContext } from '../../contexts/AuthContext';
import {
  Button,
  Input,
  EmptyState,
  ConfirmSheet,
  IconButton,
  useToast,
} from '../../components/common';
import { ScreenContainer, ScreenErrorBoundary, SkeletonRows } from '../../components/ui';
import { FONTS, SPACING, BORDER_RADIUS, DAYS_OF_WEEK_MK } from '../../utils/constants';
import { useFocusRefetch } from '../../hooks/useFocusRefetch';
import { useTheme } from '../../theme/ThemeContext';
import type { AppColors } from '../../theme/palettes';
import { toUserMessage } from '../../utils/errors';

/**
 * Build the week's 7 workout_days rows from a program's workouts, honoring
 * each workout's own day_numbers (set via the weekly grid) instead of
 * forcing a fixed Mon/Wed/Fri template. A workout placed on several days
 * (e.g. Грб/Бицепс run twice a week) claims every one of its open days · the
 * same workout_id ends up on more than one output row, sharing one workout
 * rather than duplicating it. Workouts without any explicit day (or whose
 * requested days all collided) fill whatever days are still open, in order,
 * so nothing gets silently dropped.
 */
const buildWorkoutDayRows = (
  workoutList: { id: string; day_numbers: number[] | null }[],
  weeklyPlanId: string
) => {
  const assigned = new Map<number, { id: string }>();
  const unplaced: { id: string }[] = [];
  for (const w of workoutList) {
    const validDays = [...new Set(w.day_numbers ?? [])].filter(d => d >= 1 && d <= 7);
    if (validDays.length === 0) {
      unplaced.push(w);
      continue;
    }
    let placedAny = false;
    for (const day of validDays) {
      if (!assigned.has(day)) {
        assigned.set(day, w);
        placedAny = true;
      }
    }
    if (!placedAny) unplaced.push(w);
  }
  for (let day = 1; day <= 7 && unplaced.length; day++) {
    if (!assigned.has(day)) assigned.set(day, unplaced.shift()!);
  }

  return Array.from({ length: 7 }, (_, index) => {
    const dayNumber = index + 1;
    const workout = assigned.get(dayNumber);
    return {
      weekly_plan_id: weeklyPlanId,
      day_number: dayNumber,
      day_name: DAYS_OF_WEEK_MK[index],
      workout_id: workout?.id ?? null,
      is_rest_day: !workout,
    };
  });
};

interface ProgramRow {
  id: string;
  name: string;
  description: string | null;
  created_at: string;
}

const startOfWeek = (d: Date): Date => {
  const day = d.getDay(); // 0 = Sunday
  const diff = day === 0 ? -6 : 1 - day;
  const monday = new Date(d);
  monday.setDate(d.getDate() + diff);
  monday.setHours(0, 0, 0, 0);
  return monday;
};

const isoDate = (d: Date) => {
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const dd = String(d.getDate()).padStart(2, '0');
  return `${y}-${m}-${dd}`;
};

const MyProgramsContent: React.FC = () => {
  const navigation = useNavigation<any>();
  const { user } = useAuthContext();
  const { colors } = useTheme();
  const styles = React.useMemo(() => makeStyles(colors), [colors]);
  const toast = useToast();

  const [programs, setPrograms] = useState<ProgramRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [newName, setNewName] = useState('');
  const [creating, setCreating] = useState(false);
  const [activatingId, setActivatingId] = useState<string | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<ProgramRow | null>(null);
  const [deleting, setDeleting] = useState(false);
  /** Every program a coach has assigned for the current week · a client can
   * now have several concurrent plans running at once. */
  const [assignedPrograms, setAssignedPrograms] = useState<{ id: string; name: string }[]>([]);
  const [assignedMealPlan, setAssignedMealPlan] = useState<{ id: string; name: string } | null>(null);

  const fetchPrograms = useCallback(async () => {
    if (!user) return;
    try {
      setError(null);
      const weekStartStr = isoDate(startOfWeek(new Date()));
      const [ownResult, assignedPlanResult, mealAssignmentResult] = await Promise.all([
        supabase
          .from('programs')
          .select('id, name, description, created_at')
          .eq('created_by', user.id)
          .order('created_at', { ascending: false }),
        supabase
          .from('weekly_plans')
          .select('program:programs(id, name)')
          .eq('user_id', user.id)
          // Plans the client activated alone are listed under their own.
          .or(`assigned_by.is.null,assigned_by.neq.${user.id}`)
          .eq('start_date', weekStartStr)
          .not('program_id', 'is', null)
          .order('created_at', { ascending: false }),
        supabase
          .from('meal_plan_assignments')
          .select('meal_plan:meal_plans(id, name)')
          .eq('user_id', user.id)
          .eq('is_active', true)
          .maybeSingle(),
      ]);
      if (ownResult.error) throw ownResult.error;
      if (assignedPlanResult.error) throw assignedPlanResult.error;
      setPrograms((ownResult.data as ProgramRow[]) || []);
      const seen = new Set<string>();
      const programs = ((assignedPlanResult.data as any[]) || [])
        .map(row => row.program as { id: string; name: string } | null)
        .filter((p): p is { id: string; name: string } => {
          if (!p || seen.has(p.id)) return false;
          seen.add(p.id);
          return true;
        });
      setAssignedPrograms(programs);
      setAssignedMealPlan((mealAssignmentResult.data as any)?.meal_plan ?? null);
    } catch (err: any) {
      setError(toUserMessage(err, 'Не успеа вчитувањето.'));
    } finally {
      setLoading(false);
    }
  }, [user]);

  useFocusRefetch(fetchPrograms, 5_000);

  const handleCreate = async () => {
    const name = newName.trim();
    if (!name) {
      toast.error('Внеси име на планот.');
      return;
    }
    if (!user || creating) return;
    setCreating(true);
    // programs has NOT NULL columns without defaults (duration_weeks,
    // days_per_week, difficulty) · omitting them made the insert fail with a
    // null-value violation, so every field gets an explicit safe value.
    const { data, error: insertError } = await supabase
      .from('programs')
      .insert({
        name,
        description: null,
        duration_weeks: 1,
        days_per_week: 3,
        difficulty: 'beginner',
        is_starter: false,
        created_by: user.id,
      })
      .select()
      .single();
    setCreating(false);
    if (insertError || !data?.id) {
      toast.error('Креирањето не успеа. Обиди се повторно.');
      return;
    }
    setNewName('');
    toast.success('Планот е креиран.');
    await fetchPrograms();
    navigation.navigate('ProgramDetail', { programId: data.id, programName: data.name ?? name });
  };

  // Activate = create MY weekly_plan for this week from the program's workouts.
  const handleActivate = async (program: ProgramRow) => {
    if (!user || activatingId) return;
    setActivatingId(program.id);
    try {
      const { data: workouts, error: workoutsError } = await supabase
        .from('workouts')
        .select('id, day_numbers')
        .eq('program_id', program.id)
        .order('created_at', { ascending: true });
      if (workoutsError) throw workoutsError;
      if (!workouts || workouts.length === 0) {
        toast.error('Планот нема тренинзи · прво додади вежби.');
        return;
      }

      const monday = startOfWeek(new Date());
      const sunday = new Date(monday);
      sunday.setDate(monday.getDate() + 6);
      const weekStartStr = isoDate(monday);

      // Only a plan the client activated alone gets replaced · what the coach
      // assigned stays. The old one goes last, so a failed activation leaves
      // the week as it was.
      const { data: previous, error: previousError } = await supabase
        .from('weekly_plans')
        .select('id')
        .eq('user_id', user.id)
        .eq('start_date', weekStartStr)
        .eq('assigned_by', user.id);
      if (previousError) throw previousError;

      const { data: newPlan, error: planError } = await supabase
        .from('weekly_plans')
        .insert({
          user_id: user.id,
          program_id: program.id,
          week_number: 1,
          start_date: weekStartStr,
          end_date: isoDate(sunday),
          assigned_by: user.id,
        })
        .select()
        .single();
      if (planError || !newPlan?.id) throw planError ?? new Error('Планот не се создаде.');

      const dayRows = buildWorkoutDayRows(workouts, newPlan.id);
      const { error: daysError } = await supabase.from('workout_days').insert(dayRows);
      if (daysError) {
        await supabase.from('weekly_plans').delete().eq('id', newPlan.id);
        throw daysError;
      }

      if (previous?.length) {
        const { error: clearError } = await supabase
          .from('weekly_plans')
          .delete()
          .in('id', previous.map(p => p.id));
        if (clearError) throw clearError;
      }

      toast.success(`„${program.name}“ е активен за оваа недела.`);
    } catch (err: any) {
      toast.error(toUserMessage(err, 'Активирањето не успеа.'));
    } finally {
      setActivatingId(null);
    }
  };

  const handleDelete = async () => {
    if (!deleteTarget) return;
    setDeleting(true);
    const { error: deleteError } = await supabase.from('programs').delete().eq('id', deleteTarget.id);
    setDeleting(false);
    setDeleteTarget(null);
    if (deleteError) {
      toast.error(
        deleteError.code === '23503'
          ? 'Планот е во употреба и не може да се избрише.'
          : toUserMessage(deleteError, 'Бришењето не успеа. Обиди се повторно.'),
      );
      return;
    }
    toast.success('Планот е избришан.');
    fetchPrograms();
  };

  const renderProgram = useCallback(
    ({ item }: { item: ProgramRow }) => (
      <TouchableOpacity
        style={styles.row}
        onPress={() => navigation.navigate('ProgramDetail', { programId: item.id, programName: item.name })}
        activeOpacity={0.7}
        accessibilityRole="button"
        accessibilityLabel={`Отвори ${item.name}`}
      >
        <View style={styles.rowInfo}>
          <Text style={styles.rowName} numberOfLines={1}>{item.name}</Text>
          {item.description ? (
            <Text style={styles.rowMeta} numberOfLines={1}>{item.description}</Text>
          ) : null}
        </View>
        <TouchableOpacity
          style={styles.activateBtn}
          onPress={() => handleActivate(item)}
          disabled={activatingId === item.id}
          activeOpacity={0.7}
          accessibilityRole="button"
          accessibilityLabel={`Активирај ${item.name}`}
        >
          <Play size={14} color={colors.onPrimary} fill={colors.onPrimary} />
          <Text style={styles.activateText}>
            {activatingId === item.id ? '…' : 'Активирај'}
          </Text>
        </TouchableOpacity>
        <IconButton label={`Избриши ${item.name}`} onPress={() => setDeleteTarget(item)} size={32}>
          <Trash2 size={17} color={colors.textMuted} />
        </IconButton>
      </TouchableOpacity>
    ),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [styles, colors, activatingId]
  );

  return (
    <ScreenContainer
      error={error}
      onRetry={fetchPrograms}
      scrollable={false}
      hasDock={false}
      stackTitle="Мои планови"
    >
      <FlatList
        data={programs}
        keyExtractor={item => item.id}
        renderItem={renderProgram}
        contentContainerStyle={styles.listContent}
        ListHeaderComponent={
          assignedPrograms.length > 0 || assignedMealPlan ? (
            <View style={styles.assignedSection}>
              <Text style={styles.assignedSectionTitle}>Доделено од тренер</Text>
              {assignedPrograms.map(program => (
                <TouchableOpacity
                  key={program.id}
                  style={styles.assignedRow}
                  onPress={() =>
                    navigation.navigate('AssignedProgramDetail', {
                      programId: program.id,
                      programName: program.name,
                    })
                  }
                  activeOpacity={0.7}
                >
                  <View style={styles.assignedIcon}>
                    <Dumbbell size={18} color={colors.primary} />
                  </View>
                  <View style={styles.rowInfo}>
                    <Text style={styles.rowName} numberOfLines={1}>{program.name}</Text>
                    <Text style={styles.rowMeta}>Програма за тренинг</Text>
                  </View>
                  <ChevronRight size={18} color={colors.textMuted} />
                </TouchableOpacity>
              ))}
              {assignedMealPlan && (
                <TouchableOpacity
                  style={styles.assignedRow}
                  onPress={() => navigation.navigate('WeeklyMealPlan')}
                  activeOpacity={0.7}
                >
                  <View style={styles.assignedIcon}>
                    <Utensils size={18} color={colors.primary} />
                  </View>
                  <View style={styles.rowInfo}>
                    <Text style={styles.rowName} numberOfLines={1}>{assignedMealPlan.name}</Text>
                    <Text style={styles.rowMeta}>План за исхрана</Text>
                  </View>
                  <ChevronRight size={18} color={colors.textMuted} />
                </TouchableOpacity>
              )}
              <Text style={styles.assignedSectionTitle}>Свои планови</Text>
            </View>
          ) : null
        }
        ListEmptyComponent={
          loading ? (
            <SkeletonRows count={5} />
          ) : (
            <EmptyState
              iconElement={<ClipboardList size={30} color={colors.textMuted} />}
              title="Немаш свои планови"
              description="Креирај план подолу, додади тренинзи и активирај го за оваа недела."
            />
          )
        }
      />

      <View style={styles.newRow}>
        <View style={styles.newInput}>
          <Input
            placeholder="Име на нов план…"
            value={newName}
            onChangeText={setNewName}
          />
        </View>
        <Button
          title={creating ? '…' : 'Креирај'}
          onPress={handleCreate}
          disabled={creating || !newName.trim()}
        />
      </View>

      <ConfirmSheet
        visible={deleteTarget != null}
        title={`Избриши „${deleteTarget?.name ?? ''}“?`}
        message="Тренинзите во планот исто така ќе се избришат."
        busy={deleting}
        onCancel={() => setDeleteTarget(null)}
        onConfirm={handleDelete}
      />
    </ScreenContainer>
  );
};

const MyProgramsScreen: React.FC = () => (
  <ScreenErrorBoundary>
    <MyProgramsContent />
  </ScreenErrorBoundary>
);

export default MyProgramsScreen;

const makeStyles = (c: AppColors) =>
  StyleSheet.create({
    listContent: {
      paddingHorizontal: SPACING.lg,
      paddingBottom: SPACING.lg,
      flexGrow: 1,
    },
    row: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: SPACING.sm,
      paddingVertical: SPACING.sm,
      paddingHorizontal: SPACING.md,
      backgroundColor: c.surface,
      borderWidth: 1,
      borderColor: c.border,
      borderRadius: BORDER_RADIUS.lg,
      marginBottom: SPACING.sm,
    },
    assignedSection: {
      marginBottom: SPACING.sm,
    },
    assignedSectionTitle: {
      fontFamily: FONTS.bodyBold,
      fontSize: FONTS.sizes.xxs,
      letterSpacing: 0.6,
      textTransform: 'uppercase',
      color: c.textSecondary,
      marginBottom: SPACING.sm,
      marginTop: SPACING.xs,
    },
    assignedRow: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: SPACING.sm,
      paddingVertical: SPACING.sm,
      paddingHorizontal: SPACING.md,
      backgroundColor: c.primaryTint,
      borderWidth: 1,
      borderColor: c.primaryTintBorder,
      borderRadius: BORDER_RADIUS.lg,
      marginBottom: SPACING.sm,
    },
    assignedIcon: {
      width: 32,
      height: 32,
      borderRadius: 16,
      alignItems: 'center',
      justifyContent: 'center',
      backgroundColor: c.surface,
    },
    rowInfo: {
      flex: 1,
      minWidth: 0,
    },
    rowName: {
      fontFamily: FONTS.bodyMedium,
      fontSize: FONTS.sizes.md,
      color: c.text,
    },
    rowMeta: {
      fontFamily: FONTS.body,
      fontSize: FONTS.sizes.xs,
      color: c.textMuted,
      marginTop: 1,
    },
    activateBtn: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 5,
      minHeight: 36,
      paddingHorizontal: SPACING.md,
      borderRadius: BORDER_RADIUS.full,
      backgroundColor: c.primary,
    },
    activateText: {
      fontFamily: FONTS.bodyMedium,
      fontSize: FONTS.sizes.xs,
      color: c.onPrimary,
    },
    newRow: {
      flexDirection: 'row',
      alignItems: 'flex-start',
      gap: SPACING.sm,
      paddingHorizontal: SPACING.lg,
      paddingBottom: SPACING.lg,
    },
    newInput: {
      flex: 1,
    },
  });
