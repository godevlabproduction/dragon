/**
 * WorkoutExerciseFormScreen · full-screen sets/reps/rest editor for one
 * workout_exercises row, including the optional per-set breakdown table.
 */

import React, { useState } from 'react';
import { View, Text, StyleSheet, TouchableOpacity, ScrollView, Platform } from 'react-native';
import { KeyboardAvoidingView } from '../../components/ui/KeyboardAvoidingView';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useNavigation, useRoute, RouteProp } from '@react-navigation/native';
import { ChevronLeft } from 'lucide-react-native';
import { Button, Input, ErrorMessage } from '../../components/common';
import { supabase } from '../../services/supabase';
import { RootStackParamList } from '../../navigation/types';
import { FONTS, SPACING } from '../../utils/constants';
import { useTheme } from '../../theme/ThemeContext';
import { AmbientBackground } from '../../components/ui/Glass';
import type { AppColors } from '../../theme/palettes';
import type { SetDetail } from '../../types/database';
import { toUserMessage } from '../../utils/errors';

interface SetRowInput {
  weightKg: string;
  reps: string;
  restSeconds: string;
}

/** Resize the per-set rows to match the current "Серии" count, keeping
 * whatever the trainer already typed and defaulting new rows' reps/rest to
 * the exercise's flat reps/rest_seconds. */
const resizeSetRows = (
  count: number,
  existing: SetRowInput[],
  fallbackReps: string,
  fallbackRest: string
): SetRowInput[] =>
  Array.from(
    { length: Math.max(0, count) },
    (_, i) => existing[i] ?? { weightKg: '', reps: fallbackReps, restSeconds: fallbackRest }
  );

/** '62,5' → 62.5 · empty → null · anything else → undefined. */
const parseOptionalNumber = (text: string): number | null | undefined => {
  const trimmed = text.trim().replace(',', '.');
  if (!trimmed) return null;
  const value = Number(trimmed);
  return Number.isFinite(value) && value >= 0 ? value : undefined;
};

const setDetailsFromRows = (rows: SetRowInput[]): SetDetail[] | null => {
  const details = rows.map((row, i) => ({
    set: i + 1,
    weight_kg: parseOptionalNumber(row.weightKg) ?? null,
    reps: row.reps.trim() || null,
    rest_seconds: parseOptionalNumber(row.restSeconds) ?? null,
  }));
  const hasAnyValue = details.some(d => d.weight_kg !== null || d.reps !== null || d.rest_seconds !== null);
  return hasAnyValue ? details : null;
};

const WorkoutExerciseFormScreen: React.FC = () => {
  const navigation = useNavigation<any>();
  const route = useRoute<RouteProp<RootStackParamList, 'WorkoutExerciseForm'>>();
  const { workoutExercise } = route.params;
  const { colors } = useTheme();
  const styles = React.useMemo(() => makeStyles(colors), [colors]);

  const [sets, setSets] = useState(String(workoutExercise.sets));
  const [reps, setReps] = useState(workoutExercise.reps);
  const [restSeconds, setRestSeconds] = useState(String(workoutExercise.rest_seconds));
  const [setRows, setSetRows] = useState<SetRowInput[]>(() => {
    const existingRows: SetRowInput[] = (workoutExercise.set_details || []).map(d => ({
      weightKg: d.weight_kg != null ? String(d.weight_kg) : '',
      reps: d.reps ?? '',
      restSeconds: d.rest_seconds != null ? String(d.rest_seconds) : '',
    }));
    return resizeSetRows(workoutExercise.sets, existingRows, workoutExercise.reps, String(workoutExercise.rest_seconds));
  });
  const [formError, setFormError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  const handleSetsCountChange = (value: string) => {
    setSets(value);
    const count = Number(value);
    if (Number.isInteger(count) && count >= 0 && count <= 30) {
      setSetRows(prev => resizeSetRows(count, prev, reps, restSeconds));
    }
  };

  // The client sees the per-set values, so sets that still carry the general
  // value follow it; only sets the trainer set apart keep their own.
  const handleRepsChange = (value: string) => {
    setSetRows(prev => prev.map(row => (row.reps === reps ? { ...row, reps: value } : row)));
    setReps(value);
  };

  const handleRestChange = (value: string) => {
    setSetRows(prev =>
      prev.map(row => (row.restSeconds === restSeconds ? { ...row, restSeconds: value } : row))
    );
    setRestSeconds(value);
  };

  const updateSetRow = (index: number, field: keyof SetRowInput, value: string) => {
    setSetRows(prev => prev.map((row, i) => (i === index ? { ...row, [field]: value } : row)));
  };

  const handleSave = async () => {
    const setsNumber = Number(sets);
    if (!sets.trim() || !Number.isInteger(setsNumber) || setsNumber < 1) {
      setFormError('Внесете важечки број на серии.');
      return;
    }

    const trimmedReps = reps.trim();
    if (!trimmedReps) {
      setFormError('Внесете повторувања (пр. 8-10 или AMRAP).');
      return;
    }

    const restNumber = Number(restSeconds);
    if (!restSeconds.trim() || !Number.isInteger(restNumber) || restNumber < 0) {
      setFormError('Внесете важечки одмор во секунди.');
      return;
    }

    const rows = resizeSetRows(setsNumber, setRows, trimmedReps, restSeconds);
    const invalidRow = rows.findIndex(row => {
      const rest = parseOptionalNumber(row.restSeconds);
      return (
        parseOptionalNumber(row.weightKg) === undefined ||
        rest === undefined ||
        (rest !== null && !Number.isInteger(rest))
      );
    });
    if (invalidRow !== -1) {
      setFormError(`Проверете ги тежината и одморот за серија ${invalidRow + 1}.`);
      return;
    }

    setFormError(null);
    setSaving(true);

    try {
      const { error: updateError } = await supabase
        .from('workout_exercises')
        .update({
          sets: setsNumber,
          reps: trimmedReps,
          rest_seconds: restNumber,
          set_details: setDetailsFromRows(rows),
        })
        .eq('id', workoutExercise.id);

      if (updateError) throw updateError;

      navigation.goBack();
    } catch (err: any) {
      console.error('❌ Error saving workout exercise:', err);
      setFormError(toUserMessage(err, 'Не успеа зачувувањето на вежбата.'));
    } finally {
      setSaving(false);
    }
  };

  return (
    <View style={styles.root}>
      <AmbientBackground />
      <SafeAreaView style={styles.safe}>
      <KeyboardAvoidingView style={styles.flex} behavior={Platform.OS === 'ios' ? 'padding' : 'height'}>
      <View style={styles.headerRow}>
        <TouchableOpacity onPress={() => navigation.goBack()} hitSlop={8} style={styles.backButton}>
          <ChevronLeft size={26} color={colors.text} />
        </TouchableOpacity>
        <Text style={styles.heading}>Измени вежба</Text>
        <View style={styles.spacer} />
      </View>

      <ScrollView style={styles.scroll} contentContainerStyle={styles.scrollContent} keyboardShouldPersistTaps="handled">
        <Text style={styles.selectedExerciseName}>{workoutExercise.exercise?.name_mk || 'Вежба'}</Text>

        <View style={styles.numberRow}>
          <Input label="Серии" value={sets} onChangeText={handleSetsCountChange} keyboardType="numeric" containerStyle={styles.numberInput} />
          <Input label="Повторувања" value={reps} onChangeText={handleRepsChange} placeholder="пр. 8-10" containerStyle={styles.numberInput} />
          <Input label="Одмор (сек.)" value={restSeconds} onChangeText={handleRestChange} keyboardType="numeric" containerStyle={styles.numberInput} />
        </View>
        <Text style={styles.repsHint}>Повторувања: пр. 8-10 или AMRAP</Text>

        {setRows.length > 0 && (
          <View style={styles.setDetailsSection}>
            <Text style={styles.setDetailsTitle}>По серии (опционално)</Text>
            <Text style={styles.repsHint}>
              Различна тежина, повторувања и одмор за секоја серија, пр. С1 - 50кг × 10 / 30сек.
            </Text>
            <View style={styles.setDetailHeaderRow}>
              <Text style={[styles.setDetailColLabel, styles.setDetailLabelSpacer]}>Серија</Text>
              <Text style={styles.setDetailColLabel}>Кг</Text>
              <Text style={styles.setDetailColLabel}>Повторувања</Text>
              <Text style={styles.setDetailColLabel}>Одмор (сек)</Text>
            </View>
            {setRows.map((row, i) => (
              <View key={i} style={styles.setDetailRow}>
                <Text style={styles.setDetailLabel}>С{i + 1}</Text>
                <Input
                  placeholder="кг"
                  value={row.weightKg}
                  onChangeText={v => updateSetRow(i, 'weightKg', v)}
                  keyboardType="decimal-pad"
                  containerStyle={styles.setDetailInput}
                />
                <Input
                  placeholder="пр. 10"
                  value={row.reps}
                  onChangeText={v => updateSetRow(i, 'reps', v)}
                  containerStyle={styles.setDetailInput}
                />
                <Input
                  placeholder="сек."
                  value={row.restSeconds}
                  onChangeText={v => updateSetRow(i, 'restSeconds', v)}
                  keyboardType="numeric"
                  containerStyle={styles.setDetailInput}
                />
              </View>
            ))}
          </View>
        )}

        {formError && <ErrorMessage message={formError} />}
      </ScrollView>

      <View style={styles.footer}>
        <Button title="Зачувај" onPress={handleSave} variant="primary" fullWidth loading={saving} />
      </View>
      </KeyboardAvoidingView>
      </SafeAreaView>
    </View>
  );
};

export default WorkoutExerciseFormScreen;

const makeStyles = (c: AppColors) => StyleSheet.create({
  root: {
    flex: 1,
    backgroundColor: c.background,
  },
  safe: {
    flex: 1,
    backgroundColor: 'transparent',
  },
  flex: {
    flex: 1,
  },
  headerRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 20,
    paddingTop: 16,
    paddingBottom: 12,
  },
  backButton: {
    padding: 2,
  },
  spacer: {
    width: 32,
  },
  heading: {
    fontFamily: FONTS.headingBold,
    fontSize: FONTS.sizes.lg,
    color: c.text,
  },
  scroll: {
    flex: 1,
  },
  scrollContent: {
    paddingHorizontal: 20,
    paddingBottom: 24,
  },
  selectedExerciseName: {
    flex: 1,
    fontFamily: FONTS.bodyBold,
    fontSize: FONTS.sizes.md,
    color: c.primary,
    marginBottom: SPACING.xs,
  },
  numberRow: {
    flexDirection: 'row',
    gap: SPACING.sm,
  },
  numberInput: {
    flex: 1,
  },
  repsHint: {
    fontFamily: FONTS.body,
    fontSize: FONTS.sizes.xs,
    color: c.textMuted,
    marginTop: -SPACING.sm,
    marginBottom: SPACING.md,
  },
  setDetailsSection: {
    marginBottom: SPACING.md,
  },
  setDetailsTitle: {
    fontFamily: FONTS.bodySemiBold,
    fontSize: FONTS.sizes.sm,
    color: c.text,
    marginBottom: 4,
  },
  setDetailHeaderRow: {
    flexDirection: 'row',
    alignItems: 'flex-end',
    gap: SPACING.sm,
    marginTop: SPACING.xs,
  },
  setDetailColLabel: {
    flex: 1,
    fontFamily: FONTS.bodyMedium,
    fontSize: FONTS.sizes.xxs,
    color: c.textMuted,
    textTransform: 'uppercase',
    letterSpacing: 0.3,
  },
  setDetailLabelSpacer: {
    flex: 0,
    width: 28,
  },
  setDetailRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: SPACING.sm,
    marginTop: SPACING.xs,
  },
  setDetailLabel: {
    fontFamily: FONTS.bodySemiBold,
    fontSize: FONTS.sizes.sm,
    color: c.textSecondary,
    width: 28,
  },
  setDetailInput: {
    flex: 1,
    marginBottom: 0,
  },
  footer: {
    paddingHorizontal: 20,
    paddingTop: 10,
    paddingBottom: 30,
    borderTopWidth: 1,
    borderTopColor: c.border,
  },
});
