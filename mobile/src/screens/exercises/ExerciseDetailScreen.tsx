/**
 * ExerciseDetailScreen
 *
 * Full detail view: video/image hero, favorite toggle (local-only, AsyncStorage),
 * difficulty/muscle badges, and numbered performance instructions.
 *
 * Note: the design's floating "Додади во денешен план" FAB is intentionally
 * omitted · plans are trainer-managed, there is nothing for a user-facing
 * "add to plan" action to do here.
 */

import React, { useEffect, useMemo, useState } from 'react';
import { View, Text, StyleSheet, TouchableOpacity, ScrollView, Platform } from 'react-native';
import { Image } from 'expo-image';
import { SafeAreaView } from 'react-native-safe-area-context';
import { ChevronLeft, Maximize2, TrendingUp, Dumbbell, Share2 } from 'lucide-react-native';

// react-native-youtube-iframe pulls in a webview dependency that breaks web
// bundles · load it only on native. Web falls back to the thumbnail hero.
// try/catch so a missing/broken module degrades to the thumbnail instead of
// crashing the release bundle at import time.
let YoutubeIframe: any = null;
if (Platform.OS !== 'web') {
  try {
    YoutubeIframe = require('react-native-youtube-iframe').default ?? null;
  } catch {
    YoutubeIframe = null;
  }
}
import { useVideoPlayer, VideoView } from 'expo-video';
import { useNavigation, useRoute, RouteProp } from '@react-navigation/native';
import { supabase } from '../../services/supabase';
import { useAuthContext } from '../../contexts/AuthContext';
import { useExercises } from '../../hooks/useExercises';
import { useExerciseHistory, usePrs } from '../../hooks/useExerciseHistory';
import { LoadingSpinner } from '../../components/common';
import { TrendLineChart } from '../../components/ui';
import { ImageViewerModal } from '../../components/chat/ImageViewerModal';
import { FONTS, SPACING, YOUTUBE_REGEX } from '../../utils/constants';
import { useTheme } from '../../theme/ThemeContext';
import type { AppColors } from '../../theme/palettes';
import { extractYouTubeID } from '../../utils/validators';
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

/** Plain set weight for compact lines like "60×8" · comma decimal, no unit. */
const formatSetWeight = (kg: number): string => {
  const rounded = Math.round(kg * 10) / 10;
  return Number.isInteger(rounded) ? String(rounded) : rounded.toFixed(1).replace('.', ',');
};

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

/**
 * Direct MP4 playback (Cloudflare R2-hosted exercise videos).
 * Behaves like a demo GIF: autoplays muted in a loop, letterboxed so the whole
 * movement is visible without fullscreen.
 */
const R2VideoPlayer: React.FC<{ uri: string }> = ({ uri }) => {
  const { colors } = useTheme();
  const styles = React.useMemo(() => makeStyles(colors), [colors]);
  const player = useVideoPlayer(uri, p => {
    p.loop = true;
    p.muted = true;
    p.play();
  });

  return (
    <VideoView
      player={player}
      style={styles.videoWrapper}
      contentFit="contain"
      nativeControls={false}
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
  const { user, profile } = useAuthContext();
  const { history, best, loading: historyLoading } = useExerciseHistory(exerciseId);
  const { prs } = usePrs();
  const [lastSets, setLastSets] = useState<{ weight_kg: number; reps: number }[] | null>(null);
  const [viewerVisible, setViewerVisible] = useState(false);
  // Defaults to the account's gender · the manual toggle stays as an override.
  const [videoGender, setVideoGender] = useState<'male' | 'female'>(
    profile?.gender === 'male' ? 'male' : 'female'
  );

  const exercise = exercises.find(e => e.id === exerciseId);
  const pr = useMemo(() => prs.find(p => p.exercise_id === exerciseId) ?? null, [prs, exerciseId]);

  // Last-session sets: newest completed log of the signed-in user that
  // contains this exercise. Two-step (own logs → log exercises) because
  // supabase can't order parent rows by a joined column reliably.
  useEffect(() => {
    let cancelled = false;
    (async () => {
      if (!user) return;
      try {
        const { data: logRows, error: logsError } = await supabase
          .from('workout_logs')
          .select('id')
          .eq('user_id', user.id)
          .not('completed_at', 'is', null)
          .order('completed_at', { ascending: false })
          .limit(50);
        if (logsError) throw logsError;

        const logIds = (logRows ?? []).map(row => row.id);
        if (logIds.length === 0) {
          if (!cancelled) setLastSets(null);
          return;
        }

        const { data: exerciseRows, error: exercisesError } = await supabase
          .from('workout_log_exercises')
          .select('workout_log_id, sets_completed')
          .eq('exercise_id', exerciseId)
          .in('workout_log_id', logIds);
        if (exercisesError) throw exercisesError;

        const rowsByLog = new Map((exerciseRows ?? []).map((r: any) => [r.workout_log_id, r]));
        const latest: any = logIds.map(id => rowsByLog.get(id)).find(Boolean);
        const sets = latest && Array.isArray(latest.sets_completed) ? latest.sets_completed : [];
        if (!cancelled) setLastSets(sets.length > 0 ? sets : null);
      } catch {
        if (!cancelled) setLastSets(null);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [exerciseId, user?.id]);

  const youtubeId = useMemo(() => {
    if (!exercise?.youtube_url || !YOUTUBE_REGEX.test(exercise.youtube_url)) return null;
    return extractYouTubeID(exercise.youtube_url);
  }, [exercise?.youtube_url]);

  // Dedicated steps column wins; legacy exercises fall back to splitting the
  // free-text description. When steps exist, description_mk is a short intro.
  const steps = useMemo(() => {
    if (exercise?.instructions_mk) {
      const lines = exercise.instructions_mk
        .split(/\r?\n+/)
        .map(line => line.trim())
        .filter(Boolean);
      if (lines.length > 0) return lines;
    }
    return splitIntoSteps(exercise?.description_mk ?? null);
  }, [exercise?.instructions_mk, exercise?.description_mk]);
  const intro = exercise?.instructions_mk ? exercise?.description_mk : null;

  const maleUri = exercise?.video_url_male ?? null;
  const femaleUri = exercise?.video_url_female ?? null;
  const hasBothGenders = Boolean(maleUri && femaleUri);
  const activeVideoUri =
    (videoGender === 'male' ? maleUri : femaleUri) ?? exercise?.video_url ?? null;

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
    (navigation as any).navigate('ShareCard', { card });
  };

  return (
    <View style={styles.root}>
      <AmbientBackground />
      <SafeAreaView style={styles.safe}>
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
            {activeVideoUri ? (
              <R2VideoPlayer key={activeVideoUri} uri={activeVideoUri} />
            ) : youtubeId && YoutubeIframe ? (
              <View style={styles.videoWrapper}>
                <YoutubeIframe height={VIDEO_HEIGHT} videoId={youtubeId} play={false} />
              </View>
            ) : exercise.thumbnail_url ? (
              <TouchableOpacity
                style={styles.heroImage}
                activeOpacity={0.9}
                onPress={() => setViewerVisible(true)}
                accessibilityRole="imagebutton"
                accessibilityLabel="Отвори на цел екран"
              >
                <Image source={{ uri: exercise.thumbnail_url }} style={styles.heroImage} />
              </TouchableOpacity>
            ) : (
              <View style={[styles.heroImage, styles.heroPlaceholder]}>
                <Dumbbell size={40} color={colors.textMuted} />
              </View>
            )}

            {!youtubeId && !activeVideoUri && exercise.thumbnail_url && (
              <View pointerEvents="none" style={styles.expandBadge}>
                <Maximize2 size={16} color="#fff" />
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

          </View>

          <View style={styles.content}>
            {hasBothGenders && (
              <View style={styles.genderRow}>
                {([
                  { key: 'male', label: 'Маж' },
                  { key: 'female', label: 'Жена' },
                ] as const).map(opt => (
                  <TouchableOpacity
                    key={opt.key}
                    style={[styles.genderChip, videoGender === opt.key && styles.genderChipActive]}
                    onPress={() => setVideoGender(opt.key)}
                    activeOpacity={0.7}
                    accessibilityRole="button"
                    accessibilityState={{ selected: videoGender === opt.key }}
                  >
                    <Text
                      style={[
                        styles.genderChipText,
                        videoGender === opt.key && styles.genderChipTextActive,
                      ]}
                    >
                      {opt.label}
                    </Text>
                  </TouchableOpacity>
                ))}
              </View>
            )}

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

            {intro ? <Text style={styles.introText}>{intro}</Text> : null}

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

            {user && !historyLoading && (
              <View style={styles.progressCard}>
                <View style={styles.progressHeader}>
                  <Text style={styles.progressTitle}>Твој напредок</Text>
                  {best && (
                    <TouchableOpacity
                      onPress={handleSharePr}
                      hitSlop={8}
                      accessibilityLabel="Сподели рекорд"
                    >
                      <Share2 size={18} color={colors.primary} />
                    </TouchableOpacity>
                  )}
                </View>
                {history.length === 0 ? (
                  <Text style={styles.progressEmpty}>Сè уште нема запишани сетови.</Text>
                ) : (
                  <>
                    {history.length >= 2 && (
                      <TrendLineChart
                        points={history.map(h => ({ date: h.logged_at, value: h.top_weight_kg }))}
                        unit="кг"
                      />
                    )}
                    {(pr || best) && (
                      <Text style={styles.progressBest}>
                        Рекорд: {formatSetWeight(pr ? pr.best_weight_kg : best!.top_weight_kg)} кг ×{' '}
                        {pr ? pr.best_reps : best!.top_reps}
                      </Text>
                    )}
                    {lastSets && (
                      <Text style={styles.progressLast}>
                        Последен пат:{' '}
                        {lastSets
                          .map(s => `${formatSetWeight(s.weight_kg || 0)}×${s.reps || 0}`)
                          .join(', ')}
                      </Text>
                    )}
                  </>
                )}
              </View>
            )}
          </View>
        </ScrollView>
      )}
      {exercise?.thumbnail_url && (
        <ImageViewerModal
          uri={exercise.thumbnail_url}
          visible={viewerVisible}
          onClose={() => setViewerVisible(false)}
        />
      )}
      </SafeAreaView>
    </View>
  );
};

const makeStyles = (c: AppColors) => StyleSheet.create({
  root: {
    flex: 1,
    backgroundColor: c.background,
  },
  safe: {
    flex: 1,
    backgroundColor: 'transparent',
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
  expandBadge: {
    position: 'absolute',
    top: SPACING.md,
    right: SPACING.md,
    width: 32,
    height: 32,
    borderRadius: 9999,
    backgroundColor: 'rgba(0,0,0,0.5)',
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
  content: {
    padding: SPACING.md,
  },
  genderRow: {
    flexDirection: 'row',
    gap: SPACING.sm,
    marginBottom: SPACING.md,
  },
  genderChip: {
    paddingHorizontal: SPACING.md,
    paddingVertical: SPACING.sm,
    borderRadius: 9999,
    backgroundColor: c.surfaceHigh,
    borderWidth: 1,
    borderColor: c.border,
  },
  genderChipActive: {
    backgroundColor: c.primaryTint,
    borderColor: c.primaryTintBorder,
  },
  genderChipText: {
    fontFamily: FONTS.bodySemiBold,
    fontSize: FONTS.sizes.sm,
    color: c.textSecondary,
  },
  genderChipTextActive: {
    color: c.primary,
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
  introText: {
    fontFamily: FONTS.body,
    fontSize: FONTS.sizes.md,
    lineHeight: 24,
    color: c.textSecondary,
    marginBottom: SPACING.lg,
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
  progressLast: {
    fontFamily: FONTS.body,
    fontSize: FONTS.sizes.sm,
    color: c.textMuted,
    marginTop: SPACING.xs,
  },
  progressEmpty: {
    fontFamily: FONTS.body,
    fontSize: FONTS.sizes.sm,
    color: c.textMuted,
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
