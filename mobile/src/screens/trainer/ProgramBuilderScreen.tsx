/**
 * ProgramBuilderScreen
 *
 * Trainer-only, embeddable content for the Library tab: lists all programs
 * and creates new ones via the ProgramForm full-screen route. Tapping a
 * program opens ProgramDetail (root-stack screen) where its workouts are
 * managed.
 */

import React, { useCallback, useEffect, useState } from 'react';
import { View, Text, StyleSheet, TouchableOpacity, ScrollView, Alert } from 'react-native';
import { useNavigation, useFocusEffect } from '@react-navigation/native';
import { ClipboardList, Trash2 } from 'lucide-react-native';
import { LoadingSpinner, EmptyState, ErrorMessage, IconButton } from '../../components/common';
import { supabase } from '../../services/supabase';
import { FONTS, SPACING, BORDER_RADIUS } from '../../utils/constants';
import { useTheme } from '../../theme/ThemeContext';
import type { AppColors } from '../../theme/palettes';
import type { Program, DifficultyLevel } from '../../types/database';
import { localDateString } from '../../utils/formatters';
import { toUserMessage } from '../../utils/errors';

const DIFFICULTY_OPTIONS: { value: DifficultyLevel; label: string }[] = [
  { value: 'beginner', label: 'Почетник' },
  { value: 'intermediate', label: 'Средно' },
  { value: 'advanced', label: 'Напредно' },
];

const difficultyLabel = (value: DifficultyLevel): string =>
  DIFFICULTY_OPTIONS.find(option => option.value === value)?.label ?? value;

const ProgramBuilderScreen: React.FC = () => {
  const navigation = useNavigation<any>();
  const { colors } = useTheme();
  const styles = React.useMemo(() => makeStyles(colors), [colors]);

  const [programs, setPrograms] = useState<Program[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [deletingId, setDeletingId] = useState<string | null>(null);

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
      setError(toUserMessage(err, 'Не успеа вчитувањето на програмите.'));
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    fetchPrograms();
  }, [fetchPrograms]);

  // ProgramForm creates programs directly via Supabase · refetch whenever
  // this screen regains focus so a newly created program shows up here.
  useFocusEffect(
    useCallback(() => {
      fetchPrograms();
    }, [fetchPrograms])
  );

  const performDelete = async (program: Program) => {
    setDeletingId(program.id);
    try {
      // Deleting the program only detaches the clients' weeks (program_id →
      // null), so they would keep training it. Remember them first, then clear
      // this week and the ones ahead; past weeks stay as history.
      const { data: openPlans, error: plansError } = await supabase
        .from('weekly_plans')
        .select('id')
        .eq('program_id', program.id)
        .gte('end_date', localDateString());
      if (plansError) throw plansError;

      const { error: deleteError } = await supabase.from('programs').delete().eq('id', program.id);
      if (deleteError) throw deleteError;

      if (openPlans?.length) {
        const { error: clearError } = await supabase
          .from('weekly_plans')
          .delete()
          .in('id', openPlans.map(p => p.id));
        if (clearError) {
          Alert.alert(
            'Програмата е избришана',
            'Кај некои клиенти остана во распоредот. Отстрани ја од нивниот профил.'
          );
        }
      }
      setPrograms(prev => prev.filter(p => p.id !== program.id));
    } catch (err: any) {
      console.error('❌ Error deleting program:', err);
      Alert.alert('Грешка', toUserMessage(err, 'Не успеа бришењето на програмата.'));
    } finally {
      setDeletingId(null);
    }
  };

  const handleDeleteProgram = async (program: Program) => {
    // Warn louder if the program is currently assigned to a client via a
    // weekly plan · deleting it detaches those weeks (weekly_plans.program_id
    // → SET NULL) instead of blocking, so the coach should know first.
    const { count } = await supabase
      .from('weekly_plans')
      .select('id', { count: 'exact', head: true })
      .eq('program_id', program.id);

    const assigned = (count || 0) > 0;
    Alert.alert(
      'Избриши програма?',
      assigned
        ? `„${program.name}" е моментално доделена на клиент(и). Бришењето ќе ја отстрани од нивниот распоред. Оваа акција не може да се врати.`
        : `„${program.name}" трајно ќе се избрише. Оваа акција не може да се врати.`,
      [
        { text: 'Откажи', style: 'cancel' },
        { text: 'Избриши', style: 'destructive', onPress: () => performDelete(program) },
      ]
    );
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
          onPress={() => navigation.navigate('ProgramForm')}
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
        <ScrollView contentContainerStyle={styles.list} showsVerticalScrollIndicator={false}>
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
                <View style={styles.programCardActions}>
                  {program.is_starter && (
                    <View style={styles.starterPill}>
                      <Text style={styles.starterPillText}>Почетна</Text>
                    </View>
                  )}
                  <IconButton
                    label={`Избриши програма ${program.name}`}
                    onPress={() => handleDeleteProgram(program)}
                    disabled={deletingId === program.id}
                    size={32}
                    style={styles.deleteBtn}
                  >
                    <Trash2 size={16} color={colors.error} />
                  </IconButton>
                </View>
              </View>
              <Text style={styles.programMeta}>
                {program.duration_weeks} недели • {program.days_per_week} дена/недела •{' '}
                {difficultyLabel(program.difficulty)}
              </Text>
            </TouchableOpacity>
          ))}
        </ScrollView>
      )}
    </View>
  );
};

const makeStyles = (c: AppColors) => StyleSheet.create({
  container: {
    flex: 1,
    paddingHorizontal: SPACING.md,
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
    paddingBottom: SPACING.xl,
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
  programCardActions: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: SPACING.xs,
    flexShrink: 0,
  },
  deleteBtn: {
    borderRadius: BORDER_RADIUS.full,
  },
  starterPill: {
    paddingHorizontal: SPACING.sm,
    paddingVertical: 2,
    borderRadius: BORDER_RADIUS.full,
    backgroundColor: c.primaryTint,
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
});

export default ProgramBuilderScreen;
