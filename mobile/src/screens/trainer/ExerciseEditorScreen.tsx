/**
 * ExerciseEditorScreen
 *
 * Trainer-only exercise library manager: lists all exercises (trainers
 * read-all via RLS) and opens ExerciseFormModal to create or edit one.
 * Designed as embeddable content — rendered inside the trainer Library
 * tab's controller, not as its own navigator screen.
 */

import React, { useCallback, useEffect, useState } from 'react';
import { View, Text, StyleSheet, TouchableOpacity, ScrollView, RefreshControl } from 'react-native';
import { Image } from 'expo-image';
import { ChevronRight, Dumbbell, Plus } from 'lucide-react-native';
import { EmptyState, ErrorMessage, LoadingSpinner } from '../../components/common';
import { ExerciseFormModal } from './ExerciseFormModal';
import { supabase } from '../../services/supabase';
import { FONTS, SPACING } from '../../utils/constants';
import { useTheme } from '../../theme/ThemeContext';
import type { AppColors } from '../../theme/palettes';
import type { Exercise } from '../../types/database';

const ExerciseEditorScreen: React.FC = () => {
  const { colors } = useTheme();
  const styles = React.useMemo(() => makeStyles(colors), [colors]);
  const [exercises, setExercises] = useState<Exercise[]>([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const [modalVisible, setModalVisible] = useState(false);
  const [selectedExercise, setSelectedExercise] = useState<Exercise | null>(null);

  const fetchExercises = useCallback(async () => {
    try {
      setError(null);
      const { data, error: fetchError } = await supabase
        .from('exercises')
        .select('*')
        .order('name_mk', { ascending: true });

      if (fetchError) throw fetchError;
      setExercises(data || []);
    } catch (err: any) {
      console.error('❌ Error fetching exercises:', err);
      setError(err.message || 'Неуспешно вчитување на вежбите.');
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, []);

  useEffect(() => {
    fetchExercises();
  }, [fetchExercises]);

  const handleRefresh = () => {
    setRefreshing(true);
    fetchExercises();
  };

  const handleOpenCreate = () => {
    setSelectedExercise(null);
    setModalVisible(true);
  };

  const handleOpenEdit = (exercise: Exercise) => {
    setSelectedExercise(exercise);
    setModalVisible(true);
  };

  const handleCloseModal = () => {
    setModalVisible(false);
    setSelectedExercise(null);
  };

  const handleSaved = () => {
    fetchExercises();
  };

  return (
    <View style={styles.container}>
      <View style={styles.headerRow}>
        <Text style={styles.header}>Вежби</Text>
        <TouchableOpacity style={styles.addButton} onPress={handleOpenCreate} activeOpacity={0.8}>
          <Plus size={16} color={colors.onPrimary} />
          <Text style={styles.addButtonText}>Нова вежба</Text>
        </TouchableOpacity>
      </View>

      {loading ? (
        <LoadingSpinner text="Вчитување..." />
      ) : error ? (
        <ErrorMessage message={error} onRetry={fetchExercises} />
      ) : exercises.length === 0 ? (
        <EmptyState
          iconElement={<Dumbbell size={48} color={colors.textMuted} />}
          title="Нема вежби"
          description="Додадете ја првата вежба во библиотеката."
        />
      ) : (
        <ScrollView
          contentContainerStyle={styles.listContent}
          refreshControl={<RefreshControl refreshing={refreshing} onRefresh={handleRefresh} tintColor={colors.primary} />}
        >
          <View style={styles.list}>
            {exercises.map((exercise, index) => (
              <View key={exercise.id}>
                <TouchableOpacity
                  style={styles.row}
                  onPress={() => handleOpenEdit(exercise)}
                  activeOpacity={0.7}
                >
                  {exercise.thumbnail_url ? (
                    <Image source={{ uri: exercise.thumbnail_url }} style={styles.thumbnail} />
                  ) : (
                    <View style={[styles.thumbnail, styles.thumbnailPlaceholder]}>
                      <Dumbbell size={20} color={colors.textMuted} />
                    </View>
                  )}

                  <View style={styles.rowInfo}>
                    <View style={styles.nameRow}>
                      <Text style={styles.name} numberOfLines={1}>
                        {exercise.name_mk}
                      </Text>
                      {exercise.is_starter_exercise && (
                        <View style={styles.pill}>
                          <Text style={styles.pillText}>ПОЧЕТНА</Text>
                        </View>
                      )}
                    </View>
                    <Text style={styles.subLine} numberOfLines={1}>
                      {(exercise.muscle_groups || []).join(', ') || 'Без мускулна група'}
                    </Text>
                  </View>

                  <ChevronRight size={20} color={colors.textMuted} />
                </TouchableOpacity>
                {index < exercises.length - 1 && <View style={styles.divider} />}
              </View>
            ))}
          </View>
        </ScrollView>
      )}

      <ExerciseFormModal
        visible={modalVisible}
        exercise={selectedExercise}
        onClose={handleCloseModal}
        onSaved={handleSaved}
      />
    </View>
  );
};

export default ExerciseEditorScreen;

const makeStyles = (c: AppColors) => StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: 'transparent',
  },
  headerRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 20,
    paddingTop: 20,
    paddingBottom: SPACING.md,
  },
  header: {
    fontSize: FONTS.sizes.xxl,
    fontFamily: FONTS.heading,
    color: c.text,
  },
  addButton: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingHorizontal: 14,
    paddingVertical: SPACING.sm,
    borderRadius: 9999,
    backgroundColor: c.primary,
  },
  addButtonText: {
    fontSize: FONTS.sizes.sm,
    fontFamily: FONTS.bodyBold,
    color: c.onPrimary,
  },
  listContent: {
    paddingHorizontal: 20,
    paddingBottom: 120,
  },
  list: {
    borderRadius: 12,
    backgroundColor: c.surface,
    borderWidth: 1,
    borderColor: c.border,
    overflow: 'hidden',
  },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    padding: SPACING.md,
    gap: 12,
  },
  thumbnail: {
    width: 48,
    height: 48,
    borderRadius: 12,
    backgroundColor: c.surfaceHigh,
  },
  thumbnailPlaceholder: {
    alignItems: 'center',
    justifyContent: 'center',
  },
  rowInfo: {
    flex: 1,
  },
  nameRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: SPACING.sm,
    marginBottom: SPACING.xs,
  },
  name: {
    fontSize: FONTS.sizes.md,
    fontFamily: FONTS.heading,
    color: c.text,
    flexShrink: 1,
  },
  pill: {
    paddingHorizontal: SPACING.sm,
    paddingVertical: 3,
    borderRadius: 9999,
    backgroundColor: 'rgba(56, 189, 248, 0.15)',
  },
  pillText: {
    fontSize: 10,
    fontFamily: FONTS.bodyBold,
    letterSpacing: 0.5,
    color: c.primaryLight,
  },
  subLine: {
    fontSize: FONTS.sizes.sm,
    fontFamily: FONTS.body,
    color: c.textMuted,
  },
  divider: {
    height: 1,
    backgroundColor: c.border,
    marginLeft: 76,
  },
});
