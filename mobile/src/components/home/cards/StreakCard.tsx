/**
 * StreakCard ('streak') · current weekly training streak plus the user's
 * level (from XP) with a small progress bar toward the next level.
 * Taps through to Achievements.
 */

import React from 'react';
import { View, Text, StyleSheet, TouchableOpacity } from 'react-native';
import { useNavigation } from '@react-navigation/native';
import { Flame } from 'lucide-react-native';
import { useGamification } from '../../../hooks/useGamification';
import { useFocusRefetch } from '../../../hooks/useFocusRefetch';
import { levelForXp } from '../../../utils/gamification';
import { FONTS, BORDER_RADIUS, SPACING } from '../../../utils/constants';
import { formatNumberMK } from '../../../utils/formatters';
import { useTheme } from '../../../theme/ThemeContext';
import type { AppColors } from '../../../theme/palettes';

export const StreakCard: React.FC = () => {
  const navigation = useNavigation<any>();
  const { stats, refetch } = useGamification();
  const { colors } = useTheme();
  const styles = React.useMemo(() => makeStyles(colors), [colors]);

  // XP/streak changes after a workout must show up when Home refocuses.
  useFocusRefetch(refetch, 5_000);

  const streak = stats?.current_streak_weeks ?? 0;
  const level = levelForXp(stats?.xp ?? 0);

  return (
    <TouchableOpacity
      style={styles.card}
      activeOpacity={0.85}
      onPress={() => navigation.navigate('Achievements')}
    >
      <View style={styles.topRow}>
        <View style={styles.streakBlock}>
          <View style={styles.streakValueRow}>
            <Flame size={22} color={colors.primary} />
            <Text style={styles.streakValue} numberOfLines={1} adjustsFontSizeToFit>
              {formatNumberMK(streak)}
            </Text>
          </View>
          <Text style={styles.caption}>{streak === 1 ? 'недела по ред' : 'недели по ред'}</Text>
        </View>

        <View style={styles.levelBlock}>
          <Text style={styles.levelLabel}>НИВО {level.level}</Text>
          <Text style={styles.levelTitle} numberOfLines={1} adjustsFontSizeToFit>
            {level.title}
          </Text>
        </View>
      </View>

      <View style={styles.xpTrack}>
        <View style={[styles.xpFill, { width: `${Math.round(level.progress * 100)}%` }]} />
      </View>
      <Text style={styles.xpCaption}>
        {level.ceiling != null
          ? `${formatNumberMK(level.xp)} / ${formatNumberMK(level.ceiling)} XP`
          : `${formatNumberMK(level.xp)} XP`}
      </Text>
    </TouchableOpacity>
  );
};

const makeStyles = (c: AppColors) => StyleSheet.create({
  card: {
    backgroundColor: c.surface,
    borderRadius: BORDER_RADIUS.xxl,
    borderWidth: 1,
    borderColor: c.border,
    padding: SPACING.md,
  },
  topRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'flex-start',
  },
  streakBlock: {
    flexShrink: 1,
  },
  streakValueRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: SPACING.sm,
  },
  streakValue: {
    fontSize: FONTS.sizes.display,
    fontFamily: FONTS.headingBold,
    color: c.text,
    letterSpacing: -0.5,
  },
  caption: {
    fontSize: FONTS.sizes.sm,
    fontFamily: FONTS.body,
    color: c.textMuted,
    marginTop: SPACING.xs,
  },
  levelBlock: {
    alignItems: 'flex-end',
    flexShrink: 1,
    marginLeft: SPACING.sm,
  },
  levelLabel: {
    fontSize: FONTS.sizes.xs,
    fontFamily: FONTS.bodyBold,
    color: c.primary,
    letterSpacing: 1,
  },
  levelTitle: {
    fontSize: FONTS.sizes.lg,
    fontFamily: FONTS.heading,
    color: c.text,
    marginTop: 2,
  },
  xpTrack: {
    height: 6,
    borderRadius: BORDER_RADIUS.sm,
    backgroundColor: c.surfaceHigh,
    overflow: 'hidden',
    marginTop: SPACING.md,
  },
  xpFill: {
    height: '100%',
    borderRadius: BORDER_RADIUS.sm,
    backgroundColor: c.primary,
  },
  xpCaption: {
    fontSize: FONTS.sizes.xs,
    fontFamily: FONTS.body,
    color: c.textMuted,
    marginTop: 6,
  },
});
