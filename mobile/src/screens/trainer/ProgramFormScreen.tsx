/**
 * ProgramFormScreen · full-screen new-program form (name/description/weeks/
 * days-per-week/difficulty). On success, replaces itself with ProgramDetail
 * for the newly created program.
 */

import React, { useState } from 'react';
import { View, Text, StyleSheet, TouchableOpacity, ScrollView, Switch, Alert, Platform } from 'react-native';
import { KeyboardAvoidingView } from '../../components/ui/KeyboardAvoidingView';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useNavigation } from '@react-navigation/native';
import { ChevronLeft } from 'lucide-react-native';
import { Button, Input, ErrorMessage } from '../../components/common';
import { supabase } from '../../services/supabase';
import { useAuthContext } from '../../contexts/AuthContext';
import { FONTS, SPACING, BORDER_RADIUS } from '../../utils/constants';
import { useTheme } from '../../theme/ThemeContext';
import { AmbientBackground } from '../../components/ui/Glass';
import type { AppColors } from '../../theme/palettes';
import type { DifficultyLevel } from '../../types/database';
import { toUserMessage } from '../../utils/errors';

const DIFFICULTY_OPTIONS: { value: DifficultyLevel; label: string }[] = [
  { value: 'beginner', label: 'Почетник' },
  { value: 'intermediate', label: 'Средно' },
  { value: 'advanced', label: 'Напредно' },
];

const ProgramFormScreen: React.FC = () => {
  const navigation = useNavigation<any>();
  const { user } = useAuthContext();
  const { colors } = useTheme();
  const styles = React.useMemo(() => makeStyles(colors), [colors]);

  const [name, setName] = useState('');
  const [description, setDescription] = useState('');
  const [weeks, setWeeks] = useState('8');
  const [daysPerWeek, setDaysPerWeek] = useState('3');
  const [difficulty, setDifficulty] = useState<DifficultyLevel>('intermediate');
  const [isStarter, setIsStarter] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  const handleCreateProgram = async () => {
    if (!user) return;

    const trimmedName = name.trim();
    const weeksNumber = Number(weeks);
    const daysNumber = Number(daysPerWeek);

    if (!trimmedName) {
      setFormError('Внесете име на програмата.');
      return;
    }
    if (!weeks.trim() || !Number.isInteger(weeksNumber) || weeksNumber < 1) {
      setFormError('Внесете важечки број на недели.');
      return;
    }
    if (!daysPerWeek.trim() || !Number.isInteger(daysNumber) || daysNumber < 1 || daysNumber > 7) {
      setFormError('Дена во недела мора да биде број од 1 до 7.');
      return;
    }

    setFormError(null);
    setSaving(true);

    try {
      const { data: newProgram, error: insertError } = await supabase
        .from('programs')
        .insert({
          name: trimmedName,
          description: description.trim() || null,
          duration_weeks: weeksNumber,
          days_per_week: daysNumber,
          difficulty,
          is_starter: isStarter,
          created_by: user.id,
        })
        .select()
        .single();

      if (insertError) throw insertError;

      navigation.replace('ProgramDetail', { programId: newProgram.id, programName: newProgram.name });
    } catch (err: any) {
      console.error('❌ Error creating program:', err);
      setFormError(toUserMessage(err, 'Не успеа креирањето на програмата.'));
      Alert.alert('Грешка', toUserMessage(err, 'Не успеа креирањето на програмата.'));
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
        <Text style={styles.heading}>Нова програма</Text>
        <View style={styles.spacer} />
      </View>

      <ScrollView style={styles.scroll} contentContainerStyle={styles.scrollContent} keyboardShouldPersistTaps="handled">
        <Input label="Име" required value={name} onChangeText={setName} placeholder="пр. Сила за почетници" />
        <Input
          label="Опис"
          value={description}
          onChangeText={setDescription}
          placeholder="Краток опис на програмата..."
          multiline
          numberOfLines={3}
        />
        <View style={styles.numberRow}>
          <Input label="Недели" value={weeks} onChangeText={setWeeks} keyboardType="numeric" containerStyle={styles.numberInput} />
          <Input
            label="Дена во недела"
            value={daysPerWeek}
            onChangeText={setDaysPerWeek}
            keyboardType="numeric"
            containerStyle={styles.numberInput}
          />
        </View>

        <Text style={styles.fieldLabel}>Тежина</Text>
        <View style={styles.chipRow}>
          {DIFFICULTY_OPTIONS.map(option => {
            const selected = option.value === difficulty;
            return (
              <TouchableOpacity
                key={option.value}
                style={[styles.chip, selected && styles.chipSelected]}
                onPress={() => setDifficulty(option.value)}
                activeOpacity={0.7}
                accessibilityRole="button"
                accessibilityLabel={`Тежина ${option.label}`}
              >
                <Text style={[styles.chipText, selected && styles.chipTextSelected]}>{option.label}</Text>
              </TouchableOpacity>
            );
          })}
        </View>

        <View style={styles.switchRow}>
          <Text style={styles.switchLabel}>Почетна програма (за бесплатни)</Text>
          <Switch
            value={isStarter}
            onValueChange={setIsStarter}
            trackColor={{ false: colors.surfaceHigh, true: colors.primary }}
            thumbColor={colors.text}
          />
        </View>

        {formError && <ErrorMessage message={formError} />}
      </ScrollView>

      <View style={styles.footer}>
        <Button title="Креирај програма" onPress={handleCreateProgram} variant="primary" fullWidth loading={saving} />
      </View>
      </KeyboardAvoidingView>
      </SafeAreaView>
    </View>
  );
};

export default ProgramFormScreen;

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
  numberRow: {
    flexDirection: 'row',
    gap: SPACING.sm,
  },
  numberInput: {
    flex: 1,
  },
  fieldLabel: {
    fontFamily: FONTS.bodyMedium,
    fontSize: FONTS.sizes.sm,
    color: c.textSecondary,
    marginBottom: SPACING.sm,
  },
  chipRow: {
    flexDirection: 'row',
    gap: SPACING.sm,
    marginBottom: SPACING.md,
  },
  chip: {
    paddingHorizontal: SPACING.md,
    paddingVertical: SPACING.sm,
    borderRadius: BORDER_RADIUS.full,
    backgroundColor: c.surfaceHigh,
    borderWidth: 1,
    borderColor: c.border,
  },
  chipSelected: {
    backgroundColor: c.primaryTint,
    borderColor: c.primary,
  },
  chipText: {
    fontFamily: FONTS.bodyMedium,
    fontSize: FONTS.sizes.sm,
    color: c.textSecondary,
  },
  chipTextSelected: {
    color: c.primaryLight,
  },
  switchRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: SPACING.md,
  },
  switchLabel: {
    flex: 1,
    fontFamily: FONTS.bodyMedium,
    fontSize: FONTS.sizes.sm,
    color: c.text,
    marginRight: SPACING.sm,
  },
  footer: {
    paddingHorizontal: 20,
    paddingTop: 10,
    paddingBottom: 30,
    borderTopWidth: 1,
    borderTopColor: c.border,
  },
});
