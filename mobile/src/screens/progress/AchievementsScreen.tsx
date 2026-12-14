/**
 * AchievementsScreen · level hero, week streak, badge grid.
 * Route param userId lets it show someone else's stats (share_progress-gated).
 */

import React from 'react';
import { View, Text, StyleSheet, TouchableOpacity, ScrollView } from 'react-native';
import { useNavigation, useRoute, RouteProp } from '@react-navigation/native';
import { ArrowLeft, Flame, Award, Share2 } from 'lucide-react-native';
import { ScreenContainer, ScreenErrorBoundary } from '../../components/ui';
import { Skeleton } from '../../components/common';
import { useGamification } from '../../hooks/useGamification';
import { useAuthContext } from '../../contexts/AuthContext';
import {
  ACHIEVEMENTS,
  isUnlocked,
  levelForXp,
  GamificationStats,
} from '../../utils/gamification';
import { RootStackParamList } from '../../navigation/types';
import { FONTS, SPACING, BORDER_RADIUS } from '../../utils/constants';
import { formatNumberMK } from '../../utils/formatters';
import { useTheme } from '../../theme/ThemeContext';
import type { AppColors } from '../../theme/palettes';
import { GymPhoto, GYM_PHOTOS } from '../../components/ui/GymPhoto';

const formatNum = (n: number) => formatNumberMK(n);

const BadgeTile: React.FC<{
  stats: GamificationStats;
  index: number;
  canShare: boolean;
  onShare: (achievementId: string) => void;
}> = ({ stats, index, canShare, onShare }) => {
  const { colors } = useTheme();
  const styles = React.useMemo(() => makeStyles(colors), [colors]);
  const a = ACHIEVEMENTS[index];
  const unlocked = isUnlocked(a, stats);
  const { current, target } = a.progress(stats);
  const Icon = a.icon;

  return (
    <View style={[styles.badge, unlocked ? styles.badgeUnlocked : styles.badgeLocked]}>
      {unlocked && canShare && (
        <TouchableOpacity
          style={styles.shareButton}
          onPress={() => onShare(a.id)}
          hitSlop={8}
          accessibilityLabel="Сподели достигнување"
        >
          <Share2 size={14} color={colors.primaryLight} />
        </TouchableOpacity>
      )}
      <View style={[styles.badgeIcon, unlocked ? styles.badgeIconUnlocked : styles.badgeIconLocked]}>
        <Icon size={22} color={unlocked ? colors.primaryLight : colors.textMuted} />
      </View>
      <Text style={[styles.badgeTitle, !unlocked && styles.badgeTitleLocked]} numberOfLines={1}>
        {a.title}
      </Text>
      <Text style={styles.badgeDescription} numberOfLines={2}>
        {a.description}
      </Text>
      <Text style={[styles.badgeProgress, unlocked && styles.badgeProgressDone]}>
        {unlocked ? 'Освоено' : `${formatNum(Math.min(current, target))} / ${formatNum(target)}`}
      </Text>
    </View>
  );
};

const AchievementsContent: React.FC = () => {
  const { colors } = useTheme();
  const styles = React.useMemo(() => makeStyles(colors), [colors]);
  const navigation = useNavigation<any>();
  const route = useRoute<RouteProp<RootStackParamList, 'Achievements'>>();
  const userId = route.params?.userId;
  const { user } = useAuthContext();
  const { stats, loading, error, refetch } = useGamification(userId);

  const level = stats ? levelForXp(stats.xp) : null;
  const unlockedCount = stats ? ACHIEVEMENTS.filter(a => isUnlocked(a, stats)).length : 0;
  const canShare = !userId || userId === user?.id;

  // Initial load holds the level/streak/badges layout with skeleton blocks.
  if (loading && !error) {
    return (
      <ScreenContainer scrollable={false} hasDock={false}>
        <View style={styles.headerRow}>
          <TouchableOpacity onPress={() => navigation.goBack()} hitSlop={8} style={styles.backButton}>
            <ArrowLeft size={22} color={colors.text} />
          </TouchableOpacity>
          <Text style={styles.header}>Достигнувања</Text>
        </View>
        <View style={styles.scroll}>
          <Skeleton height={104} radius={BORDER_RADIUS.card} style={{ marginBottom: SPACING.md }} />
          <View style={{ flexDirection: 'row', gap: SPACING.sm, marginBottom: SPACING.md }}>
            <Skeleton height={110} radius={BORDER_RADIUS.card} style={{ flex: 1 }} />
            <Skeleton height={110} radius={BORDER_RADIUS.card} style={{ flex: 1 }} />
          </View>
          <Skeleton width={120} height={18} style={{ marginBottom: SPACING.sm }} />
          <Skeleton height={220} radius={BORDER_RADIUS.card} />
        </View>
      </ScreenContainer>
    );
  }

  return (
    <ScreenContainer error={error} onRetry={refetch} scrollable={false} hasDock={false}>
      <View style={styles.headerRow}>
        <TouchableOpacity onPress={() => navigation.goBack()} hitSlop={8} style={styles.backButton}>
          <ArrowLeft size={22} color={colors.text} />
        </TouchableOpacity>
        <Text style={styles.header}>Достигнувања</Text>
      </View>

      {stats && level && (
        <ScrollView showsVerticalScrollIndicator={false} contentContainerStyle={styles.scroll}>
          <GymPhoto source={GYM_PHOTOS.hall} height={150} style={{ marginBottom: SPACING.md }} />
          {/* Level hero */}
          <View style={styles.levelCard}>
            <View style={styles.levelBadge}>
              <Text style={styles.levelNumber}>{level.level}</Text>
              <Text style={styles.levelCaption}>НИВО</Text>
            </View>
            <View style={styles.levelInfo}>
              <Text style={styles.levelTitle}>{level.title}</Text>
              <Text style={styles.levelXp}>
                {formatNum(level.xp)} XP
                {level.ceiling !== null && `  ·  уште ${formatNum(level.ceiling - level.xp)} до следното ниво`}
              </Text>
              <View style={styles.levelTrack}>
                <View style={[styles.levelFill, { width: `${Math.round(level.progress * 100)}%` }]} />
              </View>
            </View>
          </View>

          {/* Streak */}
          <View style={styles.streakRow}>
            <View style={styles.streakCard}>
              <Flame
                size={26}
                color={stats.current_streak_weeks > 0 ? colors.primary : colors.textMuted}
                fill={stats.current_streak_weeks > 0 ? colors.primary : 'transparent'}
              />
              <Text style={styles.streakValue}>{stats.current_streak_weeks}</Text>
              <Text style={styles.streakLabel}>
                {stats.current_streak_weeks === 1 ? 'недела по ред' : 'недели по ред'}
              </Text>
            </View>
            <View style={styles.streakCard}>
              <Award size={26} color={colors.textSecondary} />
              <Text style={styles.streakValue}>{stats.best_streak_weeks}</Text>
              <Text style={styles.streakLabel}>најдобра серија</Text>
            </View>
          </View>

          {/* Badges */}
          <View style={styles.badgesHeader}>
            <Text style={styles.badgesTitle}>Значки</Text>
            <Text style={styles.badgesCount}>
              {unlockedCount} / {ACHIEVEMENTS.length}
            </Text>
          </View>
          <View style={styles.badgesGrid}>
            {ACHIEVEMENTS.map((a, i) => (
              <BadgeTile
                key={a.id}
                stats={stats}
                index={i}
                canShare={canShare}
                onShare={(achievementId) => navigation.navigate('ShareCard', { card: { type: 'badge', v: 1, badge_id: achievementId } })}
              />
            ))}
          </View>
        </ScrollView>
      )}    </ScreenContainer>
  );
};

const AchievementsScreen: React.FC = () => (
  <ScreenErrorBoundary>
    <AchievementsContent />
  </ScreenErrorBoundary>
);

export default AchievementsScreen;

const makeStyles = (c: AppColors) => StyleSheet.create({
  headerRow: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 20,
    paddingTop: 16,
    paddingBottom: 12,
  },
  backButton: {
    marginRight: 12,
    padding: 2,
  },
  header: {
    fontFamily: FONTS.heading,
    fontSize: FONTS.sizes.xl,
    color: c.text,
  },
  scroll: {
    paddingHorizontal: 20,
    paddingBottom: 40,
  },
  levelCard: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: c.primaryTint,
    borderWidth: 1,
    borderColor: c.primaryTintBorder,
    borderRadius: 24,
    padding: 18,
  },
  levelBadge: {
    width: 72,
    height: 72,
    borderRadius: 36,
    backgroundColor: c.primaryTint,
    borderWidth: 2,
    borderColor: c.primary,
    alignItems: 'center',
    justifyContent: 'center',
  },
  levelNumber: {
    fontFamily: FONTS.headingBold,
    fontSize: FONTS.sizes.display,
    color: c.primaryLight,
    lineHeight: 30,
  },
  levelCaption: {
    fontFamily: FONTS.bodyBold,
    fontSize: 9,
    letterSpacing: 1.5,
    color: c.primaryLight,
    opacity: 0.8,
  },
  levelInfo: {
    flex: 1,
    marginLeft: 16,
  },
  levelTitle: {
    fontFamily: FONTS.headingBold,
    fontSize: FONTS.sizes.xxl,
    color: c.text,
  },
  levelXp: {
    fontFamily: FONTS.body,
    fontSize: FONTS.sizes.xs,
    color: c.textMuted,
    marginTop: 3,
  },
  levelTrack: {
    height: 7,
    borderRadius: 4,
    backgroundColor: c.surfaceHigh,
    marginTop: 10,
    overflow: 'hidden',
  },
  levelFill: {
    height: '100%',
    borderRadius: 4,
    backgroundColor: c.primary,
  },
  streakRow: {
    flexDirection: 'row',
    gap: 12,
    marginTop: 12,
  },
  streakCard: {
    flex: 1,
    backgroundColor: c.surface,
    borderWidth: 1,
    borderColor: c.border,
    borderRadius: 20,
    padding: 16,
    alignItems: 'center',
  },
  streakValue: {
    fontFamily: FONTS.headingBold,
    fontSize: FONTS.sizes.stat,
    color: c.text,
    marginTop: 6,
    letterSpacing: -0.5,
  },
  streakLabel: {
    fontFamily: FONTS.body,
    fontSize: FONTS.sizes.xs,
    color: c.textMuted,
    marginTop: 2,
  },
  badgesHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginTop: 24,
    marginBottom: 12,
  },
  badgesTitle: {
    fontFamily: FONTS.heading,
    fontSize: FONTS.sizes.lg,
    color: c.text,
  },
  badgesCount: {
    fontFamily: FONTS.bodyMedium,
    fontSize: FONTS.sizes.sm,
    color: c.primaryLight,
  },
  badgesGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 10,
  },
  badge: {
    position: 'relative',
    width: '31%',
    flexGrow: 1,
    minWidth: 104,
    maxWidth: '32%',
    borderRadius: 18,
    padding: 12,
    alignItems: 'center',
  },
  shareButton: {
    position: 'absolute',
    top: 8,
    right: 8,
    width: 22,
    height: 22,
    borderRadius: 11,
    backgroundColor: c.primaryTint,
    alignItems: 'center',
    justifyContent: 'center',
  },
  badgeUnlocked: {
    backgroundColor: c.primaryTint,
    borderWidth: 1,
    borderColor: c.primaryTintBorder,
  },
  badgeLocked: {
    backgroundColor: c.surface,
    borderWidth: 1,
    borderColor: c.border,
  },
  badgeIcon: {
    width: 44,
    height: 44,
    borderRadius: 22,
    alignItems: 'center',
    justifyContent: 'center',
  },
  badgeIconUnlocked: {
    backgroundColor: c.primaryTint,
  },
  badgeIconLocked: {
    backgroundColor: c.surface,
  },
  badgeTitle: {
    fontFamily: FONTS.bodySemiBold,
    fontSize: 13,
    color: c.text,
    marginTop: 8,
  },
  badgeTitleLocked: {
    color: c.textSecondary,
    opacity: 0.75,
  },
  badgeDescription: {
    fontFamily: FONTS.body,
    fontSize: FONTS.sizes.xs,
    lineHeight: 14,
    color: c.textSecondary,
    textAlign: 'center',
    marginTop: 3,
    minHeight: 28,
  },
  badgeProgress: {
    fontFamily: FONTS.bodyMedium,
    fontSize: FONTS.sizes.xs,
    color: c.textSecondary,
    marginTop: 4,
  },
  badgeProgressDone: {
    color: c.primaryLight,
  },
});
