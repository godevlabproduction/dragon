/**
 * FoodScreen ('Храна' tab) · two segments:
 *   - "Мои рецепти" — the client's own private recipes (meal_templates
 *     rows they authored themselves, see migrations/023_personal_recipes.sql
 *     for how privacy is enforced at the RLS level) — a flat list + add.
 *   - "Библиотека" — the coach's recipes, grouped into sub-sections by
 *     their freeform `category` label (e.g. "Пред тренинг"); uncategorized
 *     ones land in a fallback group.
 * Both read from the same useMealTemplates() call — RLS already returns
 * exactly "my own rows" + "the trainer's rows" and nothing else, so the
 * split here is just filtering by created_by, not two separate queries.
 */

import React from 'react';
import { View, Text, StyleSheet, RefreshControl, ScrollView, TouchableOpacity } from 'react-native';
import { useNavigation } from '@react-navigation/native';
import { StackNavigationProp } from '@react-navigation/stack';
import { Plus } from 'lucide-react-native';
import { ScreenContainer, SearchBar, ScreenErrorBoundary } from '../../components/ui';
import { Skeleton, EmptyState } from '../../components/common';
import { RecipeCard } from '../../components/nutrition/RecipeCard';
import { useFocusRefetch } from '../../hooks/useFocusRefetch';
import { useMealTemplates } from '../../hooks/useMealTemplates';
import { useAuthContext } from '../../contexts/AuthContext';
import { FONTS, SPACING, BORDER_RADIUS } from '../../utils/constants';
import { useTheme } from '../../theme/ThemeContext';
import type { AppColors } from '../../theme/palettes';
import type { RootStackParamList } from '../../navigation/types';
import type { MealTemplate } from '../../types/database';

type NavigationProp = StackNavigationProp<RootStackParamList>;
type Segment = 'mine' | 'library';

const GRID_GUTTER = 12;
const UNCATEGORIZED = 'Останато';

const countLabel = (count: number) => {
  const singular = count % 10 === 1 && count % 100 !== 11;
  return `${count} ${singular ? 'рецепт' : 'рецепти'}`;
};

const RecipeGrid: React.FC<{ meals: MealTemplate[]; onPress: (m: MealTemplate) => void }> = ({ meals, onPress }) => {
  return (
    <View style={gridStyles.grid}>
      {meals.map(meal => (
        <View key={meal.id} style={gridStyles.cell}>
          <RecipeCard meal={meal} onPress={() => onPress(meal)} />
        </View>
      ))}
    </View>
  );
};

const FoodContent: React.FC = () => {
  const navigation = useNavigation<NavigationProp>();
  const { colors } = useTheme();
  const styles = React.useMemo(() => makeStyles(colors), [colors]);
  const { user } = useAuthContext();
  const [segment, setSegment] = React.useState<Segment>('library');
  const [search, setSearch] = React.useState('');
  const [refreshing, setRefreshing] = React.useState(false);
  const { templates, loading, refetch } = useMealTemplates();

  const mine = React.useMemo(
    () => templates.filter(t => t.created_by === user?.id),
    [templates, user?.id]
  );
  const library = React.useMemo(
    () => templates.filter(t => t.created_by !== user?.id),
    [templates, user?.id]
  );

  // A recipe added, edited or deleted on its own screen must show on return.
  useFocusRefetch(refetch, 0);

  const activeList = segment === 'mine' ? mine : library;
  const filtered = React.useMemo(() => {
    const q = search.trim().toLowerCase();
    if (!q) return activeList;
    return activeList.filter(t => t.name.toLowerCase().includes(q));
  }, [activeList, search]);

  const groupedLibrary = React.useMemo(() => {
    if (segment !== 'library') return [];
    const groups = new Map<string, MealTemplate[]>();
    for (const meal of filtered) {
      const key = meal.category?.trim() || UNCATEGORIZED;
      if (!groups.has(key)) groups.set(key, []);
      groups.get(key)!.push(meal);
    }
    // Named categories first (alphabetical), fallback group always last.
    const entries = Array.from(groups.entries());
    entries.sort(([a], [b]) => {
      if (a === UNCATEGORIZED) return 1;
      if (b === UNCATEGORIZED) return -1;
      return a.localeCompare(b, 'mk');
    });
    return entries;
  }, [filtered, segment]);

  const handleRefresh = React.useCallback(async () => {
    setRefreshing(true);
    await refetch();
    setRefreshing(false);
  }, [refetch]);

  const handlePress = React.useCallback(
    (meal: MealTemplate) => {
      if (segment === 'mine') {
        navigation.navigate('MyRecipeForm', { recipe: meal });
      } else {
        navigation.navigate('RecipeDetail', { mealId: meal.id });
      }
    },
    [navigation, segment]
  );

  if (loading && templates.length === 0) {
    return (
      <ScreenContainer withHeader>
        {/* This branch keeps ScreenContainer's default scrollable=true, which
            already pads horizontally via its own scrollContent — unlike the
            loaded branch below (scrollable=false), so styles.header's own
            paddingHorizontal would double up here. */}
        <Text style={[styles.header, styles.headerNoOwnPadding]}>Храна</Text>
        <Skeleton height={46} radius={BORDER_RADIUS.lg} style={{ marginBottom: 14 }} />
        <View style={styles.skeletonRow}>
          <Skeleton height={188} radius={BORDER_RADIUS.card} style={{ flex: 1 }} />
          <Skeleton height={188} radius={BORDER_RADIUS.card} style={{ flex: 1 }} />
        </View>
      </ScreenContainer>
    );
  }

  return (
    <ScreenContainer withHeader scrollable={false}>
      <Text style={styles.header}>Храна</Text>

      <View style={styles.segmentRow}>
        <TouchableOpacity
          style={[styles.segmentButton, segment === 'library' && styles.segmentButtonActive]}
          onPress={() => setSegment('library')}
          activeOpacity={0.7}
          accessibilityRole="button"
          accessibilityLabel="Библиотека на тренерот"
        >
          <Text style={[styles.segmentText, segment === 'library' && styles.segmentTextActive]}>Библиотека</Text>
        </TouchableOpacity>
        <TouchableOpacity
          style={[styles.segmentButton, segment === 'mine' && styles.segmentButtonActive]}
          onPress={() => setSegment('mine')}
          activeOpacity={0.7}
          accessibilityRole="button"
          accessibilityLabel="Мои рецепти"
        >
          <Text style={[styles.segmentText, segment === 'mine' && styles.segmentTextActive]}>Мои рецепти</Text>
        </TouchableOpacity>
      </View>

      <View style={styles.searchRow}>
        <View style={styles.searchWrap}>
          <SearchBar value={search} onChangeText={setSearch} placeholder="Пребарај рецепти..." autoCorrect={false} returnKeyType="search" />
        </View>
        {segment === 'mine' && (
          <TouchableOpacity
            style={styles.addButton}
            onPress={() => navigation.navigate('MyRecipeForm')}
            activeOpacity={0.8}
            accessibilityRole="button"
            accessibilityLabel="Додади рецепт"
          >
            <Plus size={22} color={colors.onPrimary} />
          </TouchableOpacity>
        )}
      </View>

      {activeList.length === 0 ? (
        <EmptyState
          title={segment === 'mine' ? 'Немаш свои рецепти' : 'Сè уште нема рецепти'}
          description={
            segment === 'mine'
              ? 'Допри на + за да го додадеш твојот прв рецепт.'
              : 'Твојот тренер сè уште не додал рецепти во библиотеката.'
          }
        />
      ) : (
        <ScrollView
          showsVerticalScrollIndicator={false}
          contentContainerStyle={styles.scrollContent}
          refreshControl={<RefreshControl refreshing={refreshing} onRefresh={handleRefresh} tintColor={colors.primary} />}
        >
          {segment === 'mine' ? (
            <>
              <Text style={styles.count}>{countLabel(filtered.length)}</Text>
              <RecipeGrid meals={filtered} onPress={handlePress} />
            </>
          ) : (
            groupedLibrary.map(([category, meals]) => (
              <View key={category} style={styles.categorySection}>
                <View style={styles.categoryHeader}>
                  <View style={styles.categoryBar} />
                  <Text style={styles.categoryTitle}>{category}</Text>
                </View>
                <RecipeGrid meals={meals} onPress={handlePress} />
              </View>
            ))
          )}
          {filtered.length === 0 && (
            <Text style={styles.noResults}>Нема резултати за „{search}“.</Text>
          )}
        </ScrollView>
      )}
    </ScreenContainer>
  );
};

const FoodScreen: React.FC = () => (
  <ScreenErrorBoundary>
    <FoodContent />
  </ScreenErrorBoundary>
);

export default FoodScreen;

const gridStyles = StyleSheet.create({
  grid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    marginHorizontal: -GRID_GUTTER / 2,
  },
  cell: {
    width: '50%',
    paddingHorizontal: GRID_GUTTER / 2,
    marginBottom: GRID_GUTTER,
  },
});

const makeStyles = (c: AppColors) => StyleSheet.create({
  header: {
    fontFamily: FONTS.headingBold,
    fontSize: FONTS.sizes.display,
    letterSpacing: -0.5,
    color: c.text,
    marginBottom: 14,
    paddingHorizontal: 20,
  },
  headerNoOwnPadding: {
    paddingHorizontal: 0,
  },
  segmentRow: {
    flexDirection: 'row',
    backgroundColor: c.surface,
    borderRadius: BORDER_RADIUS.lg,
    borderWidth: 1,
    borderColor: c.border,
    padding: 4,
    marginBottom: SPACING.md,
    marginHorizontal: 20,
  },
  segmentButton: {
    flex: 1,
    alignItems: 'center',
    paddingVertical: SPACING.sm,
    borderRadius: BORDER_RADIUS.md,
  },
  segmentButtonActive: {
    backgroundColor: c.primaryTint,
    borderWidth: 1,
    borderColor: c.primaryTintBorder,
  },
  segmentText: {
    fontFamily: FONTS.bodyMedium,
    fontSize: FONTS.sizes.sm,
    color: c.textMuted,
  },
  segmentTextActive: {
    color: c.primaryLight,
  },
  searchRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: SPACING.sm,
    marginBottom: 14,
    paddingHorizontal: 20,
  },
  searchWrap: {
    flex: 1,
  },
  addButton: {
    width: 46,
    height: 46,
    borderRadius: BORDER_RADIUS.lg,
    backgroundColor: c.primary,
    alignItems: 'center',
    justifyContent: 'center',
  },
  count: {
    fontFamily: FONTS.body,
    fontSize: FONTS.sizes.xs,
    color: c.textMuted,
    marginBottom: 12,
  },
  scrollContent: {
    paddingHorizontal: 20,
    paddingBottom: 120,
  },
  categorySection: {
    marginBottom: SPACING.lg,
  },
  categoryHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    marginBottom: 12,
  },
  categoryBar: {
    width: 3,
    height: 13,
    borderRadius: 2,
    backgroundColor: c.primary,
  },
  categoryTitle: {
    fontFamily: FONTS.bodyBold,
    fontSize: FONTS.sizes.xs,
    letterSpacing: 1.2,
    textTransform: 'uppercase',
    color: c.primaryLight,
  },
  skeletonRow: {
    flexDirection: 'row',
    gap: GRID_GUTTER,
    marginBottom: GRID_GUTTER,
  },
  noResults: {
    fontFamily: FONTS.body,
    fontSize: FONTS.sizes.sm,
    color: c.textMuted,
    textAlign: 'center',
    marginTop: 24,
  },
});
