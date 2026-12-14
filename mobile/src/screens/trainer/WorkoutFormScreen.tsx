/**
 * WorkoutFormScreen · full-screen create/edit for a program's workout
 * (name, description, estimated duration).
 */

import React, { useEffect, useMemo, useState } from 'react';
import { View, Text, StyleSheet, TouchableOpacity, ScrollView, Alert, Platform } from 'react-native';
import { KeyboardAvoidingView } from '../../components/ui/KeyboardAvoidingView';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useNavigation, useRoute, RouteProp } from '@react-navigation/native';
import { ChevronLeft } from 'lucide-react-native';
import { Button, Input, ErrorMessage } from '../../components/common';
import { supabase } from '../../services/supabase';
import { useAuthContext } from '../../contexts/AuthContext';
import { RootStackParamList } from '../../navigation/types';
import { FONTS, SPACING, DAYS_OF_WEEK_SHORT_MK } from '../../utils/constants';
import { useTheme } from '../../theme/ThemeContext';
import { AmbientBackground } from '../../components/ui/Glass';
import type { AppColors } from '../../theme/palettes';
import { toUserMessage } from '../../utils/errors';

interface SiblingWorkout {
  id: string;
  name: string;
  day_numbers: number[] | null;
}

const WorkoutFormScreen: React.FC = () => {
  const navigation = useNavigation<any>();
  const route = useRoute<RouteProp<RootStackParamList, 'WorkoutForm'>>();
  const { programId, workout } = route.params;
  const { user } = useAuthContext();
  const { colors } = useTheme();
  const styles = React.useMemo(() => makeStyles(colors), [colors]);
  const isEditMode = !!workout;

  const [workoutName, setWorkoutName] = useState(workout?.name ?? '');
  const [workoutDescription, setWorkoutDescription] = useState(workout?.description ?? '');
  const [workoutDuration, setWorkoutDuration] = useState(
    workout?.estimated_duration_minutes != null ? String(workout.estimated_duration_minutes) : ''
  );
  const [formError, setFormError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  const [siblings, setSiblings] = useState<SiblingWorkout[]>([]);
  const [selectedDays, setSelectedDays] = useState<number[]>(workout?.day_numbers ?? []);
  const [dayTouched, setDayTouched] = useState(isEditMode);

  // Load the program's other workouts to warn about day collisions and, for
  // a brand-new workout, auto-suggest the next open day instead of leaving
  // it unset (unset day_numbers is exactly what caused workouts to silently
  // vanish from the weekly grid before). A workout can now be placed on
  // several days (e.g. Грб/Бицепс run twice a week), so this is multi-select.
  useEffect(() => {
    let active = true;
    supabase
      .from('workouts')
      .select('id, name, day_numbers')
      .eq('program_id', programId)
      .then(({ data, error }) => {
        if (!active || error) return;
        const rows = (data || []) as SiblingWorkout[];
        setSiblings(rows.filter(w => w.id !== workout?.id));
        if (!isEditMode && !dayTouched) {
          const used = new Set(rows.flatMap(w => w.day_numbers ?? []));
          const nextOpen = [1, 2, 3, 4, 5, 6, 7].find(d => !used.has(d));
          if (nextOpen != null) setSelectedDays([nextOpen]);
        }
      });
    return () => {
      active = false;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [programId]);

  const dayOwner = useMemo(() => {
    const map = new Map<number, string>();
    for (const s of siblings) {
      for (const d of s.day_numbers ?? []) map.set(d, s.name);
    }
    return map;
  }, [siblings]);

  const handlePickDay = (dayNumber: number) => {
    setDayTouched(true);
    if (selectedDays.includes(dayNumber)) {
      setSelectedDays(prev => prev.filter(d => d !== dayNumber));
      return;
    }
    const ownerName = dayOwner.get(dayNumber);
    if (ownerName) {
      Alert.alert(
        'Денот е зафатен',
        `„${ownerName}“ веќе е закажан за овој ден. Да се пренасочи „${ownerName}“ и да се додаде овој ден на овој тренинг?`,
        [
          { text: 'Откажи', style: 'cancel' },
          { text: 'Замени', onPress: () => setSelectedDays(prev => [...prev, dayNumber]) },
        ]
      );
      return;
    }
    setSelectedDays(prev => [...prev, dayNumber]);
  };

  const handleSave = async () => {
    if (!user) return;

    const trimmedName = workoutName.trim();
    if (!trimmedName) {
      setFormError('Внесете име на тренингот.');
      return;
    }

    let durationValue: number | null = null;
    if (workoutDuration.trim()) {
      const parsed = Number(workoutDuration);
      if (!Number.isInteger(parsed) || parsed < 1) {
        setFormError('Внесете важечко времетраење во минути.');
        return;
      }
      durationValue = parsed;
    }

    setFormError(null);
    setSaving(true);

    try {
      // Bumping other workouts off any day we just claimed: strip only the
      // overlapping day(s) from each affected sibling's own day_numbers, so
      // a sibling that owns [1,3] and loses day 1 here keeps day 3 rather
      // than losing its whole schedule.
      const affectedSiblings = siblings.filter(s =>
        (s.day_numbers ?? []).some(d => selectedDays.includes(d))
      );
      for (const sibling of affectedSiblings) {
        const remaining = (sibling.day_numbers ?? []).filter(d => !selectedDays.includes(d));
        const { error: bumpError } = await supabase
          .from('workouts')
          .update({ day_numbers: remaining.length ? remaining : null })
          .eq('id', sibling.id);
        if (bumpError) throw bumpError;
      }

      const dayNumbersValue = selectedDays.length ? [...selectedDays].sort((a, b) => a - b) : null;

      if (workout) {
        const { error: updateError } = await supabase
          .from('workouts')
          .update({
            name: trimmedName,
            description: workoutDescription.trim() || null,
            estimated_duration_minutes: durationValue,
            day_numbers: dayNumbersValue,
          })
          .eq('id', workout.id);

        if (updateError) throw updateError;
        Alert.alert('Успешно', 'Тренингот е ажуриран.');
      } else {
        const { error: insertError } = await supabase.from('workouts').insert({
          program_id: programId,
          name: trimmedName,
          description: workoutDescription.trim() || null,
          estimated_duration_minutes: durationValue,
          day_numbers: dayNumbersValue,
          created_by: user.id,
        });

        if (insertError) throw insertError;
        Alert.alert('Успешно', 'Тренингот е креиран.');
      }

      navigation.goBack();
    } catch (err: any) {
      console.error('❌ Error saving workout:', err);
      setFormError(toUserMessage(err, 'Не успеа зачувувањето на тренингот.'));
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
        <Text style={styles.heading}>{isEditMode ? 'Измени тренинг' : 'Нов тренинг'}</Text>
        <View style={styles.spacer} />
      </View>

      <ScrollView style={styles.scroll} contentContainerStyle={styles.scrollContent} keyboardShouldPersistTaps="handled">
        <Input label="Име" required value={workoutName} onChangeText={setWorkoutName} placeholder="пр. Туркање (Push)" />
        <Input
          label="Опис"
          value={workoutDescription}
          onChangeText={setWorkoutDescription}
          placeholder="Краток опис на тренингот..."
          multiline
          numberOfLines={3}
        />
        <Input
          label="Времетраење (минути)"
          value={workoutDuration}
          onChangeText={setWorkoutDuration}
          placeholder="пр. 60"
          keyboardType="numeric"
        />

        <Text style={styles.dayLabel}>Денови од неделата</Text>
        <View style={styles.dayRow}>
          {DAYS_OF_WEEK_SHORT_MK.map((label, index) => {
            const dayNumber = index + 1;
            const isSelected = selectedDays.includes(dayNumber);
            const ownerName = dayOwner.get(dayNumber);
            return (
              <TouchableOpacity
                key={dayNumber}
                style={[styles.dayChip, isSelected && styles.dayChipSelected]}
                onPress={() => handlePickDay(dayNumber)}
                activeOpacity={0.7}
              >
                <Text style={[styles.dayChipLabel, isSelected && styles.dayChipLabelSelected]}>
                  {label.toUpperCase()}
                </Text>
                {ownerName && !isSelected ? (
                  <Text style={styles.dayChipOwner} numberOfLines={1}>
                    {ownerName}
                  </Text>
                ) : null}
              </TouchableOpacity>
            );
          })}
        </View>
        <Text style={styles.dayHint}>
          {selectedDays.length === 0
            ? 'Без определен ден · кога ќе го доделиш планот, тренингот оди на првиот слободен ден.'
            : 'Избери повеќе денови ако тренингот се изведува повеќепати неделно · допри повторно за да отстраниш ден.'}
        </Text>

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

export default WorkoutFormScreen;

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
  footer: {
    paddingHorizontal: 20,
    paddingTop: 10,
    paddingBottom: 30,
    borderTopWidth: 1,
    borderTopColor: c.border,
  },
  dayLabel: {
    fontSize: FONTS.sizes.sm,
    fontFamily: FONTS.bodyMedium,
    color: c.text,
    marginBottom: SPACING.xs,
  },
  dayRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 6,
  },
  dayChip: {
    flexBasis: '13%',
    flexGrow: 1,
    alignItems: 'center',
    paddingVertical: 8,
    paddingHorizontal: 4,
    borderRadius: 10,
    backgroundColor: c.surface,
    borderWidth: 1,
    borderColor: c.border,
  },
  dayChipSelected: {
    backgroundColor: c.primaryTint,
    borderColor: c.primaryTintBorder,
  },
  dayChipLabel: {
    fontSize: FONTS.sizes.xs,
    fontFamily: FONTS.bodyBold,
    color: c.textMuted,
  },
  dayChipLabelSelected: {
    color: c.primary,
  },
  dayChipOwner: {
    fontSize: 9,
    fontFamily: FONTS.body,
    color: c.textMuted,
    marginTop: 2,
    textAlign: 'center',
  },
  dayHint: {
    fontSize: FONTS.sizes.xs,
    fontFamily: FONTS.body,
    color: c.textMuted,
    marginTop: SPACING.xs,
    marginBottom: SPACING.md,
  },
});
