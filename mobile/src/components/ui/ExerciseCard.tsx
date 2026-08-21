import React from 'react';
import { View, Text, StyleSheet, TouchableOpacity } from 'react-native';
import { Image } from 'expo-image';
import { Lock, Signal, Dumbbell } from 'lucide-react-native';
import { GlassSurface } from './Glass';
import { FONTS } from '../../utils/constants';
import { useTheme } from '../../theme/ThemeContext';
import type { AppColors } from '../../theme/palettes';
import type { Exercise } from '../../types/database';

interface ExerciseCardProps {
  exercise: Exercise;
  locked?: boolean;
  onPress?: () => void;
}

const DIFFICULTY_LABELS: Record<Exercise['difficulty'], string> = {
  beginner: 'ЛЕСНО',
  intermediate: 'СРЕДНО',
  advanced: 'ТЕШКО',
};

// Memoized list item (list-performance-item-memo)
export const ExerciseCard: React.FC<ExerciseCardProps> = React.memo(({ exercise, locked = false, onPress }) => {
  const { colors } = useTheme();
  const styles = React.useMemo(() => makeStyles(colors), [colors]);
  const muscleTag = exercise.muscle_groups?.[0];

  return (
    <TouchableOpacity style={styles.card} activeOpacity={0.85} onPress={onPress}>
      <View style={styles.imageWrapper}>
        {exercise.thumbnail_url ? (
          <Image
            source={{ uri: exercise.thumbnail_url }}
            style={[styles.image, locked && styles.imageLocked]}
            cachePolicy="memory-disk"
            recyclingKey={exercise.id}
          />
        ) : (
          <View style={[styles.image, styles.imagePlaceholder]}>
            <Dumbbell size={26} color={colors.textMuted} />
          </View>
        )}

        {locked && <View style={styles.imageScrim} />}

        {muscleTag && (
          <GlassSurface style={styles.muscleTag} intensity={35}>
            <Text style={styles.muscleTagText} numberOfLines={1}>
              {muscleTag.toUpperCase()}
            </Text>
          </GlassSurface>
        )}

        {locked && (
          <View style={styles.lockOverlay}>
            <View style={styles.lockBadge}>
              <Lock size={18} color={colors.onPrimary} fill={colors.onPrimary} />
            </View>
          </View>
        )}
      </View>

      <View style={[styles.footer, locked && styles.footerLocked]}>
        <Text style={styles.name} numberOfLines={2}>
          {exercise.name_mk}
        </Text>
        <View style={styles.difficultyRow}>
          <Signal size={12} color={colors.textMuted} />
          <Text style={styles.difficultyText} numberOfLines={1}>
            {DIFFICULTY_LABELS[exercise.difficulty]}
          </Text>
        </View>
      </View>
    </TouchableOpacity>
  );
});

ExerciseCard.displayName = 'ExerciseCard';

const makeStyles = (c: AppColors) => StyleSheet.create({
  card: {
    flex: 1,
    backgroundColor: c.surfaceHigh,
    borderRadius: 24,
    borderWidth: 1,
    borderColor: c.border,
    overflow: 'hidden',
  },
  imageWrapper: {
    height: 128,
    width: '100%',
    position: 'relative',
    backgroundColor: c.surface,
  },
  image: {
    width: '100%',
    height: '100%',
  },
  imagePlaceholder: {
    alignItems: 'center',
    justifyContent: 'center',
  },
  imageLocked: {
    opacity: 0.5,
  },
  imageScrim: {
    ...StyleSheet.absoluteFillObject,
    backgroundColor: c.background,
    opacity: 0.25,
  },
  muscleTag: {
    position: 'absolute',
    top: 8,
    left: 8,
    maxWidth: '80%',
    borderRadius: 9999,
    paddingHorizontal: 9,
    paddingVertical: 4,
  },
  muscleTagText: {
    color: c.primaryLight,
    fontFamily: FONTS.bodyBold,
    fontSize: FONTS.sizes.xs,
    letterSpacing: 0.6,
  },
  lockOverlay: {
    ...StyleSheet.absoluteFillObject,
    alignItems: 'center',
    justifyContent: 'center',
  },
  lockBadge: {
    width: 44,
    height: 44,
    borderRadius: 22,
    backgroundColor: c.primary,
    alignItems: 'center',
    justifyContent: 'center',
  },
  footer: {
    minHeight: 72,
    justifyContent: 'space-between',
    padding: 12,
  },
  footerLocked: {
    opacity: 0.5,
  },
  name: {
    fontSize: FONTS.sizes.sm,
    lineHeight: 18,
    fontFamily: FONTS.heading,
    color: c.text,
  },
  difficultyRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    marginTop: 8,
  },
  difficultyText: {
    color: c.textMuted,
    fontFamily: FONTS.bodyBold,
    fontSize: FONTS.sizes.xs,
    letterSpacing: 0.3,
  },
});
