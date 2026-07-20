/**
 * ExercisesScreen
 *
 * Exercise library restyled to the Dragon dark/glass theme.
 */

import React from 'react';
import { View, Text, StyleSheet, FlatList, ScrollView, ListRenderItem } from 'react-native';
import { useNavigation } from '@react-navigation/native';
import { StackNavigationProp } from '@react-navigation/stack';
import { Search } from 'lucide-react-native';
import { useExercises } from '../../hooks/useExercises';
import { useSubscriptionContext } from '../../contexts/SubscriptionContext';
import {
  ScreenContainer,
  SearchBar,
  ChipTabs,
  ExerciseCard,
  ScreenErrorBoundary,
} from '../../components/ui';
import { PaywallBanner } from '../../components/common';
import { FONTS, FREE_TIER_LIMITS, MUSCLE_GROUPS_MK } from '../../utils/constants';
import { useTheme } from '../../theme/ThemeContext';
import type { AppColors } from '../../theme/palettes';
import type { RootStackParamList } from '../../navigation/types';
import type { Exercise } from '../../types/database';

const ALL_GROUP = MUSCLE_GROUPS_MK[0];
const GRID_GUTTER = 12;

type NavigationProp = StackNavigationProp<RootStackParamList>;

const ExercisesContent: React.FC = () => {
  const navigation = useNavigation<NavigationProp>();
  const { colors } = useTheme();
  const styles = React.useMemo(() => makeStyles(colors), [colors]);
  const { isPremium } = useSubscriptionContext();
  const [selectedMuscleGroup, setSelectedMuscleGroup] = React.useState<string>(ALL_GROUP);
  const { exercises, loading, error, refetch, search, setSearch } = useExercises(
    selectedMuscleGroup === ALL_GROUP ? undefined : selectedMuscleGroup
  );

  const handleCardPress = (exercise: Exercise, locked: boolean) => {
    if (locked) {
      navigation.navigate('Upgrade');
    } else {
      navigation.navigate('ExerciseDetail', { exerciseId: exercise.id });
    }
  };

  const renderItem: ListRenderItem<Exercise> = ({ item: exercise, index }) => {
    const locked =
      !isPremium && (index >= FREE_TIER_LIMITS.MAX_EXERCISES || !exercise.is_starter_exercise);

    return (
      <View style={styles.gridItem}>
        <ExerciseCard
          exercise={exercise}
          locked={locked}
          onPress={() => handleCardPress(exercise, locked)}
        />
      </View>
    );
  };

  const listHeader = (
    <View>
      <Text style={styles.header}>Вежби</Text>

      <SearchBar value={search} onChangeText={setSearch} placeholder="Пребарај вежби..." />

      <ChipTabs
        options={MUSCLE_GROUPS_MK}
        active={selectedMuscleGroup}
        onChange={value => setSelectedMuscleGroup(value)}
        scrollable
      />

      {!isPremium && (
        <PaywallBanner
          title="Отклучи повеќе со Premium"
          description="Добиј пристап до 200+ напредни вежби и планови."
          ctaText="Види понуда"
        />
      )}
    </View>
  );

  return (
    <ScreenContainer loading={loading && !exercises.length} error={error} onRetry={refetch} scrollable={false} withHeader>
      {({ headerInset, onScroll, scrollEventThrottle }) =>
        exercises.length === 0 ? (
          <ScrollView
            onScroll={onScroll}
            scrollEventThrottle={scrollEventThrottle}
            contentContainerStyle={[styles.listContent, { paddingTop: headerInset }]}
            showsVerticalScrollIndicator={false}
          >
            {listHeader}
            <View style={styles.emptyState}>
              <Search size={32} color={colors.textMuted} />
              <Text style={styles.emptyTitle}>Нема резултати</Text>
              <Text style={styles.emptySubtitle}>Обидете се со друг критериум за пребарување.</Text>
            </View>
          </ScrollView>
        ) : (
          <FlatList
            data={exercises}
            keyExtractor={item => item.id}
            renderItem={renderItem}
            numColumns={2}
            columnWrapperStyle={styles.columnWrapper}
            ListHeaderComponent={listHeader}
            contentContainerStyle={[styles.listContent, { paddingTop: headerInset }]}
            showsVerticalScrollIndicator={false}
            onScroll={onScroll}
            scrollEventThrottle={scrollEventThrottle}
          />
        )
      }
    </ScreenContainer>
  );
};

const ExercisesScreen: React.FC = () => (
  <ScreenErrorBoundary>
    <ExercisesContent />
  </ScreenErrorBoundary>
);

export default ExercisesScreen;

const makeStyles = (c: AppColors) => StyleSheet.create({
  header: {
    fontFamily: FONTS.headingBold,
    fontSize: 26,
    letterSpacing: -0.5,
    color: c.text,
    marginBottom: 16,
  },
  listContent: {
    paddingHorizontal: 20,
    paddingTop: 4,
    paddingBottom: 120,
  },
  columnWrapper: {
    gap: GRID_GUTTER,
  },
  gridItem: {
    flex: 1,
    marginBottom: GRID_GUTTER,
  },
  emptyState: {
    alignItems: 'center',
    padding: 40,
    borderRadius: 24,
    backgroundColor: c.surface,
    borderWidth: 1,
    borderColor: c.border,
  },
  emptyTitle: {
    fontSize: FONTS.sizes.lg,
    fontFamily: FONTS.heading,
    marginTop: 12,
    color: c.text,
  },
  emptySubtitle: {
    fontFamily: FONTS.body,
    color: c.textMuted,
    marginTop: 6,
    textAlign: 'center',
  },
});
