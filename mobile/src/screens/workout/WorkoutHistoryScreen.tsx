/**
 * WorkoutHistoryScreen · the client's past completed workouts.
 *
 * FlatList of the signed-in user's last 50 `workout_logs` (newest first).
 * Each row is a card with name / date / duration / exercise & set counts;
 * tapping a row expands it inline to show every logged set per exercise.
 */

import React, { useCallback, useState } from 'react';
import { View, Text, StyleSheet, FlatList, TouchableOpacity } from 'react-native';
import { ChevronDown, ChevronUp, History, Trash2 } from 'lucide-react-native';
import { differenceInMinutes } from 'date-fns';
import { supabase } from '../../services/supabase';
import { useAuthContext } from '../../contexts/AuthContext';
import { EmptyState, ConfirmSheet, IconButton, useToast } from '../../components/common';
import { ScreenContainer, ScreenErrorBoundary, SkeletonCards } from '../../components/ui';
import { FONTS, SPACING, BORDER_RADIUS } from '../../utils/constants';
import { formatDateShortMK, formatKgMK } from '../../utils/formatters';
import { hapticSelect } from '../../utils/haptics';
import { useFocusRefetch } from '../../hooks/useFocusRefetch';
import { useTheme } from '../../theme/ThemeContext';
import type { AppColors } from '../../theme/palettes';
import { GymPhoto, GYM_PHOTOS } from '../../components/ui/GymPhoto';
import { toUserMessage } from '../../utils/errors';

interface HistorySet {
  set: number;
  weight_kg: number;
  reps: number;
}

interface HistoryExercise {
  name: string;
  sets: HistorySet[];
}

interface HistoryLog {
  id: string;
  name: string;
  completedAt: string;
  durationMin: number | null;
  exercises: HistoryExercise[];
  setsCount: number;
}

const WorkoutHistoryContent: React.FC = () => {
  const { user } = useAuthContext();
  const { colors } = useTheme();
  const styles = React.useMemo(() => makeStyles(colors), [colors]);
  const toast = useToast();

  const [logs, setLogs] = useState<HistoryLog[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [expandedId, setExpandedId] = useState<string | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<HistoryLog | null>(null);
  const [deleting, setDeleting] = useState(false);

  const fetchHistory = useCallback(async () => {
    if (!user) return;
    try {
      setError(null);

      const { data: logRows, error: logsError } = await supabase
        .from('workout_logs')
        .select('id, workout_id, started_at, completed_at, workout:workouts(name)')
        .eq('user_id', user.id)
        .not('completed_at', 'is', null)
        .order('completed_at', { ascending: false })
        .limit(50);
      if (logsError) throw logsError;

      const rows = (logRows || []) as unknown as {
        id: string;
        workout_id: string | null;
        started_at: string | null;
        completed_at: string;
        workout: { name: string } | null;
      }[];

      // Per-exercise set logs for every listed workout, grouped by log id.
      const exercisesByLog: Record<string, HistoryExercise[]> = {};
      if (rows.length > 0) {
        const { data: exerciseRows, error: exercisesError } = await supabase
          .from('workout_log_exercises')
          .select('workout_log_id, sets_completed, exercise:exercises(name_mk)')
          .in('workout_log_id', rows.map(row => row.id));
        if (exercisesError) throw exercisesError;

        (exerciseRows || []).forEach((row: any) => {
          const sets: HistorySet[] = Array.isArray(row.sets_completed) ? row.sets_completed : [];
          const entry: HistoryExercise = {
            name: row.exercise?.name_mk || 'Вежба',
            sets,
          };
          (exercisesByLog[row.workout_log_id] ||= []).push(entry);
        });
      }

      setLogs(
        rows.map(row => {
          const exercises = exercisesByLog[row.id] || [];
          return {
            id: row.id,
            name: row.workout_id ? row.workout?.name || 'Тренинг' : 'Слободен тренинг',
            completedAt: row.completed_at,
            durationMin: row.started_at
              ? Math.max(1, differenceInMinutes(new Date(row.completed_at), new Date(row.started_at)))
              : null,
            exercises,
            setsCount: exercises.reduce((sum, ex) => sum + ex.sets.length, 0),
          };
        })
      );
    } catch (err: any) {
      setError(toUserMessage(err, 'Не успеа вчитувањето.'));
    } finally {
      setLoading(false);
    }
  }, [user]);

  useFocusRefetch(fetchHistory, 5_000);

  const toggleExpanded = (id: string) => {
    hapticSelect();
    setExpandedId(prev => (prev === id ? null : id));
  };

  const handleDelete = async () => {
    if (!deleteTarget) return;
    setDeleting(true);
    // workout_log_exercises cascades on delete (FK ON DELETE CASCADE), so
    // deleting the log row alone is enough.
    const { error: deleteError } = await supabase.from('workout_logs').delete().eq('id', deleteTarget.id);
    setDeleting(false);
    setDeleteTarget(null);
    if (deleteError) {
      toast.error(toUserMessage(deleteError, 'Бришењето не успеа. Обиди се повторно.'));
      return;
    }
    setExpandedId(prev => (prev === deleteTarget.id ? null : prev));
    setLogs(prev => prev.filter(log => log.id !== deleteTarget.id));
    toast.success('Тренингот е избришан.');
  };

  const renderLog = useCallback(
    ({ item }: { item: HistoryLog }) => {
      const expanded = expandedId === item.id;
      return (
        <View style={styles.card}>
          <View style={styles.cardHeaderRow}>
            <TouchableOpacity
              style={styles.cardHeader}
              onPress={() => toggleExpanded(item.id)}
              activeOpacity={0.7}
              accessibilityRole="button"
              accessibilityState={{ expanded }}
              accessibilityLabel={`${item.name}, ${formatDateShortMK(item.completedAt)}`}
            >
              <View style={styles.cardInfo}>
                <Text style={styles.cardName} numberOfLines={1}>{item.name}</Text>
                <Text style={styles.cardMeta}>
                  {formatDateShortMK(item.completedAt)}
                  {item.durationMin != null ? ` · ${item.durationMin} мин` : ''}
                  {` · ${item.exercises.length} вежби · ${item.setsCount} сетови`}
                </Text>
              </View>
              {expanded ? (
                <ChevronUp size={18} color={colors.textMuted} />
              ) : (
                <ChevronDown size={18} color={colors.textMuted} />
              )}
            </TouchableOpacity>
            <IconButton
              label={`Избриши ${item.name}`}
              onPress={() => setDeleteTarget(item)}
              size={32}
              style={styles.deleteBtn}
            >
              <Trash2 size={16} color={colors.textMuted} />
            </IconButton>
          </View>

          {expanded && (
            <View style={styles.detail}>
              {item.exercises.length === 0 ? (
                <Text style={styles.detailEmpty}>Нема запишани сетови.</Text>
              ) : (
                item.exercises.map((exercise, index) => (
                  <View key={`${item.id}-${index}`} style={styles.exerciseBlock}>
                    <Text style={styles.exerciseName} numberOfLines={1}>{exercise.name}</Text>
                    {exercise.sets.map((set, setIndex) => (
                      <Text key={setIndex} style={styles.setLine}>
                        {formatKgMK(set.weight_kg || 0)} × {set.reps || 0}
                      </Text>
                    ))}
                  </View>
                ))
              )}
            </View>
          )}
        </View>
      );
    },
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [styles, colors, expandedId]
  );

  return (
    <ScreenContainer
      error={error}
      onRetry={fetchHistory}
      scrollable={false}
      hasDock={false}
      stackTitle="Историја на тренинзи"
    >
      <FlatList
        data={logs}
        keyExtractor={item => item.id}
        renderItem={renderLog}
        contentContainerStyle={styles.listContent}
        extraData={expandedId}
        ListEmptyComponent={
          loading ? (
            <SkeletonCards count={7} height={64} />
          ) : (
            <>
            <GymPhoto source={GYM_PHOTOS.treadmills} height={180} />
            <EmptyState
              iconElement={<History size={30} color={colors.textMuted} />}
              title="Нема завршени тренинзи"
              description="Заврши тренинг и тука ќе се појави целата историја."
            />
            </>
          )
        }
      />

      <ConfirmSheet
        visible={deleteTarget != null}
        title="Избриши тренинг?"
        message={deleteTarget ? `„${deleteTarget.name}“, ${formatDateShortMK(deleteTarget.completedAt)}` : undefined}
        confirmLabel="Избриши"
        cancelLabel="Откажи"
        busy={deleting}
        onCancel={() => setDeleteTarget(null)}
        onConfirm={handleDelete}
      />
    </ScreenContainer>
  );
};

const WorkoutHistoryScreen: React.FC = () => (
  <ScreenErrorBoundary>
    <WorkoutHistoryContent />
  </ScreenErrorBoundary>
);

export default WorkoutHistoryScreen;

const makeStyles = (c: AppColors) =>
  StyleSheet.create({
    listContent: {
      paddingHorizontal: SPACING.lg,
      paddingBottom: SPACING.lg,
      flexGrow: 1,
    },
    card: {
      backgroundColor: c.surface,
      borderWidth: 1,
      borderColor: c.border,
      borderRadius: BORDER_RADIUS.xl,
      marginBottom: SPACING.sm,
      overflow: 'hidden',
    },
    cardHeaderRow: {
      flexDirection: 'row',
      alignItems: 'center',
    },
    cardHeader: {
      flex: 1,
      minWidth: 0,
      flexDirection: 'row',
      alignItems: 'center',
      gap: SPACING.sm,
      minHeight: 44,
      paddingVertical: SPACING.sm + 4,
      paddingHorizontal: SPACING.md,
    },
    deleteBtn: {
      marginRight: SPACING.sm,
    },
    cardInfo: {
      flex: 1,
      minWidth: 0,
    },
    cardName: {
      fontFamily: FONTS.bodySemiBold,
      fontSize: FONTS.sizes.md,
      color: c.text,
    },
    cardMeta: {
      fontFamily: FONTS.body,
      fontSize: FONTS.sizes.xs,
      color: c.textMuted,
      marginTop: 2,
    },
    detail: {
      borderTopWidth: 1,
      borderTopColor: c.border,
      paddingHorizontal: SPACING.md,
      paddingTop: SPACING.sm,
      paddingBottom: SPACING.md,
    },
    detailEmpty: {
      fontFamily: FONTS.body,
      fontSize: FONTS.sizes.sm,
      color: c.textMuted,
      paddingTop: SPACING.xs,
    },
    exerciseBlock: {
      marginTop: SPACING.sm,
    },
    exerciseName: {
      fontFamily: FONTS.bodySemiBold,
      fontSize: FONTS.sizes.sm,
      color: c.text,
      marginBottom: 2,
    },
    setLine: {
      fontFamily: FONTS.body,
      fontSize: FONTS.sizes.sm,
      color: c.textSecondary,
      marginTop: 2,
    },
  });
