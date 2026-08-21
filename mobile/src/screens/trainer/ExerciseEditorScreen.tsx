/**
 * ExerciseEditorScreen
 *
 * Trainer-only exercise library manager, presented as the same 2-column
 * image grid clients see in ExercisesScreen (recycled FlashList, search,
 * filter sheet). Tapping a card opens the client-facing ExerciseDetail
 * screen so trainers see exactly what clients see; the pencil overlaid on
 * each card opens ExerciseFormScreen pre-filled for editing, and "Нова
 * вежба" creates. Uses useExercises with { includeAll: true } · trainers
 * read the full catalog via RLS regardless of subscription tier.
 * Designed as embeddable content · rendered inside the trainer Library
 * tab's controller, not as its own navigator screen.
 */

import React, { useCallback, useState } from 'react';
import { View, Text, StyleSheet, TouchableOpacity, RefreshControl } from 'react-native';
import { FlashList, ListRenderItem } from '@shopify/flash-list';
import { useNavigation, useFocusEffect } from '@react-navigation/native';
import { StackNavigationProp } from '@react-navigation/stack';
import { Pencil, Plus, Search, SlidersHorizontal } from 'lucide-react-native';
import { EmptyState, ErrorMessage, IconButton, LoadingSpinner } from '../../components/common';
import { SearchBar, ExerciseCard } from '../../components/ui';
import {
  ExerciseFilterSheet,
  activeFilterCount,
} from '../../components/exercises/ExerciseFilterSheet';
import { useExercises } from '../../hooks/useExercises';
import { FONTS, SPACING, MUSCLE_GROUPS_MK } from '../../utils/constants';
import { useTheme } from '../../theme/ThemeContext';
import type { AppColors } from '../../theme/palettes';
import type { Exercise } from '../../types/database';
import type { RootStackParamList } from '../../navigation/types';

type NavigationProp = StackNavigationProp<RootStackParamList>;

const ALL_GROUP = MUSCLE_GROUPS_MK[0];
const GRID_GUTTER = 12;
const SCREEN_GUTTER = 20;

/** "1 вежба", "128 вежби", "241 вежба" (numbers ending in 1, except 11). */
const countLabel = (count: number) => {
  const singular = count % 10 === 1 && count % 100 !== 11;
  return `${count} ${singular ? 'вежба' : 'вежби'}`;
};

/**
 * Memoized grid cell · the client card plus a pencil overlay (dark scrim
 * circle, top-right) that opens the edit modal instead of the detail screen.
 */
const TrainerExerciseGridItem = React.memo<{
  exercise: Exercise;
  onPress: (exercise: Exercise) => void;
  onEdit: (exercise: Exercise) => void;
}>(({ exercise, onPress, onEdit }) => (
  <View style={gridStyles.cell}>
    <ExerciseCard exercise={exercise} onPress={() => onPress(exercise)} />
    <IconButton
      label={`Уреди ${exercise.name_mk}`}
      onPress={() => onEdit(exercise)}
      size={32}
      style={gridStyles.editBtn}
    >
      <Pencil size={15} color="#FFFFFF" />
    </IconButton>
  </View>
));
TrainerExerciseGridItem.displayName = 'TrainerExerciseGridItem';

// FlashList grids have no columnWrapperStyle · the gutter is half-padding on
// every cell, compensated in the list's horizontal padding.
const gridStyles = StyleSheet.create({
  cell: {
    flex: 1,
    paddingHorizontal: GRID_GUTTER / 2,
    marginBottom: GRID_GUTTER,
  },
  editBtn: {
    position: 'absolute',
    top: 8,
    right: 8 + GRID_GUTTER / 2,
    borderRadius: 9999,
    backgroundColor: 'rgba(0,0,0,0.45)',
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.25)',
  },
});

const ExerciseEditorScreen: React.FC = () => {
  const navigation = useNavigation<NavigationProp>();
  const { colors } = useTheme();
  const styles = React.useMemo(() => makeStyles(colors), [colors]);

  const [selectedMuscleGroup, setSelectedMuscleGroup] = useState<string>(ALL_GROUP);
  const [selectedTarget, setSelectedTarget] = useState<string | null>(null);
  const [filterVisible, setFilterVisible] = useState(false);
  const [refreshing, setRefreshing] = useState(false);

  const { exercises, targets, totalCount, loading, error, refetch, search, setSearch } =
    useExercises(
      selectedMuscleGroup === ALL_GROUP ? undefined : selectedMuscleGroup,
      selectedTarget ?? undefined,
      { includeAll: true }
    );

  const handleSelectMuscleGroup = useCallback((group: string) => {
    setSelectedMuscleGroup(group);
    setSelectedTarget(null); // sub-filter belongs to one group
  }, []);

  const clearSheetFilters = useCallback(() => {
    setSelectedMuscleGroup(ALL_GROUP);
    setSelectedTarget(null);
  }, []);

  const handleRefresh = useCallback(async () => {
    setRefreshing(true);
    try {
      await refetch(); // never rejects · errors land in the hook's error state
    } finally {
      setRefreshing(false);
    }
  }, [refetch]);

  const handleOpenCreate = useCallback(() => {
    navigation.navigate('ExerciseForm', {});
  }, [navigation]);

  const handleOpenEdit = useCallback(
    (exercise: Exercise) => {
      navigation.navigate('ExerciseForm', { exercise });
    },
    [navigation]
  );

  // ExerciseFormScreen mutates the exercises table directly · refetch
  // whenever this screen regains focus so create/edit/delete show up.
  useFocusEffect(
    useCallback(() => {
      refetch();
    }, [refetch])
  );

  const handleCardPress = useCallback(
    (exercise: Exercise) => {
      navigation.navigate('ExerciseDetail', { exerciseId: exercise.id });
    },
    [navigation]
  );

  const renderItem: ListRenderItem<Exercise> = useCallback(
    ({ item }) => (
      <TrainerExerciseGridItem exercise={item} onPress={handleCardPress} onEdit={handleOpenEdit} />
    ),
    [handleCardPress, handleOpenEdit]
  );

  const keyExtractor = useCallback((item: Exercise) => item.id, []);

  const hasActiveFilter =
    search.trim().length > 0 || selectedMuscleGroup !== ALL_GROUP || selectedTarget !== null;
  const clearFilters = useCallback(() => {
    setSearch('');
    setSelectedMuscleGroup(ALL_GROUP);
    setSelectedTarget(null);
  }, [setSearch]);

  const filterCount = activeFilterCount(selectedMuscleGroup, selectedTarget);

  const listHeader = (
    <View style={styles.headerBlock}>
      <View style={styles.headerRow}>
        <Text style={styles.header}>Вежби</Text>
        <TouchableOpacity style={styles.addButton} onPress={handleOpenCreate} activeOpacity={0.8}>
          <Plus size={16} color={colors.onPrimary} />
          <Text style={styles.addButtonText}>Нова вежба</Text>
        </TouchableOpacity>
      </View>

      <View style={styles.searchRow}>
        <View style={styles.searchWrap}>
          <SearchBar
            value={search}
            onChangeText={setSearch}
            placeholder="Пребарај по име, македонски или англиски..."
            autoCorrect={false}
            returnKeyType="search"
          />
        </View>
        <View>
          <IconButton
            label={filterCount > 0 ? `Филтри · ${filterCount} активни` : 'Филтри'}
            onPress={() => setFilterVisible(true)}
            size={46}
            style={styles.filterBtn}
          >
            <SlidersHorizontal size={19} color={colors.text} />
          </IconButton>
          {filterCount > 0 && (
            <View style={styles.filterBadge} pointerEvents="none">
              <Text style={styles.filterBadgeText}>{filterCount}</Text>
            </View>
          )}
        </View>
      </View>

      {!loading && <Text style={styles.resultCount}>{countLabel(exercises.length)}</Text>}
    </View>
  );

  // Keeping the empty state inside ListEmptyComponent means the search input
  // never unmounts, so focus and keyboard survive an empty result.
  const listEmpty = loading ? (
    <LoadingSpinner text="Вчитување..." />
  ) : (
    <EmptyState
      iconElement={<Search size={32} color={colors.textMuted} />}
      title="Нема пронајдени вежби"
      description={
        hasActiveFilter
          ? 'Пробајте со друго име, на македонски или англиски, или изберете друга мускулна група.'
          : 'Додадете ја првата вежба во библиотеката.'
      }
      actionLabel={hasActiveFilter ? 'Исчисти ги филтрите' : undefined}
      onAction={hasActiveFilter ? clearFilters : undefined}
      style={styles.emptyState}
    />
  );

  return (
    <View style={styles.container}>
      {error && totalCount === 0 ? (
        <ErrorMessage message={error} onRetry={refetch} />
      ) : (
        <FlashList
          data={exercises}
          renderItem={renderItem}
          keyExtractor={keyExtractor}
          numColumns={2}
          ListHeaderComponent={listHeader}
          ListEmptyComponent={listEmpty}
          contentContainerStyle={styles.listContent}
          showsVerticalScrollIndicator={false}
          keyboardShouldPersistTaps="handled"
          keyboardDismissMode="on-drag"
          refreshControl={
            <RefreshControl
              refreshing={refreshing}
              onRefresh={handleRefresh}
              tintColor={colors.primary}
            />
          }
        />
      )}

      <ExerciseFilterSheet
        visible={filterVisible}
        onClose={() => setFilterVisible(false)}
        selectedMuscleGroup={selectedMuscleGroup}
        onSelectMuscleGroup={handleSelectMuscleGroup}
        targets={targets}
        selectedTarget={selectedTarget}
        onSelectTarget={setSelectedTarget}
        resultCount={exercises.length}
        onClear={clearSheetFilters}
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
  listContent: {
    paddingHorizontal: SCREEN_GUTTER - GRID_GUTTER / 2,
    paddingTop: SPACING.md,
    paddingBottom: 120,
  },
  // Header content re-aligns to the full screen gutter (cells carry half).
  headerBlock: {
    paddingHorizontal: GRID_GUTTER / 2,
  },
  headerRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: SPACING.md,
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
  searchRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    marginBottom: 20,
  },
  searchWrap: {
    flex: 1,
  },
  // Matches the SearchBar surface treatment at the input's height.
  filterBtn: {
    borderRadius: 16,
    backgroundColor: c.surface,
    borderWidth: 1,
    borderColor: c.border,
    borderTopColor: c.surfaceHighest,
  },
  filterBadge: {
    position: 'absolute',
    top: -4,
    right: -4,
    minWidth: 18,
    height: 18,
    borderRadius: 9,
    paddingHorizontal: 4,
    backgroundColor: c.primary,
    alignItems: 'center',
    justifyContent: 'center',
  },
  filterBadgeText: {
    color: c.onPrimary,
    fontFamily: FONTS.bodyBold,
    fontSize: 11,
    lineHeight: 13,
  },
  resultCount: {
    fontFamily: FONTS.bodyMedium,
    fontSize: FONTS.sizes.sm,
    color: c.textMuted,
    marginBottom: 12,
  },
  emptyState: {
    paddingVertical: 40,
  },
});
