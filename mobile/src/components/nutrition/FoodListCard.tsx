/**
 * FoodListCard · generic horizontal food/meal row card.
 *
 * Mirrors the MealCard look exactly (image thumb on the left with padding
 * inside the card, title + macros line) for lists whose items are not
 * MealPlanItem (foods table rows, recent nutrition entries, builder items
 * that need trailing actions). When there is no image the thumb block is
 * omitted entirely and the text starts at the card's left padding.
 */

import React from 'react';
import { View, Text, StyleSheet, TouchableOpacity } from 'react-native';
import { Image as ExpoImage } from 'expo-image';
import { FONTS, SPACING, BORDER_RADIUS } from '../../utils/constants';
import { useTheme } from '../../theme/ThemeContext';
import type { AppColors } from '../../theme/palettes';

/** "540 кал · П 30г · Ј 40г · М 15г" · null/undefined macros are skipped. */
export const macroLine = (m: {
  calories: number;
  protein_g?: number | null;
  carbs_g?: number | null;
  fat_g?: number | null;
}): string => {
  const parts: string[] = [`${m.calories} кал`];
  if (m.protein_g != null) parts.push(`П ${m.protein_g}г`);
  if (m.carbs_g != null) parts.push(`Ј ${m.carbs_g}г`);
  if (m.fat_g != null) parts.push(`М ${m.fat_g}г`);
  return parts.join(' · ');
};

interface FoodListCardProps {
  title: string;
  /** Pre-formatted macros line ("540 кал · П 30г · ..."). */
  macros: string;
  /** Left thumb · omitted entirely when absent. */
  imageUrl?: string | null;
  /** expo-image recyclingKey · pass the item id when imageUrl is set. */
  recyclingKey?: string;
  onPress?: () => void;
  /** Trailing element (icons/actions) rendered after the text block. */
  trailing?: React.ReactNode;
  accessibilityLabel?: string;
}

const FoodListCard: React.FC<FoodListCardProps> = ({
  title,
  macros,
  imageUrl,
  recyclingKey,
  onPress,
  trailing,
  accessibilityLabel,
}) => {
  const { colors } = useTheme();
  const styles = React.useMemo(() => makeStyles(colors), [colors]);

  return (
    <TouchableOpacity
      style={styles.card}
      onPress={onPress}
      disabled={!onPress}
      activeOpacity={0.7}
      accessibilityRole="button"
      accessibilityLabel={accessibilityLabel ?? title}
    >
      {!!imageUrl && (
        <ExpoImage
          source={{ uri: imageUrl }}
          style={styles.thumb}
          contentFit="cover"
          cachePolicy="memory-disk"
          recyclingKey={recyclingKey}
        />
      )}

      <View style={styles.body}>
        <Text style={styles.name} numberOfLines={1}>
          {title}
        </Text>
        <Text style={styles.macros} numberOfLines={1}>
          {macros}
        </Text>
      </View>

      {trailing}
    </TouchableOpacity>
  );
};

const makeStyles = (c: AppColors) =>
  StyleSheet.create({
    card: {
      flexDirection: 'row',
      alignItems: 'center',
      paddingVertical: SPACING.sm,
      paddingHorizontal: SPACING.sm,
      backgroundColor: c.surface,
      borderWidth: 1,
      borderColor: c.border,
      borderRadius: BORDER_RADIUS.lg,
    },
    thumb: {
      width: 56,
      height: 56,
      borderRadius: BORDER_RADIUS.md,
      marginRight: SPACING.sm,
    },
    body: {
      flex: 1,
      minWidth: 0,
    },
    name: {
      fontFamily: FONTS.bodyMedium,
      fontSize: FONTS.sizes.sm,
      color: c.text,
    },
    macros: {
      fontFamily: FONTS.body,
      fontSize: FONTS.sizes.xs,
      color: c.textMuted,
      marginTop: 3,
      fontVariant: ['tabular-nums'],
    },
  });

export default FoodListCard;
