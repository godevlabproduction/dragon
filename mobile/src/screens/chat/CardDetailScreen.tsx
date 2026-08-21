/**
 * CardDetailScreen · full-screen detail view for a tapped ShareCard bubble
 * (coach chat + friend DMs). Native-stack screen · back arrow + native
 * swipe-back gesture come from the stack navigator itself, no custom code.
 *
 * workout_summary: everything the card carries · name, date, duration,
 * exercise/set counts, a per-exercise set breakdown when a card includes one,
 * and every PR line. coach_report: per-set weight/reps deltas vs the
 * trainer's prescription. pr: exercise / weight × reps / date, large. Other
 * card types fall back to the standard ShareCardView rendering.
 */

import React from 'react';
import { View, Text, ScrollView, TouchableOpacity, StyleSheet } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useNavigation, useRoute, RouteProp } from '@react-navigation/native';
import { ChevronLeft, Dumbbell, Trophy, ClipboardCheck } from 'lucide-react-native';
import { ShareCardView } from '../../components/social/ShareCardView';
import { ShareCard } from '../../types/cards';
import { RootStackParamList } from '../../navigation/types';
import { FONTS, SPACING } from '../../utils/constants';
import { formatDateMK, formatKgMK } from '../../utils/formatters';
import { useTheme } from '../../theme/ThemeContext';
import type { AppColors } from '../../theme/palettes';
import { AmbientBackground } from '../../components/ui/Glass';

type CardDetailRouteProp = RouteProp<RootStackParamList, 'CardDetail'>;

/**
 * Older/extended workout cards may carry a per-exercise breakdown; the typed
 * card only guarantees counts + PRs, so this is read defensively and rendered
 * only when the shape is usable.
 */
interface ExerciseDetail {
  name: string;
  sets: { weight_kg: number; reps: number }[];
}

const readExercisesDetail = (card: ShareCard): ExerciseDetail[] => {
  const raw = (card as any)?.exercises_detail;
  if (!Array.isArray(raw)) return [];
  const out: ExerciseDetail[] = [];
  for (const item of raw) {
    const name = typeof item?.exercise_name === 'string' ? item.exercise_name : item?.name;
    if (typeof name !== 'string' || !name) continue;
    const sets = Array.isArray(item?.sets)
      ? item.sets.filter((s: any) => typeof s?.weight_kg === 'number' && typeof s?.reps === 'number')
      : [];
    out.push({ name, sets });
  }
  return out;
};

const CardDetailScreen: React.FC = () => {
  const navigation = useNavigation();
  const route = useRoute<CardDetailRouteProp>();
  const { card } = route.params;
  const { colors } = useTheme();
  const styles = React.useMemo(() => makeStyles(colors), [colors]);

  const renderBody = () => {
    switch (card.type) {
      case 'workout_summary': {
        const detail = readExercisesDetail(card);
        return (
          <>
            <View style={styles.titleRow}>
              <Dumbbell size={20} color={colors.primary} />
              <Text style={styles.kicker}>Завршен тренинг</Text>
            </View>
            <Text style={styles.bigTitle}>{card.workout_name}</Text>
            <Text style={styles.dateLine}>{formatDateMK(card.date)}</Text>

            <View style={styles.statsRow}>
              <View style={styles.statBox}>
                <Text style={styles.statValue}>{card.duration_min}</Text>
                <Text style={styles.statLabel}>минути</Text>
              </View>
              <View style={styles.statBox}>
                <Text style={styles.statValue}>{card.exercises}</Text>
                <Text style={styles.statLabel}>вежби</Text>
              </View>
              {card.sets_completed != null && (
                <View style={styles.statBox}>
                  <Text style={styles.statValue}>{card.sets_completed}</Text>
                  <Text style={styles.statLabel}>сетови</Text>
                </View>
              )}
            </View>

            {detail.length > 0 && (
              <>
                <Text style={styles.sectionLabel}>Вежби</Text>
                {detail.map((ex, i) => (
                  <View key={`${ex.name}-${i}`} style={styles.exerciseBlock}>
                    <Text style={styles.exerciseName}>{ex.name}</Text>
                    {ex.sets.map((s, j) => (
                      <View key={j} style={styles.setRow}>
                        <Text style={styles.setIndex}>Сет {j + 1}</Text>
                        <Text style={styles.setValue}>
                          {formatKgMK(s.weight_kg)} × {s.reps}
                        </Text>
                      </View>
                    ))}
                  </View>
                ))}
              </>
            )}

            {card.prs.length > 0 && (
              <>
                <Text style={styles.sectionLabel}>Лични рекорди</Text>
                {card.prs.map((p, i) => (
                  <View key={`${p.exercise_name}-${i}`} style={styles.prRow}>
                    <Trophy size={16} color={colors.primary} />
                    <Text style={styles.prName} numberOfLines={1}>
                      {p.exercise_name}
                    </Text>
                    <Text style={styles.prValue}>
                      {formatKgMK(p.weight_kg)} × {p.reps}
                    </Text>
                  </View>
                ))}
              </>
            )}
          </>
        );
      }
      case 'coach_report':
        return (
          <>
            <View style={styles.titleRow}>
              <ClipboardCheck size={20} color={colors.primary} />
              <Text style={styles.kicker}>Извештај за тренинг</Text>
            </View>
            <Text style={styles.bigTitle}>{card.workout_name}</Text>
            <Text style={styles.dateLine}>{formatDateMK(card.date)}</Text>

            <View style={styles.statsRow}>
              <View style={styles.statBox}>
                <Text style={styles.statValue}>{card.duration_min}</Text>
                <Text style={styles.statLabel}>минути</Text>
              </View>
              <View style={styles.statBox}>
                <Text style={styles.statValue}>{card.exercises.length}</Text>
                <Text style={styles.statLabel}>вежби</Text>
              </View>
            </View>

            <Text style={styles.sectionLabel}>Наспроти целта</Text>
            {card.exercises.map((ex, i) => {
              const onTarget =
                (ex.weight_delta_kg == null || ex.weight_delta_kg >= 0) &&
                (ex.reps_delta == null || ex.reps_delta >= 0);
              return (
                <View key={`${ex.name}-${i}`} style={styles.exerciseBlock}>
                  <View style={styles.reportHeaderRow}>
                    <Text style={styles.exerciseName}>{ex.name}</Text>
                    <Text style={styles.setValue}>
                      {ex.sets_logged}/{ex.sets_total} серии
                    </Text>
                  </View>
                  <View style={styles.reportDeltaRow}>
                    {ex.weight_delta_kg != null && (
                      <Text style={[styles.deltaPill, onTarget ? styles.deltaPillGood : styles.deltaPillLow]}>
                        {ex.weight_delta_kg === 0
                          ? 'точна тежина'
                          : `${ex.weight_delta_kg > 0 ? '+' : ''}${ex.weight_delta_kg}кг`}
                      </Text>
                    )}
                    {ex.reps_delta != null && (
                      <Text style={[styles.deltaPill, onTarget ? styles.deltaPillGood : styles.deltaPillLow]}>
                        {ex.reps_delta === 0 ? 'точни повт.' : `${ex.reps_delta > 0 ? '+' : ''}${ex.reps_delta} повт.`}
                      </Text>
                    )}
                  </View>
                </View>
              );
            })}
          </>
        );
      case 'pr':
        return (
          <>
            <View style={styles.titleRow}>
              <Trophy size={20} color={colors.primary} />
              <Text style={styles.kicker}>Нов личен рекорд</Text>
            </View>
            <Text style={styles.bigTitle}>{card.exercise_name}</Text>
            <Text style={styles.heroValue}>
              {formatKgMK(card.weight_kg)} × {card.reps}
            </Text>
            {card.prev_weight_kg != null && (
              <Text style={styles.prevLine}>Претходно: {formatKgMK(card.prev_weight_kg)}</Text>
            )}
            <Text style={styles.dateLine}>{formatDateMK(card.date)}</Text>
          </>
        );
      default:
        // Other card types carry little beyond their inline rendering · show
        // the standard card, larger, inside the screen.
        return <ShareCardView card={card} />;
    }
  };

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
          <Text style={styles.heading}>Детали</Text>
          <View style={styles.backButton} />
        </View>
        <ScrollView showsVerticalScrollIndicator={false} contentContainerStyle={styles.scrollContent}>
          {renderBody()}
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
    backButton: {
      width: 32,
      padding: 2,
    },
    heading: {
      flex: 1,
      textAlign: 'center',
      fontFamily: FONTS.headingBold,
      fontSize: FONTS.sizes.lg,
      color: c.text,
    },
    scrollContent: {
      paddingHorizontal: SPACING.md,
      paddingBottom: 40,
    },
    titleRow: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 8,
      marginTop: SPACING.xs,
    },
    kicker: {
      fontFamily: FONTS.bodyMedium,
      fontSize: FONTS.sizes.xs,
      color: c.primaryLight,
      textTransform: 'uppercase',
      letterSpacing: 0.5,
    },
    bigTitle: {
      fontFamily: FONTS.headingBold,
      fontSize: FONTS.sizes.xxl,
      color: c.text,
      marginTop: 6,
    },
    heroValue: {
      fontFamily: FONTS.bodyBold,
      fontSize: 34,
      color: c.text,
      marginTop: SPACING.sm,
    },
    prevLine: {
      fontFamily: FONTS.body,
      fontSize: FONTS.sizes.sm,
      color: c.textSecondary,
      marginTop: 4,
    },
    dateLine: {
      fontFamily: FONTS.body,
      fontSize: FONTS.sizes.sm,
      color: c.textMuted,
      marginTop: 4,
    },
    statsRow: {
      flexDirection: 'row',
      gap: SPACING.sm,
      marginTop: SPACING.md,
    },
    statBox: {
      flex: 1,
      backgroundColor: c.surface,
      borderWidth: 1,
      borderColor: c.border,
      borderRadius: 16,
      paddingVertical: 12,
      alignItems: 'center',
    },
    statValue: {
      fontFamily: FONTS.bodyBold,
      fontSize: FONTS.sizes.xl,
      color: c.text,
    },
    statLabel: {
      fontFamily: FONTS.body,
      fontSize: FONTS.sizes.xs,
      color: c.textMuted,
      marginTop: 2,
    },
    sectionLabel: {
      fontFamily: FONTS.bodyBold,
      fontSize: FONTS.sizes.xs,
      letterSpacing: 1,
      textTransform: 'uppercase',
      color: c.textMuted,
      marginTop: SPACING.lg,
      marginBottom: SPACING.sm,
    },
    exerciseBlock: {
      backgroundColor: c.surface,
      borderWidth: 1,
      borderColor: c.border,
      borderRadius: 16,
      padding: 12,
      marginBottom: SPACING.sm,
    },
    exerciseName: {
      fontFamily: FONTS.bodySemiBold,
      fontSize: FONTS.sizes.md,
      color: c.text,
      marginBottom: 4,
    },
    setRow: {
      flexDirection: 'row',
      justifyContent: 'space-between',
      paddingVertical: 3,
    },
    setIndex: {
      fontFamily: FONTS.body,
      fontSize: FONTS.sizes.sm,
      color: c.textMuted,
    },
    setValue: {
      fontFamily: FONTS.bodyMedium,
      fontSize: FONTS.sizes.sm,
      color: c.text,
    },
    reportHeaderRow: {
      flexDirection: 'row',
      justifyContent: 'space-between',
      alignItems: 'center',
    },
    reportDeltaRow: {
      flexDirection: 'row',
      flexWrap: 'wrap',
      gap: 6,
      marginTop: 6,
    },
    deltaPill: {
      fontFamily: FONTS.bodyMedium,
      fontSize: FONTS.sizes.xs,
      paddingHorizontal: 9,
      paddingVertical: 3,
      borderRadius: 999,
      overflow: 'hidden',
    },
    deltaPillGood: {
      color: c.success,
      backgroundColor: c.successTint,
    },
    deltaPillLow: {
      color: c.warning,
      backgroundColor: c.warningTint,
    },
    prRow: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 10,
      backgroundColor: c.primaryTint,
      borderWidth: 1,
      borderColor: c.primaryTintStrong,
      borderRadius: 14,
      paddingHorizontal: 12,
      paddingVertical: 10,
      marginBottom: SPACING.xs,
    },
    prName: {
      flex: 1,
      fontFamily: FONTS.bodyMedium,
      fontSize: FONTS.sizes.sm,
      color: c.text,
    },
    prValue: {
      fontFamily: FONTS.bodyBold,
      fontSize: FONTS.sizes.sm,
      color: c.primaryLight,
    },
  });

export default CardDetailScreen;
