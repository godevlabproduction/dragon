/**
 * CoachStoryScreen · the trainer's bio/achievements/quotes, sourced from
 * coach_story (public read, edited from the web dashboard's Settings page).
 *
 * Reachable from BOTH navigators — registered in AuthNavigator (tapped from
 * the pre-login Welcome screen headline) and in the authenticated root
 * stack (Profile menu row, Home banner, Chat header tap) — because it's
 * public content with no session dependency, unlike every other stack
 * screen in this app. Content is entirely DB-driven except the coach's
 * name, which stays hardcoded to match WelcomeScreen's existing headline
 * ("Тренирај со Драган Јованов") — Dragon is single-coach, so there's no
 * scenario where these two need to diverge.
 */

import React from 'react';
import { View, Text, StyleSheet, ScrollView, TouchableOpacity, Image } from 'react-native';
import { useNavigation } from '@react-navigation/native';
import { ArrowLeft, Award, Quote as QuoteIcon } from 'lucide-react-native';
import { ScreenContainer, ScreenErrorBoundary } from '../../components/ui';
import { Skeleton } from '../../components/common';
import { useCoachStory } from '../../hooks/useCoachStory';
import { FONTS, SPACING, BORDER_RADIUS } from '../../utils/constants';
import { useTheme } from '../../theme/ThemeContext';
import type { AppColors } from '../../theme/palettes';

const COACH_NAME = 'Драган Јованов';

const CoachStoryContent: React.FC = () => {
  const navigation = useNavigation();
  const { colors } = useTheme();
  const styles = React.useMemo(() => makeStyles(colors), [colors]);
  const { story, loading, error, refetch } = useCoachStory();

  if (loading) {
    return (
      <ScreenContainer scrollable={false} hasDock={false}>
        <View style={styles.headerRow}>
          <TouchableOpacity onPress={() => navigation.goBack()} hitSlop={8} style={styles.backButton}>
            <ArrowLeft size={22} color={colors.text} />
          </TouchableOpacity>
          <Text style={styles.header}>За тренерот</Text>
        </View>
        <View style={styles.scroll}>
          <Skeleton height={220} radius={BORDER_RADIUS.card} style={{ marginBottom: SPACING.lg }} />
          <Skeleton width={160} height={22} style={{ marginBottom: SPACING.sm }} />
          <Skeleton height={80} radius={BORDER_RADIUS.card} />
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
        <Text style={styles.header}>За тренерот</Text>
      </View>

      <ScrollView showsVerticalScrollIndicator={false} contentContainerStyle={styles.scroll}>
        {story?.hero_photo_url ? (
          <Image source={{ uri: story.hero_photo_url }} style={styles.heroPhoto} resizeMode="cover" />
        ) : null}

        <Text style={styles.name}>{COACH_NAME}</Text>

        {story?.bio ? <Text style={styles.bio}>{story.bio}</Text> : null}

        {story?.achievements && story.achievements.length > 0 && (
          <View style={styles.section}>
            <Text style={styles.sectionTitle}>Достигнувања</Text>
            {story.achievements.map((item, i) => (
              <View key={i} style={styles.achievementRow}>
                <View style={styles.achievementIcon}>
                  <Award size={16} color={colors.primary} />
                </View>
                <Text style={styles.achievementText}>{item}</Text>
              </View>
            ))}
          </View>
        )}

        {story?.quotes && story.quotes.length > 0 && (
          <View style={styles.section}>
            <Text style={styles.sectionTitle}>Цитати</Text>
            {story.quotes.map((quote, i) => (
              <View key={i} style={styles.quoteCard}>
                <QuoteIcon size={18} color={colors.primary} style={{ marginBottom: SPACING.xs }} />
                <Text style={styles.quoteText}>{quote}</Text>
              </View>
            ))}
          </View>
        )}
      </ScrollView>
    </ScreenContainer>
  );
};

const CoachStoryScreen: React.FC = () => (
  <ScreenErrorBoundary>
    <CoachStoryContent />
  </ScreenErrorBoundary>
);

export default CoachStoryScreen;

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
  heroPhoto: {
    width: '100%',
    height: 260,
    borderRadius: BORDER_RADIUS.card,
    marginBottom: SPACING.lg,
    backgroundColor: c.surfaceHigh,
  },
  name: {
    fontFamily: FONTS.heading,
    fontSize: FONTS.sizes.xxl,
    color: c.text,
    marginBottom: SPACING.sm,
  },
  bio: {
    fontFamily: FONTS.body,
    fontSize: FONTS.sizes.md,
    color: c.textSecondary,
    lineHeight: 22,
    marginBottom: SPACING.lg,
  },
  section: {
    marginBottom: SPACING.lg,
  },
  sectionTitle: {
    fontFamily: FONTS.heading,
    fontSize: FONTS.sizes.lg,
    color: c.text,
    marginBottom: SPACING.md,
  },
  achievementRow: {
    flexDirection: 'row',
    alignItems: 'center',
    marginBottom: SPACING.sm,
  },
  achievementIcon: {
    width: 32,
    height: 32,
    borderRadius: 16,
    backgroundColor: c.primaryTint,
    borderWidth: 1,
    borderColor: c.primaryTintBorder,
    alignItems: 'center',
    justifyContent: 'center',
    marginRight: SPACING.sm,
  },
  achievementText: {
    flex: 1,
    fontFamily: FONTS.body,
    fontSize: FONTS.sizes.sm,
    color: c.textSecondary,
  },
  quoteCard: {
    backgroundColor: c.surface,
    borderWidth: 1,
    borderColor: c.border,
    borderRadius: BORDER_RADIUS.card,
    padding: SPACING.md,
    marginBottom: SPACING.sm,
  },
  quoteText: {
    fontFamily: FONTS.body,
    fontSize: FONTS.sizes.md,
    fontStyle: 'italic',
    color: c.text,
    lineHeight: 22,
  },
});
