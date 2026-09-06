/**
 * RecipeDetailScreen · full detail for one meal_templates row, reached
 * from the Food tab's grid. Fetches by id directly (not from the list
 * hook's cache) so it's always correct even if navigated to some other
 * way later. Ingredients come from `components` (each already carries its
 * own grams + macros, computed once when the coach built the template —
 * no live recompute needed). "Начин на подготовка" mirrors
 * MealDetailScreen's exact conditional pattern (hidden when null).
 */

import React from 'react';
import { View, Text, StyleSheet, ScrollView, TouchableOpacity } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useNavigation, useRoute, RouteProp } from '@react-navigation/native';
import { Image as ExpoImage } from 'expo-image';
import { ChevronLeft, ChefHat, UtensilsCrossed } from 'lucide-react-native';
import { supabase } from '../../services/supabase';
import { FONTS, SPACING, BORDER_RADIUS } from '../../utils/constants';
import { useTheme } from '../../theme/ThemeContext';
import type { AppColors } from '../../theme/palettes';
import type { RootStackParamList } from '../../navigation/types';
import type { MealTemplate } from '../../types/database';
import { AmbientBackground } from '../../components/ui/Glass';
import { Skeleton, EmptyState } from '../../components/common';
import { toUserMessage } from '../../utils/errors';

type RecipeDetailRouteProp = RouteProp<RootStackParamList, 'RecipeDetail'>;

const RecipeDetailScreen: React.FC = () => {
  const navigation = useNavigation();
  const route = useRoute<RecipeDetailRouteProp>();
  const { mealId } = route.params;
  const { colors } = useTheme();
  const styles = React.useMemo(() => makeStyles(colors), [colors]);

  const [meal, setMeal] = React.useState<MealTemplate | null>(null);
  const [loading, setLoading] = React.useState(true);
  const [error, setError] = React.useState<string | null>(null);

  React.useEffect(() => {
    let active = true;
    (async () => {
      setLoading(true);
      const { data, error: err } = await supabase
        .from('meal_templates')
        .select('*')
        .eq('id', mealId)
        .maybeSingle();
      if (!active) return;
      if (err) setError(toUserMessage(err));
      setMeal((data as MealTemplate) ?? null);
      setLoading(false);
    })();
    return () => {
      active = false;
    };
  }, [mealId]);

  const macroParts: string[] = [];
  if (meal?.protein_g != null) macroParts.push(`${meal.protein_g}г протеини`);
  if (meal?.carbs_g != null) macroParts.push(`${meal.carbs_g}г јаглехидрати`);
  if (meal?.fat_g != null) macroParts.push(`${meal.fat_g}г масти`);

  return (
    <View style={styles.root}>
      <AmbientBackground />
      <SafeAreaView style={styles.safe}>
        <View style={styles.header}>
          <TouchableOpacity
            onPress={() => navigation.goBack()}
            style={styles.backButton}
            activeOpacity={0.7}
            hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}
            accessibilityRole="button"
            accessibilityLabel="Назад"
          >
            <ChevronLeft size={24} color={colors.text} />
          </TouchableOpacity>
          <Text style={styles.heading}>Рецепт</Text>
          <View style={styles.backButton} />
        </View>

        {loading ? (
          <View style={styles.bodyContent}>
            <Skeleton height={220} radius={BORDER_RADIUS.lg} style={{ marginBottom: SPACING.md }} />
            <Skeleton width={200} height={22} style={{ marginBottom: SPACING.sm }} />
            <Skeleton height={80} radius={BORDER_RADIUS.lg} />
          </View>
        ) : !meal ? (
          <EmptyState title="Рецептот не е пронајден" description={error ?? undefined} />
        ) : (
          <ScrollView contentContainerStyle={styles.bodyContent} showsVerticalScrollIndicator={false}>
            {meal.image_url ? (
              <ExpoImage
                source={{ uri: meal.image_url }}
                style={styles.image}
                contentFit="cover"
                cachePolicy="memory-disk"
                recyclingKey={meal.id}
              />
            ) : (
              <View style={[styles.image, styles.imagePlaceholder]}>
                <UtensilsCrossed size={36} color={colors.textMuted} />
              </View>
            )}

            <Text style={styles.name}>{meal.name}</Text>
            <Text style={styles.kcal}>{meal.calories} кал</Text>
            {macroParts.length > 0 && <Text style={styles.macros}>{macroParts.join(' · ')}</Text>}

            {meal.components.length > 0 && (
              <View style={styles.section}>
                <Text style={styles.sectionTitle}>Состојки</Text>
                {meal.components.map((c, i) => (
                  <View key={i} style={styles.ingredientRow}>
                    <View style={styles.ingredientDot} />
                    <Text style={styles.ingredientText}>
                      {c.grams}г {c.name}
                    </Text>
                  </View>
                ))}
              </View>
            )}

            {!!meal.prep_notes && (
              <View style={styles.prepSection}>
                <View style={styles.prepHeader}>
                  <ChefHat size={15} color={colors.primary} />
                  <Text style={styles.prepTitle}>Начин на подготовка</Text>
                </View>
                <Text style={styles.prepText}>{meal.prep_notes}</Text>
              </View>
            )}
          </ScrollView>
        )}
      </SafeAreaView>
    </View>
  );
};

const makeStyles = (c: AppColors) =>
  StyleSheet.create({
    root: { flex: 1, backgroundColor: c.background },
    safe: { flex: 1, backgroundColor: 'transparent' },
    header: {
      flexDirection: 'row',
      alignItems: 'center',
      paddingHorizontal: SPACING.md,
      paddingTop: SPACING.xs,
      paddingBottom: SPACING.sm,
    },
    backButton: { width: 32, padding: 2 },
    heading: {
      flex: 1,
      textAlign: 'center',
      fontFamily: FONTS.headingBold,
      fontSize: FONTS.sizes.lg,
      color: c.text,
    },
    bodyContent: {
      paddingHorizontal: SPACING.lg,
      paddingBottom: 40,
    },
    image: {
      width: '100%',
      height: 220,
      borderRadius: BORDER_RADIUS.lg,
      marginBottom: SPACING.md,
      backgroundColor: c.surfaceHigh,
    },
    imagePlaceholder: {
      alignItems: 'center',
      justifyContent: 'center',
    },
    name: {
      fontFamily: FONTS.heading,
      fontSize: FONTS.sizes.xl,
      color: c.text,
    },
    kcal: {
      fontFamily: FONTS.headingBold,
      fontSize: FONTS.sizes.lg,
      color: c.primary,
      marginTop: SPACING.xs,
      fontVariant: ['tabular-nums'],
    },
    macros: {
      fontFamily: FONTS.bodyMedium,
      fontSize: FONTS.sizes.sm,
      color: c.textSecondary,
      marginTop: SPACING.xs,
      fontVariant: ['tabular-nums'],
    },
    section: {
      marginTop: SPACING.lg,
    },
    sectionTitle: {
      fontFamily: FONTS.heading,
      fontSize: FONTS.sizes.md,
      color: c.text,
      marginBottom: SPACING.sm,
    },
    ingredientRow: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 10,
      paddingVertical: 8,
      borderBottomWidth: 1,
      borderBottomColor: c.border,
    },
    ingredientDot: {
      width: 6,
      height: 6,
      borderRadius: 3,
      backgroundColor: c.primary,
    },
    ingredientText: {
      fontFamily: FONTS.body,
      fontSize: FONTS.sizes.sm,
      color: c.textSecondary,
    },
    prepSection: {
      marginTop: SPACING.lg,
      padding: SPACING.md,
      backgroundColor: c.surface,
      borderWidth: 1,
      borderColor: c.border,
      borderRadius: BORDER_RADIUS.lg,
    },
    prepHeader: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 6,
      marginBottom: SPACING.sm,
    },
    prepTitle: {
      fontFamily: FONTS.bodyMedium,
      fontSize: FONTS.sizes.xxs,
      letterSpacing: 0.6,
      textTransform: 'uppercase',
      color: c.textSecondary,
    },
    prepText: {
      fontFamily: FONTS.body,
      fontSize: FONTS.sizes.sm,
      color: c.text,
      lineHeight: 21,
    },
  });

export default RecipeDetailScreen;
