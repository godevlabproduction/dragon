/**
 * ExercisesScreen
 *
 * Exercise library restyled to the Dragon dark/glass theme.
 * Tuned for the 710-exercise catalog: recycled FlashList grid, debounced
 * client-side search (name_mk OR name_en), a filter sheet (muscle group +
 * sub-target) behind a badge-counted trigger, and a result count so the
 * size of the library stays navigable.
 */

import React from 'react';
import { View, Text, StyleSheet, RefreshControl } from 'react-native';
import { FlashList, ListRenderItem } from '@shopify/flash-list';
import { useNavigation } from '@react-navigation/native';
import { StackNavigationProp } from '@react-navigation/stack';
import { Search, SlidersHorizontal } from 'lucide-react-native';
import { useExercises } from '../../hooks/useExercises';
import {
  ScreenContainer,
  SearchBar,
  ExerciseCard,
  ScreenErrorBoundary,
} from '../../components/ui';
import { Skeleton, EmptyState, IconButton } from '../../components/common';
import {
  ExerciseFilterSheet,
  activeFilterCount,
} from '../../components/exercises/ExerciseFilterSheet';
import { FONTS, MUSCLE_GROUPS_MK } from '../../utils/constants';
import { useTheme } from '../../theme/ThemeContext';
import type { AppColors } from '../../theme/palettes';
import type { RootStackParamList } from '../../navigation/types';
import type { Exercise } from '../../types/database';

const ALL_GROUP = MUSCLE_GROUPS_MK[0];
const GRID_GUTTER = 12;
const SCREEN_GUTTER = 20;
const SKELETON_ROWS = 4;

type NavigationProp = StackNavigationProp<RootStackParamList>;

/** "1 вежба", "128 вежби", "241 вежба" (numbers ending in 1, except 11). */
const countLabel = (count: number) => {
  const singular = count % 10 === 1 && count % 100 !== 11;
  return `${count} ${singular ? 'вежба' : 'вежби'}`;
};

/**
 * Memoized grid cell. FlashList recycles cells, and stable props (exercise
 * ref, stable onPress) keep re-renders out of scroll frames.
 */
const ExerciseGridItem = React.memo<{
  exercise: Exercise;
  onPress: (exercise: Exercise) => void;
}>(({ exercise, onPress }) => (
  <View style={gridStyles.cell}>
    <ExerciseCard exercise={exercise} onPress={() => onPress(exercise)} />
  </View>
));
ExerciseGridItem.displayName = 'ExerciseGridItem';

// FlashList grids have no columnWrapperStyle · the gutter is half-padding on
// every cell, compensated in the list's horizontal padding.
const gridStyles = StyleSheet.create({
  cell: {
    flex: 1,
    paddingHorizontal: GRID_GUTTER / 2,
    marginBottom: GRID_GUTTER,
  },
});

const ExercisesContent: React.FC = () => {
  const navigation = useNavigation<NavigationProp>();
  const { colors } = useTheme();
  const styles = React.useMemo(() => makeStyles(colors), [colors]);
  const [selectedMuscleGroup, setSelectedMuscleGroup] = React.useState<string>(ALL_GROUP);
  const [selectedTarget, setSelectedTarget] = React.useState<string | null>(null);
  const [filterVisible, setFilterVisible] = React.useState(false);
  const [refreshing, setRefreshing] = React.useState(false);
  const { exercises, targets, totalCount, loading, error, refetch, search, setSearch } =
    useExercises(
      selectedMuscleGroup === ALL_GROUP ? undefined : selectedMuscleGroup,
      selectedTarget ?? undefined
    );

  const handleSelectMuscleGroup = React.useCallback((group: string) => {
    setSelectedMuscleGroup(group);
    setSelectedTarget(null); // sub-filter belongs to one group
  }, []);

  const handleCardPress = React.useCallback(
    (exercise: Exercise) => {
      navigation.navigate('ExerciseDetail', { exerciseId: exercise.id });
    },
    [navigation]
  );

  const renderItem: ListRenderItem<Exercise> = React.useCallback(
    ({ item }) => <ExerciseGridItem exercise={item} onPress={handleCardPress} />,
    [handleCardPress]
  );

  const keyExtractor = React.useCallback((item: Exercise) => item.id, []);

  const handleRefresh = React.useCallback(async () => {
    setRefreshing(true);
    try {
      await refetch(); // never rejects · errors land in the hook's error state
    } finally {
      setRefreshing(false);
    }
  }, [refetch]);

  const hasActiveFilter =
    search.trim().length > 0 || selectedMuscleGroup !== ALL_GROUP || selectedTarget !== null;
  const clearFilters = React.useCallback(() => {
    setSearch('');
    setSelectedMuscleGroup(ALL_GROUP);
    setSelectedTarget(null);
  }, [setSearch]);

  // Sheet-only reset · search stays, it lives outside the sheet.
  const clearSheetFilters = React.useCallback(() => {
    setSelectedMuscleGroup(ALL_GROUP);
    setSelectedTarget(null);
  }, []);

  const filterCount = activeFilterCount(selectedMuscleGroup, selectedTarget);

  const listHeader = (
    <View style={styles.headerBlock}>
      <Text style={styles.header}>Вежби</Text>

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

  // While loading (no cache yet) the empty slot shows skeleton cards that
  // mirror the grid; an empty RESULT (search or chip with no hits) gets a
  // proper EmptyState. Keeping both inside ListEmptyComponent means the
  // search input never unmounts, so focus and keyboard survive.
  const listEmpty = loading ? (
    <View style={styles.skeletonWrap}>
      {Array.from({ length: SKELETON_ROWS }, (_, row) => (
        <View key={row} style={styles.skeletonRow}>
          {[0, 1].map(col => (
            <View key={col} style={styles.skeletonCard}>
              <Skeleton height={128} radius={0} />
              <View style={styles.skeletonFooter}>
                <Skeleton width="85%" height={14} />
                <Skeleton width="45%" height={10} style={styles.skeletonLineGap} />
              </View>
            </View>
          ))}
        </View>
      ))}
    </View>
  ) : (
    <EmptyState
      iconElement={<Search size={32} color={colors.textMuted} />}
      title="Нема пронајдени вежби"
      description={
        search.trim()
          ? 'Пробајте со друго име, на македонски или англиски, или изберете друга мускулна група.'
          : 'Нема вежби за избраната мускулна група.'
      }
      actionLabel={hasActiveFilter ? 'Исчисти ги филтрите' : undefined}
      onAction={hasActiveFilter ? clearFilters : undefined}
      style={styles.emptyState}
    />
  );

  return (
    <>
    <ScreenContainer
      error={totalCount === 0 ? error : null}
      onRetry={refetch}
      scrollable={false}
      withHeader
    >
      {({ headerInset, onScroll, scrollEventThrottle }) => (
        <FlashList
          data={exercises}
          renderItem={renderItem}
          keyExtractor={keyExtractor}
          numColumns={2}
          ListHeaderComponent={listHeader}
          ListEmptyComponent={listEmpty}
          contentContainerStyle={[styles.listContent, { paddingTop: headerInset }]}
          showsVerticalScrollIndicator={false}
          onScroll={onScroll}
          scrollEventThrottle={scrollEventThrottle}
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
    </ScreenContainer>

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
    </>
  );
};

const ExercisesScreen: React.FC = () => (
  <ScreenErrorBoundary>
    <ExercisesContent />
  </ScreenErrorBoundary>
);

export default ExercisesScreen;

const makeStyles = (c: AppColors) => StyleSheet.create({
  listContent: {
    paddingHorizontal: SCREEN_GUTTER - GRID_GUTTER / 2,
    paddingTop: 4,
    paddingBottom: 120,
  },
  // Header content re-aligns to the full screen gutter (cells carry half).
  headerBlock: {
    paddingHorizontal: GRID_GUTTER / 2,
  },
  header: {
    fontFamily: FONTS.headingBold,
    fontSize: FONTS.sizes.display,
    letterSpacing: -0.5,
    color: c.text,
    marginBottom: 16,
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
  skeletonWrap: {
    paddingHorizontal: GRID_GUTTER / 2,
  },
  skeletonRow: {
    flexDirection: 'row',
    gap: GRID_GUTTER,
    marginBottom: GRID_GUTTER,
  },
  skeletonCard: {
    flex: 1,
    borderRadius: 24,
    borderWidth: 1,
    borderColor: c.border,
    backgroundColor: c.surface,
    overflow: 'hidden',
  },
  skeletonFooter: {
    padding: 12,
  },
  skeletonLineGap: {
    marginTop: 10,
  },
  emptyState: {
    paddingVertical: 40,
  },
});
