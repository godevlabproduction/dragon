/**
 * CoachCard ('coach') · compact banner introducing the trainer, taps
 * through to CoachStory (bio/achievements/quotes). Photo comes from
 * coach_story.hero_photo_url; falls back to an icon circle if none is set
 * yet (e.g. before the coach has uploaded one from the web dashboard).
 */

import React from 'react';
import { View, Text, StyleSheet, TouchableOpacity, Image } from 'react-native';
import { useNavigation } from '@react-navigation/native';
import { ChevronRight, Dumbbell } from 'lucide-react-native';
import { useCoachStory } from '../../../hooks/useCoachStory';
import { FONTS, BORDER_RADIUS, SPACING } from '../../../utils/constants';
import { useTheme } from '../../../theme/ThemeContext';
import type { AppColors } from '../../../theme/palettes';

const COACH_NAME = 'Драган Јованов';

export const CoachCard: React.FC = () => {
  const navigation = useNavigation<any>();
  const { story } = useCoachStory();
  const { colors } = useTheme();
  const styles = React.useMemo(() => makeStyles(colors), [colors]);

  return (
    <TouchableOpacity
      style={styles.card}
      activeOpacity={0.85}
      onPress={() => navigation.navigate('CoachStory')}
    >
      {story?.hero_photo_url ? (
        <Image source={{ uri: story.hero_photo_url }} style={styles.photo} />
      ) : (
        <View style={styles.photoFallback}>
          <Dumbbell size={20} color={colors.primary} />
        </View>
      )}
      <View style={styles.textBlock}>
        <Text style={styles.name} numberOfLines={1}>{COACH_NAME}</Text>
        <Text style={styles.caption} numberOfLines={1}>Твојот тренер · допри за повеќе</Text>
      </View>
      <ChevronRight size={20} color={colors.textMuted} />
    </TouchableOpacity>
  );
};

const makeStyles = (c: AppColors) => StyleSheet.create({
  card: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: c.surface,
    borderRadius: BORDER_RADIUS.xxl,
    borderWidth: 1,
    borderColor: c.border,
    padding: SPACING.md,
  },
  photo: {
    width: 44,
    height: 44,
    borderRadius: 22,
    backgroundColor: c.surfaceHigh,
  },
  photoFallback: {
    width: 44,
    height: 44,
    borderRadius: 22,
    backgroundColor: c.primaryTint,
    borderWidth: 1,
    borderColor: c.primaryTintBorder,
    alignItems: 'center',
    justifyContent: 'center',
  },
  textBlock: {
    flex: 1,
    marginLeft: SPACING.sm,
  },
  name: {
    fontSize: FONTS.sizes.md,
    fontFamily: FONTS.heading,
    color: c.text,
  },
  caption: {
    fontSize: FONTS.sizes.xs,
    fontFamily: FONTS.body,
    color: c.textMuted,
    marginTop: 2,
  },
});
