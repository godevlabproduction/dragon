/**
 * ExerciseDetailScreen
 *
 * Full detail view: video/image hero, favorite toggle (local-only, AsyncStorage),
 * difficulty/muscle badges, and numbered performance instructions.
 *
 * Note: the design's floating "Додади во денешен план" FAB is intentionally
 * omitted — plans are trainer-managed, there is nothing for a user-facing
 * "add to plan" action to do here.
 */

import React, { useEffect, useMemo, useState } from 'react';
import { View, Text, StyleSheet, TouchableOpacity, ScrollView, Platform } from 'react-native';
import { Image } from 'expo-image';
import { SafeAreaView } from 'react-native-safe-area-context';
import { ChevronLeft, Heart, Play, TrendingUp, Dumbbell, Share2 } from 'lucide-react-native';

// react-native-youtube-iframe pulls in a webview dependency that breaks web
// bundles — load it only on native. Web falls back to the thumbnail hero.
const YoutubeIframe =
  Platform.OS === 'web' ? null : require('react-native-youtube-iframe').default;
import { useVideoPlayer, VideoView } from 'expo-video';
import { useNavigation, useRoute, RouteProp } from '@react-navigation/native';
import { useExercises } from '../../hooks/useExercises';
import { useExerciseHistory } from '../../hooks/useExerciseHistory';
import { LoadingSpinner } from '../../components/common';
import { TrendLineChart } from '../../components/ui';
import { ShareSheet } from '../../components/social/ShareSheet';
import { FONTS, SPACING, YOUTUBE_REGEX } from '../../utils/constants';
import { useTheme } from '../../theme/ThemeContext';
import type { AppColors } from '../../theme/palettes';
import { formatDateMK } from '../../utils/formatters';
import { extractYouTubeID } from '../../utils/validators';
import { getFavoriteExerciseIds, toggleFavoriteExercise } from '../../utils/storage';
import type { Exercise } from '../../types/database';
import type { ShareCard } from '../../types/cards';
import { RootStackParamList } from '../../navigation/types';
import { AmbientBackground } from '../../components/ui/Glass';

type ExerciseDetailRouteProp = RouteProp<RootStackParamList, 'ExerciseDetail'>;

const DIFFICULTY_LABELS_MK: Record<Exercise['difficulty'], string> = {
  beginner: 'Почетник',
  intermediate: 'Среден',
  advanced: 'Напреден',
};

const VIDEO_HEIGHT = 220;

/**
 * Splits the exercise's Macedonian description into numbered steps.
 * The schema only carries a single `description_mk` free-text field (no
 * dedicated instructions column), so steps are derived by splitting on
 * newlines when present, falling back to sentence boundaries.
 */
const splitIntoSteps = (description: string | null): string[] => {
  if (!description) return [];

  const byLine = description
    .split(/\r?\n+/)
    .map(line => line.trim())
    .filter(Boolean);

  if (byLine.length > 1) {
    return byLine.map(line => line.replace(/^\d+[.)]\s*/, ''));
  }

  const bySentence = description
    .split(/(?<=[.!?])\s+/)
    .map(sentence => sentence.trim())
    .filter(Boolean);

  return bySentence.length > 0 ? bySentence : [description.trim()];
};

/** Direct MP4 playback (Cloudflare R2-hosted exercise videos). */
const R2VideoPlayer: React.FC<{ uri: string }> = ({ uri }) => {
  const { colors } = useTheme();
  const styles = React.useMemo(() => makeStyles(colors), [colors]);
  const player = useVideoPlayer(uri, p => {
    p.loop = true;
  });

  return (
    <VideoView
      player={player}
      style={styles.videoWrapper}
      contentFit="cover"
      nativeControls
    />
  );
};

const ExerciseDetailScreen: React.FC = () => {
  const navigation = useNavigation();
  const { colors } = useTheme();
  const styles = React.useMemo(() => makeStyles(colors), [colors]);
  const route = useRoute<ExerciseDetailRouteProp>();
  const { exerciseId } = route.params;
  const { exercises, loading } = useExercises();
  const [isFavorite, setIsFavorite] = useState(false);
  const { history, best, loading: historyLoading } = useExerciseHistory(exerciseId);
  const [shareCard, setShareCard] = useState<ShareCard | null>(null);
  const [shareVisible, setShareVisible] = useState(false);

  const exercise = exercises.find(e => e.id === exerciseId);

  useEffect(() => {
    let mounted = true;
    getFavoriteExerciseIds().then(ids => {
      if (mounted) setIsFavorite(ids.includes(exerciseId));
    });
    return () => {
      mounted = false;
    };
  }, [exerciseId]);

  const handleToggleFavorite = async () => {
    setIsFavorite(prev => !prev);
    const updated = await toggleFavoriteExercise(exerciseId);
    setIsFavorite(updated.includes(exerciseId));
  };

  const youtubeId = useMemo(() => {
    if (!exercise?.youtube_url || !YOUTUBE_REGEX.test(exercise.youtube_url)) return null;
    return extractYouTubeID(exercise.youtube_url);
  }, [exercise?.youtube_url]);

  const steps = useMemo(() => splitIntoSteps(exercise?.description_mk ?? null), [exercise?.description_mk]);

  const handleSharePr = () => {
    if (!exercise || !best) return;
    const card: ShareCard = {
      type: 'pr',
      v: 1,
      exercise_name: exercise.name_mk,
      weight_kg: best.top_weight_kg,
      reps: best.top_reps,
      date: best.logged_at,
      prev_weight_kg: null,
    };
    setShareCard(card);
    setShareVisible(true);
  };

  return (
    <SafeAreaView style={styles.safe}>
      <AmbientBackground />
      {loading ? (
        <LoadingSpinner fullScreen text="Вчитување..." />
      ) : !exercise ? (
        <View style={styles.notFound}>
          <TouchableOpacity onPress={() => navigation.goBack()} style={styles.backButtonInline} activeOpacity={0.7}>
            <ChevronLeft color={colors.text} size={24} />
          </TouchableOpacity>
          <Text style={styles.notFoundText}>Вежбата не е пронајдена.</Text>
        </View>
      ) : (
        <ScrollView showsVerticalScrollIndicator={false} contentContainerStyle={styles.scrollContent}>
          <View style={styles.hero}>
            {exercise.video_url ? (
              <R2VideoPlayer uri={exercise.video_url} />
            ) : youtubeId && YoutubeIframe ? (
              <View style={styles.videoWrapper}>
                <YoutubeIframe height={VIDEO_HEIGHT} videoId={youtubeId} play={false} />
              </View>
            ) : exercise.thumbnail_url ? (
              <Image source={{ uri: exercise.thumbnail_url }} style={styles.heroImage} />
            ) : (
              <View style={[styles.heroImage, styles.heroPlaceholder]}>
                <Dumbbell size={40} color={colors.textMuted} />
              </View>
            )}

            {!youtubeId && !exercise.video_url && exercise.thumbnail_url && (
              <View pointerEvents="none" style={styles.playBadge}>
                <Play size={28} color={colors.onPrimary} fill={colors.onPrimary} />
              </View>
            )}

            <TouchableOpacity
              onPress={() => navigation.goBack()}
              style={styles.backOverlay}
              activeOpacity={0.7}
              accessibilityRole="button"
              accessibilityLabel="Назад"
            >
              <ChevronLeft color={colors.text} size={24} />
            </TouchableOpacity>

            <TouchableOpacity
              onPress={handleToggleFavorite}
              style={styles.favoriteBadge}
              activeOpacity={0.8}
              accessibilityRole="button"
            >
              <Heart
                size={16}
                color={colors.primary}
                fill={isFavorite ? colors.primary : 'transparent'}
              />
              <Text style={styles.favoriteText}>
                {isFavorite ? 'Отстрани од омилени' : 'Додади во омилени'}
              </Text>
            </TouchableOpacity>
          </View>

          <View style={styles.content}>
            <Text style={styles.name}>{exercise.name_mk}</Text>

            <View style={styles.badgeRow}>
              <View style={styles.badge}>
                <TrendingUp size={14} color={colors.primary} />
                <Text style={styles.badgeText}>
                  НИВО: {DIFFICULTY_LABELS_MK[exercise.difficulty].toUpperCase()}
                </Text>
              </View>
              {exercise.muscle_groups.length > 0 && (
                <View style={styles.badge}>
                  <Dumbbell size={14} color={colors.primary} />
                  <Text style={styles.badgeText}>
                    МУСКУЛИ: {exercise.muscle_groups.join(', ').toUpperCase()}
                  </Text>
                </View>
              )}
            </View>

            <View style={styles.section}>
              <Text style={styles.sectionTitle}>Инструкции за изведба</Text>
              {steps.length > 0 ? (
                steps.map((step, index) => (
                  <View key={index} style={styles.stepRow}>
                    <View style={styles.stepNumber}>
                      <Text style={styles.stepNumberText}>{index + 1}</Text>
                    </View>
                    <Text style={styles.stepText}>{step}</Text>
                  </View>
                ))
              ) : (
                <Text style={styles.stepText}>Нема достапен опис за оваа вежба.</Text>
              )}
            </View>

            {!historyLoading && history.length > 0 && best && (
              <View style={styles.progressCard}>
                <View style={styles.progressHeader}>
                  <Text style={styles.progressTitle}>Твој прогрес</Text>
                  <TouchableOpacity
                    onPress={handleSharePr}
                    hitSlop={8}
                    accessibilityLabel="Сподели рекорд"
                  >
                    <Share2 size={18} color={colors.primary} />
                  </TouchableOpacity>
                </View>
                <TrendLineChart
                  points={history.map(h => ({ date: h.logged_at, value: h.top_weight_kg }))}
                  unit="кг"
                />
                <Text style={styles.progressBest}>
                  Најдобро: {best.top_weight_kg} кг × {best.top_reps} ({formatDateMK(best.logged_at)})
                </Text>
              </View>
            )}
          </View>
        </ScrollView>
      )}

      <ShareSheet visible={shareVisible} card={shareCard} onClose={() => setShareVisible(false)} />
    </SafeAreaView>
  );
};

const makeStyles = (c: AppColors) => StyleSheet.create({
  safe: {
    flex: 1,
    backgroundColor: c.background,
  },
  scrollContent: {
    paddingBottom: SPACING.xl,
  },
  hero: {
    width: '100%',
    height: VIDEO_HEIGHT,
    backgroundColor: c.surface,
    position: 'relative',
  },
  videoWrapper: {
    width: '100%',
    height: VIDEO_HEIGHT,
  },
  heroImage: {
    width: '100%',
    height: '100%',
  },
  heroPlaceholder: {
    alignItems: 'center',
    justifyContent: 'center',
  },
  playBadge: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    bottom: 0,
    alignItems: 'center',
    justifyContent: 'center',
  },
  backOverlay: {
    position: 'absolute',
    top: SPACING.md,
    left: SPACING.md,
    width: 40,
    height: 40,
    borderRadius: 9999,
    backgroundColor: 'rgba(0,0,0,0.5)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  favoriteBadge: {
    position: 'absolute',
    bottom: SPACING.md,
    right: SPACING.md,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    backgroundColor: c.surface,
    borderWidth: 1,
    borderColor: c.border,
    borderRadius: 9999,
    paddingHorizontal: SPACING.md,
    paddingVertical: SPACING.sm,
  },
  favoriteText: {
    fontFamily: FONTS.bodyBold,
    fontSize: FONTS.sizes.xs,
    color: c.text,
  },
  content: {
    padding: SPACING.md,
  },
  name: {
    fontFamily: FONTS.heading,
    fontSize: FONTS.sizes.xxl,
    color: c.primary,
    marginBottom: SPACING.sm,
  },
  badgeRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: SPACING.sm,
    marginBottom: SPACING.lg,
  },
  badge: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    backgroundColor: c.surfaceHigh,
    borderRadius: 12,
    paddingHorizontal: 12,
    paddingVertical: 6,
  },
  badgeText: {
    fontFamily: FONTS.bodyBold,
    fontSize: FONTS.sizes.xs,
    letterSpacing: 0.5,
    color: c.text,
  },
  section: {
    marginBottom: SPACING.lg,
  },
  sectionTitle: {
    fontFamily: FONTS.headingMedium,
    fontSize: FONTS.sizes.xl,
    color: c.text,
    marginBottom: SPACING.md,
  },
  stepRow: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: SPACING.sm,
    marginBottom: SPACING.md,
  },
  stepNumber: {
    width: 24,
    height: 24,
    borderRadius: 9999,
    backgroundColor: c.primary,
    alignItems: 'center',
    justifyContent: 'center',
  },
  stepNumberText: {
    fontFamily: FONTS.bodyBold,
    fontSize: FONTS.sizes.xs,
    color: c.onPrimary,
  },
  stepText: {
    flex: 1,
    fontFamily: FONTS.body,
    fontSize: FONTS.sizes.md,
    lineHeight: 24,
    color: c.textSecondary,
  },
  progressCard: {
    backgroundColor: c.surfaceHigh,
    borderWidth: 1,
    borderColor: c.border,
    borderRadius: 12,
    padding: SPACING.md,
  },
  progressHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: SPACING.sm,
  },
  progressTitle: {
    fontFamily: FONTS.headingMedium,
    fontSize: FONTS.sizes.lg,
    color: c.text,
  },
  progressBest: {
    fontFamily: FONTS.bodySemiBold,
    fontSize: FONTS.sizes.sm,
    color: c.textSecondary,
    marginTop: SPACING.sm,
  },
  notFound: {
    flex: 1,
    padding: SPACING.md,
  },
  backButtonInline: {
    width: 32,
    height: 32,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: SPACING.md,
  },
  notFoundText: {
    fontFamily: FONTS.body,
    fontSize: FONTS.sizes.md,
    color: c.textMuted,
    textAlign: 'center',
    marginTop: SPACING.xl,
  },
});

export default ExerciseDetailScreen;
