/**
 * ProgramBuilderScreen
 *
 * Trainer-only, embeddable content for the Library tab: lists all programs
 * and creates new ones via a bottom-sheet modal. Tapping a program opens
 * ProgramDetail (root-stack screen) where its workouts are managed.
 */

import React, { useCallback, useEffect, useState } from 'react';
import {
  View,
  Text,
  StyleSheet,
  TouchableOpacity,
  Modal,
  KeyboardAvoidingView,
  Platform,
  ScrollView,
  Switch,
  Alert,
} from 'react-native';
import { useNavigation } from '@react-navigation/native';
import { ClipboardList } from 'lucide-react-native';
import { Button, Input, LoadingSpinner, EmptyState, ErrorMessage } from '../../components/common';
import { supabase } from '../../services/supabase';
import { useAuthContext } from '../../contexts/AuthContext';
import { FONTS, SPACING, BORDER_RADIUS } from '../../utils/constants';
import { useTheme } from '../../theme/ThemeContext';
import type { AppColors } from '../../theme/palettes';
import type { Program, DifficultyLevel } from '../../types/database';

const DIFFICULTY_OPTIONS: { value: DifficultyLevel; label: string }[] = [
  { value: 'beginner', label: 'Почетник' },
  { value: 'intermediate', label: 'Средно' },
  { value: 'advanced', label: 'Напредно' },
];

const difficultyLabel = (value: DifficultyLevel): string =>
  DIFFICULTY_OPTIONS.find(option => option.value === value)?.label ?? value;

const ProgramBuilderScreen: React.FC = () => {
  const navigation = useNavigation();
  const { user } = useAuthContext();
  const { colors } = useTheme();
  const styles = React.useMemo(() => makeStyles(colors), [colors]);

  const [programs, setPrograms] = useState<Program[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  // Create-program modal state
  const [modalVisible, setModalVisible] = useState(false);
  const [name, setName] = useState('');
  const [description, setDescription] = useState('');
  const [weeks, setWeeks] = useState('8');
  const [daysPerWeek, setDaysPerWeek] = useState('3');
  const [difficulty, setDifficulty] = useState<DifficultyLevel>('intermediate');
  const [isStarter, setIsStarter] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  const fetchPrograms = useCallback(async () => {
    try {
      setLoading(true);
      setError(null);

      const { data, error: fetchError } = await supabase
        .from('programs')
        .select('*')
        .order('created_at', { ascending: false });

      if (fetchError) throw fetchError;
      setPrograms(data || []);
    } catch (err: any) {
      console.error('❌ Error fetching programs:', err);
      setError(err.message || 'Не успеа вчитувањето на програмите.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    fetchPrograms();
  }, [fetchPrograms]);

  const resetForm = () => {
    setName('');
    setDescription('');
    setWeeks('8');
    setDaysPerWeek('3');
    setDifficulty('intermediate');
    setIsStarter(false);
    setFormError(null);
  };

  const handleOpenModal = () => {
    resetForm();
    setModalVisible(true);
  };

  const handleCloseModal = () => {
    setModalVisible(false);
    resetForm();
  };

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

      setModalVisible(false);
      resetForm();
      await fetchPrograms();
      navigateToDetail(newProgram.id, newProgram.name);
    } catch (err: any) {
      console.error('❌ Error creating program:', err);
      setFormError(err.message || 'Не успеа креирањето на програмата.');
      Alert.alert('Грешка', err.message || 'Не успеа креирањето на програмата.');
    } finally {
      setSaving(false);
    }
  };

  const navigateToDetail = (programId: string, programName: string) => {
    const navigate = navigation.navigate as unknown as (routeName: string, params?: object) => void;
    navigate('ProgramDetail', { programId, programName });
  };

  const handleOpenProgram = (program: Program) => {
    navigateToDetail(program.id, program.name);
  };

  return (
    <View style={styles.container}>
      <View style={styles.headerRow}>
        <Text style={styles.headerTitle}>Програми</Text>
        <TouchableOpacity
          style={styles.newButton}
          onPress={handleOpenModal}
          activeOpacity={0.7}
          accessibilityRole="button"
          accessibilityLabel="Нова програма"
        >
          <Text style={styles.newButtonText}>+ Нова</Text>
        </TouchableOpacity>
      </View>

      {loading ? (
        <LoadingSpinner text="Вчитување..." />
      ) : error ? (
        <ErrorMessage message={error} onRetry={fetchPrograms} />
      ) : programs.length === 0 ? (
        <EmptyState
          iconElement={<ClipboardList size={40} color={colors.textMuted} />}
          title="Нема програми"
          description="Креирајте ја првата програма со „+ Нова“."
        />
      ) : (
        <View style={styles.list}>
          {programs.map(program => (
            <TouchableOpacity
              key={program.id}
              style={styles.programCard}
              onPress={() => handleOpenProgram(program)}
              activeOpacity={0.7}
              accessibilityRole="button"
              accessibilityLabel={`Отвори програма ${program.name}`}
            >
              <View style={styles.programCardTop}>
                <Text style={styles.programName} numberOfLines={1}>
                  {program.name}
                </Text>
                {program.is_starter && (
                  <View style={styles.starterPill}>
                    <Text style={styles.starterPillText}>Почетна</Text>
                  </View>
                )}
              </View>
              <Text style={styles.programMeta}>
                {program.duration_weeks} недели • {program.days_per_week} дена/недела •{' '}
                {difficultyLabel(program.difficulty)}
              </Text>
            </TouchableOpacity>
          ))}
        </View>
      )}

      <Modal
        visible={modalVisible}
        animationType="slide"
        transparent
        onRequestClose={handleCloseModal}
      >
        <KeyboardAvoidingView
          style={styles.modalOverlay}
          behavior={Platform.OS === 'ios' ? 'padding' : undefined}
        >
          <View style={styles.modalContent}>
            <Text style={styles.modalTitle}>Нова програма</Text>
            <ScrollView keyboardShouldPersistTaps="handled">
              <Input
                label="Име"
                required
                value={name}
                onChangeText={setName}
                placeholder="пр. Сила за почетници"
              />
              <Input
                label="Опис"
                value={description}
                onChangeText={setDescription}
                placeholder="Краток опис на програмата..."
                multiline
                numberOfLines={3}
              />
              <View style={styles.numberRow}>
                <Input
                  label="Недели"
                  value={weeks}
                  onChangeText={setWeeks}
                  keyboardType="numeric"
                  containerStyle={styles.numberInput}
                />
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
                      <Text style={[styles.chipText, selected && styles.chipTextSelected]}>
                        {option.label}
                      </Text>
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

              <Button
                title="Креирај програма"
                onPress={handleCreateProgram}
                variant="primary"
                fullWidth
                loading={saving}
              />
              <Button
                title="Откажи"
                onPress={handleCloseModal}
                variant="outline"
                fullWidth
                style={styles.cancelButton}
              />
            </ScrollView>
          </View>
        </KeyboardAvoidingView>
      </Modal>
    </View>
  );
};

const makeStyles = (c: AppColors) => StyleSheet.create({
  container: {
    flex: 1,
  },
  headerRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: SPACING.md,
  },
  headerTitle: {
    fontFamily: FONTS.heading,
    fontSize: FONTS.sizes.xl,
    color: c.text,
  },
  newButton: {
    paddingHorizontal: SPACING.md,
    paddingVertical: SPACING.sm,
    borderRadius: BORDER_RADIUS.full,
    backgroundColor: c.primary,
  },
  newButtonText: {
    fontFamily: FONTS.bodyBold,
    fontSize: FONTS.sizes.sm,
    color: c.onPrimary,
  },
  list: {
    gap: SPACING.sm,
  },
  programCard: {
    padding: SPACING.md,
    borderRadius: BORDER_RADIUS.lg,
    backgroundColor: c.surface,
    borderWidth: 1,
    borderColor: c.border,
  },
  programCardTop: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: SPACING.sm,
    marginBottom: SPACING.xs,
  },
  programName: {
    flex: 1,
    fontFamily: FONTS.bodyBold,
    fontSize: FONTS.sizes.md,
    color: c.text,
  },
  starterPill: {
    paddingHorizontal: SPACING.sm,
    paddingVertical: 2,
    borderRadius: BORDER_RADIUS.full,
    backgroundColor: 'rgba(56, 189, 248, 0.12)',
    borderWidth: 1,
    borderColor: c.primary,
  },
  starterPillText: {
    fontFamily: FONTS.bodyMedium,
    fontSize: FONTS.sizes.xs,
    color: c.primaryLight,
  },
  programMeta: {
    fontFamily: FONTS.body,
    fontSize: FONTS.sizes.sm,
    color: c.textMuted,
  },
  modalOverlay: {
    flex: 1,
    justifyContent: 'flex-end',
    backgroundColor: 'rgba(0,0,0,0.6)',
  },
  modalContent: {
    backgroundColor: c.surfaceOpaque,
    borderTopLeftRadius: BORDER_RADIUS.xxl,
    borderTopRightRadius: BORDER_RADIUS.xxl,
    padding: SPACING.lg,
    maxHeight: '85%',
  },
  modalTitle: {
    fontFamily: FONTS.heading,
    fontSize: FONTS.sizes.lg,
    color: c.text,
    marginBottom: SPACING.md,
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
    backgroundColor: 'rgba(56, 189, 248, 0.12)',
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
  cancelButton: {
    marginTop: SPACING.sm,
  },
});

export default ProgramBuilderScreen;
