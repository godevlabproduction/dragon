/**
 * MealDetailScreen · full-screen detail view for a meal-plan item (native-
 * stack push · back arrow + native swipe-back gesture from the navigator).
 * Larger image, name, kcal + macros, the ingredients and a "Начин на
 * подготовка" section (each hidden when the item has none).
 */

import React from 'react';
import { View, Text, StyleSheet, ScrollView, TouchableOpacity } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useNavigation, useRoute, RouteProp } from '@react-navigation/native';
import { Image as ExpoImage } from 'expo-image';
import { ChevronLeft, ChefHat } from 'lucide-react-native';
import { FONTS, SPACING, BORDER_RADIUS } from '../../utils/constants';
import { useTheme } from '../../theme/ThemeContext';
import type { AppColors } from '../../theme/palettes';
import type { RootStackParamList } from '../../navigation/types';
import { AmbientBackground } from '../../components/ui/Glass';

type MealDetailRouteProp = RouteProp<RootStackParamList, 'MealDetail'>;

const MealDetailScreen: React.FC = () => {
  const navigation = useNavigation();
  const route = useRoute<MealDetailRouteProp>();
  const { item } = route.params;
  const { colors } = useTheme();
  const styles = React.useMemo(() => makeStyles(colors), [colors]);

  const macroParts: string[] = [];
  if (item.protein_g != null) macroParts.push(`П ${item.protein_g} г`);
  if (item.carbs_g != null) macroParts.push(`Ј ${item.carbs_g} г`);
  if (item.fat_g != null) macroParts.push(`М ${item.fat_g} г`);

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
          <Text style={styles.heading}>Оброк</Text>
          <View style={styles.backButton} />
        </View>

        <ScrollView contentContainerStyle={styles.bodyContent} showsVerticalScrollIndicator={false}>
          {!!item.image_url && (
            <ExpoImage
              source={{ uri: item.image_url }}
              style={styles.image}
              contentFit="cover"
              cachePolicy="memory-disk"
              recyclingKey={item.id}
            />
          )}

          <Text style={styles.name}>{item.name}</Text>
          <Text style={styles.kcal}>{item.calories} кал</Text>
          {macroParts.length > 0 && <Text style={styles.macros}>{macroParts.join(' · ')}</Text>}

          {item.components?.length > 0 && (
            <View style={styles.section}>
              <Text style={styles.sectionTitle}>Состојки</Text>
              {item.components.map((component, i) => (
                <View key={i} style={styles.ingredientRow}>
                  <View style={styles.ingredientDot} />
                  <Text style={styles.ingredientText}>
                    {component.grams}г {component.name}
                  </Text>
                </View>
              ))}
            </View>
          )}

          {!!item.prep_notes && (
            <View style={styles.prepSection}>
              <View style={styles.prepHeader}>
                <ChefHat size={15} color={colors.primary} />
                <Text style={styles.prepTitle}>Начин на подготовка</Text>
              </View>
              <Text style={styles.prepText}>{item.prep_notes}</Text>
            </View>
          )}
        </ScrollView>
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
      flex: 1,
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

export default MealDetailScreen;
