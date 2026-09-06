/**
 * MealTemplateLibraryScreen · trainer "Оброци" segment (Библиотека tab).
 *
 * Central place to create/edit the coach's meal_templates library — name,
 * prep instructions, image, category. Previously the only way to edit a
 * template was a small pencil badge buried inside the meal-plan item
 * picker (MealPlanItemFormScreen), which meant "go add a plan item just to
 * fix a typo in a recipe." This gives it a proper home, reusing the same
 * MealTemplateFormScreen (already correct — see its own save logic) so
 * there's still exactly one place that writes to meal_templates.
 */

import React from 'react';
import { View, Text, StyleSheet, TouchableOpacity, ScrollView } from 'react-native';
import { useNavigation } from '@react-navigation/native';
import { StackNavigationProp } from '@react-navigation/stack';
import { Plus } from 'lucide-react-native';
import { SearchBar } from '../../components/ui';
import { Skeleton, EmptyState } from '../../components/common';
import { RecipeCard } from '../../components/nutrition/RecipeCard';
import { useMealTemplates } from '../../hooks/useMealTemplates';
import { FONTS, SPACING, BORDER_RADIUS } from '../../utils/constants';
import { useTheme } from '../../theme/ThemeContext';
import type { AppColors } from '../../theme/palettes';
import type { RootStackParamList } from '../../navigation/types';
import type { MealTemplate } from '../../types/database';

type NavigationProp = StackNavigationProp<RootStackParamList>;

const GRID_GUTTER = 12;

const countLabel = (count: number) => {
  const singular = count % 10 === 1 && count % 100 !== 11;
  return `${count} ${singular ? 'оброк' : 'оброци'}`;
};

const MealTemplateLibraryScreen: React.FC = () => {
  const navigation = useNavigation<NavigationProp>();
  const { colors } = useTheme();
  const styles = React.useMemo(() => makeStyles(colors), [colors]);
  const [search, setSearch] = React.useState('');
  const { templates, loading, refetch } = useMealTemplates();

  React.useEffect(() => {
    const unsubscribe = navigation.addListener('focus', refetch);
    return unsubscribe;
  }, [navigation, refetch]);

  const filtered = React.useMemo(() => {
    const q = search.trim().toLowerCase();
    if (!q) return templates;
    return templates.filter(t => t.name.toLowerCase().includes(q));
  }, [templates, search]);

  const handlePress = React.useCallback(
    (meal: MealTemplate) => navigation.navigate('MealTemplateForm', { template: meal }),
    [navigation]
  );

  if (loading) {
    return (
      <View style={styles.container}>
        <Skeleton height={46} radius={BORDER_RADIUS.lg} style={{ marginBottom: 14 }} />
        <View style={styles.skeletonRow}>
          <Skeleton height={188} radius={BORDER_RADIUS.card} style={{ flex: 1 }} />
          <Skeleton height={188} radius={BORDER_RADIUS.card} style={{ flex: 1 }} />
        </View>
      </View>
    );
  }

  return (
    <View style={styles.container}>
      <View style={styles.searchRow}>
        <View style={styles.searchWrap}>
          <SearchBar value={search} onChangeText={setSearch} placeholder="Пребарај оброци..." autoCorrect={false} returnKeyType="search" />
        </View>
        <TouchableOpacity
          style={styles.addButton}
          onPress={() => navigation.navigate('MealTemplateForm', {})}
          activeOpacity={0.8}
          accessibilityRole="button"
          accessibilityLabel="Нов оброк"
        >
          <Plus size={22} color={colors.onPrimary} />
        </TouchableOpacity>
      </View>

      {templates.length === 0 ? (
        <EmptyState
          title="Сè уште нема оброци"
          description="Допри на + за да го додадеш првиот оброк во библиотеката."
        />
      ) : (
        <ScrollView showsVerticalScrollIndicator={false} contentContainerStyle={styles.scrollContent}>
          <Text style={styles.count}>{countLabel(filtered.length)}</Text>
          <View style={styles.grid}>
            {filtered.map(meal => (
              <View key={meal.id} style={styles.cell}>
                <RecipeCard meal={meal} onPress={() => handlePress(meal)} />
              </View>
            ))}
          </View>
          {filtered.length === 0 && (
            <Text style={styles.noResults}>Нема резултати за „{search}“.</Text>
          )}
        </ScrollView>
      )}
    </View>
  );
};

export default MealTemplateLibraryScreen;

const makeStyles = (c: AppColors) => StyleSheet.create({
  container: {
    flex: 1,
    paddingHorizontal: 20,
    paddingTop: 4,
  },
  searchRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: SPACING.sm,
    marginBottom: 14,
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
    paddingBottom: 24,
  },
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
