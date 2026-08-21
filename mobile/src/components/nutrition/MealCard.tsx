/**
 * MealCard · compact reusable row for a meal-plan item.
 *
 * Image thumb (only when image_url exists) + name + kcal/macros line.
 * A ChefHat hint marks rows that carry prep_notes. When onToggle is
 * provided a leading checkbox renders (today's checklist) · the checkbox
 * toggles, tapping the rest of the row fires onPress (detail sheet).
 */

import React from 'react';
import { View, Text, StyleSheet, TouchableOpacity } from 'react-native';
import { Image as ExpoImage } from 'expo-image';
import { CheckCircle2, Circle, ChefHat } from 'lucide-react-native';
import { MealPlanItem } from '../../types/database';
import { FONTS, SPACING, BORDER_RADIUS } from '../../utils/constants';
import { useTheme } from '../../theme/ThemeContext';
import type { AppColors } from '../../theme/palettes';

/** "540 кал · П 30г · Ј 40г · М 15г" · null macros are skipped. */
export const mealMacroLine = (item: MealPlanItem): string => {
  const parts: string[] = [`${item.calories} кал`];
  if (item.protein_g != null) parts.push(`П ${item.protein_g}г`);
  if (item.carbs_g != null) parts.push(`Ј ${item.carbs_g}г`);
  if (item.fat_g != null) parts.push(`М ${item.fat_g}г`);
  return parts.join(' · ');
};

interface MealCardProps {
  item: MealPlanItem;
  /** Tapping the row (outside the checkbox) · opens the detail sheet. */
  onPress?: (item: MealPlanItem) => void;
  /** Renders a leading checkbox when provided (today's checklist). */
  onToggle?: (item: MealPlanItem) => void;
  checked?: boolean;
  /** Dims + disables the checkbox while a toggle request is in flight. */
  pending?: boolean;
}

const MealCard: React.FC<MealCardProps> = ({
  item,
  onPress,
  onToggle,
  checked = false,
  pending = false,
}) => {
  const { colors } = useTheme();
  const styles = React.useMemo(() => makeStyles(colors), [colors]);

  return (
    <TouchableOpacity
      style={styles.card}
      onPress={onPress ? () => onPress(item) : undefined}
      disabled={!onPress}
      activeOpacity={0.7}
      accessibilityRole="button"
      accessibilityLabel={`Детали за ${item.name}`}
    >
      {onToggle && (
        <TouchableOpacity
          onPress={() => onToggle(item)}
          disabled={pending}
          style={[styles.checkButton, pending && styles.checkButtonPending]}
          activeOpacity={0.7}
          hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}
          accessibilityRole="button"
          accessibilityLabel={checked ? `Отштиклирај ${item.name}` : `Штиклирај ${item.name}`}
        >
          {checked ? (
            <CheckCircle2 color={colors.primary} size={22} />
          ) : (
            <Circle color={colors.textMuted} size={22} />
          )}
        </TouchableOpacity>
      )}

      {!!item.image_url && (
        <ExpoImage
          source={{ uri: item.image_url }}
          style={styles.thumb}
          contentFit="cover"
          cachePolicy="memory-disk"
          recyclingKey={item.id}
        />
      )}

      <View style={styles.body}>
        <View style={styles.nameRow}>
          <Text style={[styles.name, checked && styles.nameChecked]} numberOfLines={1}>
            {item.name}
          </Text>
          {!!item.prep_notes && <ChefHat size={14} color={colors.textMuted} />}
        </View>
        <Text style={styles.macros} numberOfLines={1}>
          {mealMacroLine(item)}
        </Text>
      </View>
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
    checkButton: {
      marginRight: SPACING.sm,
    },
    checkButtonPending: {
      opacity: 0.5,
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
    nameRow: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 6,
    },
    name: {
      flexShrink: 1,
      fontFamily: FONTS.bodyMedium,
      fontSize: FONTS.sizes.sm,
      color: c.text,
    },
    nameChecked: {
      color: c.textMuted,
      textDecorationLine: 'line-through',
    },
    macros: {
      fontFamily: FONTS.body,
      fontSize: FONTS.sizes.xs,
      color: c.textMuted,
      marginTop: 3,
      fontVariant: ['tabular-nums'],
    },
  });

export default MealCard;
