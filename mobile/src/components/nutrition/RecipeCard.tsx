/**
 * RecipeCard · grid card for one meal_templates row in the client-facing
 * Food tab. Design confirmed 22 Aug 2026 (design canvas
 * https://claude.ai/code/artifact/e8831daa-ba02-4307-a638-6fce2a565c75):
 * a rectangular image tile (dark gradient + centered icon when no photo
 * is set — real launch state, none of the 25 seeded templates have one
 * yet) with the calorie count overlaid top-right, then name + a
 * proportional protein/carbs/fat stacked bar below. Combines two design
 * directions the user picked between: "Performance/Data" (the macro bar
 * making the card data-forward, not just a photo card) and "Editorial"
 * (the rectangular image tile, not a small corner icon or a glowing
 * circular badge).
 */

import React from 'react';
import { View, Text, StyleSheet, TouchableOpacity } from 'react-native';
import { Image } from 'expo-image';
import { UtensilsCrossed } from 'lucide-react-native';
import { FONTS, BORDER_RADIUS } from '../../utils/constants';
import { useTheme } from '../../theme/ThemeContext';
import type { AppColors } from '../../theme/palettes';
import type { MealTemplate } from '../../types/database';

interface RecipeCardProps {
  meal: MealTemplate;
  onPress?: () => void;
}

export const RecipeCard: React.FC<RecipeCardProps> = React.memo(({ meal, onPress }) => {
  const { colors } = useTheme();
  const styles = React.useMemo(() => makeStyles(colors), [colors]);

  const protein = meal.protein_g ?? 0;
  const carbs = meal.carbs_g ?? 0;
  const fat = meal.fat_g ?? 0;
  const hasMacros = protein + carbs + fat > 0;

  return (
    <TouchableOpacity style={styles.card} activeOpacity={0.85} onPress={onPress}>
      <View style={styles.imageWrapper}>
        {meal.image_url ? (
          <Image
            source={{ uri: meal.image_url }}
            style={styles.image}
            cachePolicy="memory-disk"
            recyclingKey={meal.id}
          />
        ) : (
          <View style={[styles.image, styles.imagePlaceholder]}>
            <UtensilsCrossed size={26} color={colors.textMuted} />
          </View>
        )}
        <View style={styles.kcalBadge}>
          <Text style={styles.kcalText}>{meal.calories} ккал</Text>
        </View>
      </View>

      <View style={styles.footer}>
        <Text style={styles.name} numberOfLines={2}>{meal.name}</Text>

        {hasMacros && (
          <>
            <View style={styles.macroBar}>
              <View style={[styles.macroSegment, { flex: Math.max(protein, 0.01), backgroundColor: colors.primary }]} />
              <View style={[styles.macroSegment, { flex: Math.max(carbs, 0.01), backgroundColor: colors.primaryTint, borderWidth: 1, borderColor: colors.primaryTintBorder }]} />
              <View style={[styles.macroSegment, { flex: Math.max(fat, 0.01), backgroundColor: colors.surfaceHighest }]} />
            </View>
            <View style={styles.macroLabels}>
              <Text style={[styles.macroLabel, styles.macroLabelProtein]}>П {protein}г</Text>
              <Text style={styles.macroLabel}>Ј {carbs}г</Text>
              <Text style={styles.macroLabel}>М {fat}г</Text>
            </View>
          </>
        )}
      </View>
    </TouchableOpacity>
  );
});

RecipeCard.displayName = 'RecipeCard';

const makeStyles = (c: AppColors) => StyleSheet.create({
  card: {
    flex: 1,
    backgroundColor: c.surface,
    borderRadius: BORDER_RADIUS.xl,
    borderWidth: 1,
    borderColor: c.border,
    overflow: 'hidden',
  },
  imageWrapper: {
    height: 100,
    width: '100%',
    position: 'relative',
    // Dark blue-tinted gradient (approximated with a solid mid-tone since
    // RN StyleSheet has no linear-gradient — expo-linear-gradient wasn't
    // pulled in for one placeholder tile) so the icon placeholder reads as
    // an intentional tile, not a flat empty box.
    backgroundColor: '#1B2113',
  },
  image: {
    width: '100%',
    height: '100%',
  },
  imagePlaceholder: {
    alignItems: 'center',
    justifyContent: 'center',
  },
  kcalBadge: {
    position: 'absolute',
    top: 8,
    right: 8,
    backgroundColor: 'rgba(9,9,9,0.55)',
    borderRadius: 7,
    paddingHorizontal: 7,
    paddingVertical: 3,
  },
  kcalText: {
    fontSize: 10.5,
    fontFamily: FONTS.bodyBold,
    color: '#FFFFFF',
    fontVariant: ['tabular-nums'],
  },
  footer: {
    padding: 11,
  },
  name: {
    fontSize: 12.5,
    lineHeight: 16,
    fontFamily: FONTS.heading,
    color: c.text,
    marginBottom: 8,
    minHeight: 32,
  },
  macroBar: {
    flexDirection: 'row',
    gap: 2,
    height: 4,
    marginBottom: 4,
  },
  macroSegment: {
    borderRadius: 2,
  },
  macroLabels: {
    flexDirection: 'row',
    justifyContent: 'space-between',
  },
  macroLabel: {
    fontSize: 9,
    fontFamily: FONTS.body,
    color: c.textMuted,
  },
  macroLabelProtein: {
    fontFamily: FONTS.bodyBold,
    color: c.primaryLight,
  },
});

export default RecipeCard;
