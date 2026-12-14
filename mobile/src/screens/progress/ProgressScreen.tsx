/**
 * ProgressScreen
 *
 * Stitch-styled progress tracker: lifetime stats, weight trend chart and
 * progress photo gallery, all backed by real workout/progress data.
 */

import React, { useMemo, useState } from 'react';
import {
  View,
  Text,
  StyleSheet,
  FlatList,
  TouchableOpacity,
  Dimensions,
  Alert,
  ActivityIndicator,
  RefreshControl,
} from 'react-native';
import { Image } from 'expo-image';
import { useNavigation } from '@react-navigation/native';
import { LineChart } from 'react-native-chart-kit';
import { Dumbbell, ListChecks, TrendingDown, TrendingUp, ImagePlus, Trophy, Flame, ChevronRight, Share2, History } from 'lucide-react-native';
import { parseISO, subMonths } from 'date-fns';
import { ScreenContainer, ScreenErrorBoundary } from '../../components/ui';
import { Skeleton, useToast } from '../../components/common';
import { MeasurementsCard } from '../../components/progress/MeasurementsCard';
import { ShareCard } from '../../types/cards';
import { useAuthContext } from '../../contexts/AuthContext';
import { useGamification } from '../../hooks/useGamification';
import { levelForXp } from '../../utils/gamification';
import { useProgress } from '../../hooks/useProgress';
import { useWorkoutStats } from '../../hooks/useWorkoutStats';
import { useProgressPhotos, photoSource } from '../../hooks/useProgressPhotos';
import { usePrs } from '../../hooks/useExerciseHistory';
import { useFocusRefetch } from '../../hooks/useFocusRefetch';
import { useInitialLoading, useLoadedOnce } from '../../hooks/useInitialLoading';
import type { PrRecord } from '../../types/database';
import { FONTS, SPACING, PHOTO_TYPE_LABELS_MK, DAYS_OF_WEEK_MK } from '../../utils/constants';
import { formatDateMK, formatKgMK, formatNumberMK } from '../../utils/formatters';
import { useTheme } from '../../theme/ThemeContext';
import type { AppColors } from '../../theme/palettes';

const CHART_WIDTH = Dimensions.get('window').width - SPACING.lg * 2 - SPACING.md * 2;

const ProgressContent: React.FC = () => {
  const navigation = useNavigation<any>();
  const { colors } = useTheme();
  const styles = useMemo(() => makeStyles(colors), [colors]);
  const toast = useToast();
  const { stats: gamification, refetch: refetchGamification } = useGamification();
  const { profile } = useAuthContext();
  const { entries, latestEntry, loading, error, refetch } = useProgress();
  const {
    stats,
    loading: statsLoading,
    error: statsError,
    refetch: refetchStats,
  } = useWorkoutStats();
  const {
    photos,
    loading: photosLoading,
    uploading,
    addPhoto,
    refetch: refetchPhotos,
  } = useProgressPhotos();
  const { prs, loading: prsLoading, refetch: refetchPrs } = usePrs();
  const [addingPhoto, setAddingPhoto] = useState(false);
  const [refreshing, setRefreshing] = useState(false);

  // Weight, photos and workouts are all added on other screens, each with its
  // own copy of the data, so everything here reloads on return to this tab.
  const refetchAll = React.useCallback(async () => {
    const [entriesOk, statsOk] = await Promise.all([
      refetch(),
      refetchStats(),
      refetchGamification(),
      refetchPhotos(),
      refetchPrs(),
    ]);
    return entriesOk && statsOk;
  }, [refetch, refetchStats, refetchGamification, refetchPhotos, refetchPrs]);
  useFocusRefetch(refetchAll, 5_000);

  const handlePullRefresh = React.useCallback(async () => {
    setRefreshing(true);
    try {
      if (!(await refetchAll())) {
        toast.error('Не успеа освежувањето. Проверете ја интернет врската.');
      }
    } finally {
      setRefreshing(false);
    }
  }, [refetchAll, toast]);

  // A failed refresh keeps what is already on screen · the full-screen error
  // is only for when there is nothing to show.
  const loadedOnce = useLoadedOnce(loading || statsLoading, Boolean(error || statsError));
  const combinedError = loadedOnce ? null : error || statsError || null;
  const initialLoading = !loadedOnce && (loading || statsLoading);
  const photosInitialLoading = useInitialLoading(photosLoading);
  const prsInitialLoading = useInitialLoading(prsLoading);

  const chartConfig = useMemo(
    () => ({
      backgroundGradientFrom: 'transparent',
      backgroundGradientFromOpacity: 0,
      backgroundGradientTo: 'transparent',
      backgroundGradientToOpacity: 0,
      decimalPlaces: 1,
      color: (opacity = 1) => `rgba(56, 189, 248, ${opacity})`,
      labelColor: () => colors.textMuted,
      propsForDots: { r: '4', strokeWidth: '2', stroke: colors.primary },
      propsForBackgroundLines: { stroke: colors.border },
    }),
    [colors]
  );


  // Compact preview only shows the last 3 months · the full range selector
  // lives in WeightDetailScreen now.
  const rangeEntries = useMemo(() => {
    const validEntries = entries.filter(entry => typeof entry.weight_kg === 'number');
    const cutoff = subMonths(new Date(), 3);
    return validEntries.filter(entry => parseISO(entry.date) >= cutoff);
  }, [entries]);

  const chartEntries = useMemo(() => {
    // chart needs oldest-first
    return [...rangeEntries].reverse();
  }, [rangeEntries]);

  const chartWeights = useMemo(() => chartEntries.map(entry => entry.weight_kg), [chartEntries]);

  const weightDelta = useMemo(() => {
    if (rangeEntries.length < 2) return null;
    return rangeEntries[0].weight_kg - rangeEntries[rangeEntries.length - 1].weight_kg;
  }, [rangeEntries]);

  const handleShareWeight = () => {
    if (!latestEntry || entries.length === 0) return;
    const latestW = latestEntry.weight_kg;
    const firstW = entries[entries.length - 1].weight_kg; // entries are date-desc in useProgress
    const card: ShareCard = {
      type: 'weight',
      v: 1,
      weight_kg: latestW,
      delta_kg: entries.length > 1 ? Number((latestW - firstW).toFixed(1)) : null,
      period_label: 'од почеток',
    };
    navigation.navigate('ShareCard', { card });
  };

  const sortedPrs = useMemo(
    () =>
      [...prs].sort(
        (a, b) => new Date(b.achieved_at).getTime() - new Date(a.achieved_at).getTime()
      ),
    [prs]
  );

  const handleSharePr = (pr: PrRecord) => {
    const card: ShareCard = {
      type: 'pr',
      v: 1,
      exercise_name: pr.exercise_name,
      weight_kg: pr.best_weight_kg,
      reps: pr.best_reps,
      date: pr.achieved_at,
      prev_weight_kg: null,
    };
    navigation.navigate('ShareCard', { card });
  };

  const handleAddPhoto = async () => {
    setAddingPhoto(true);
    const result = await addPhoto('front');
    setAddingPhoto(false);
    if (!result.success && result.error) {
      Alert.alert('Грешка', result.error);
    }
  };

  const renderPhotoItem = React.useCallback(
    ({ item: photo }: { item: (typeof photos)[number] }) => (
      <View style={styles.photoCard}>
        <Image source={photoSource(photo)} style={styles.photoImage} recyclingKey={photo.id} />
        <View style={styles.photoOverlay} />
        <View style={styles.photoLabelWrap}>
          <Text style={styles.photoLabel}>
            {PHOTO_TYPE_LABELS_MK[photo.photo_type] || photo.photo_type}
          </Text>
          <Text style={styles.photoDate}>{formatDateMK(photo.taken_at)}</Text>
        </View>
      </View>
    ),
    [styles]
  );

  // Initial load mirrors the real layout (header, bento, chart, PR card)
  // with skeleton blocks instead of a full-screen spinner.
  if (initialLoading && !combinedError) {
    return (
      <ScreenContainer withHeader>
        <View style={styles.headerSection}>
          <Skeleton width={170} height={30} />
          <Skeleton width={230} height={13} style={{ marginTop: SPACING.sm }} />
        </View>
        <View style={styles.bentoGrid}>
          <Skeleton height={110} radius={12} style={{ flex: 1 }} />
          <Skeleton height={110} radius={12} style={{ flex: 1 }} />
        </View>
        <Skeleton height={280} radius={12} style={{ marginBottom: SPACING.md }} />
        <Skeleton height={150} radius={12} style={{ marginBottom: SPACING.md }} />
      </ScreenContainer>
    );
  }

  return (
    <ScreenContainer error={combinedError} onRetry={refetchAll} withHeader
      refreshControl={<RefreshControl refreshing={refreshing} onRefresh={handlePullRefresh} tintColor={colors.primary} />}
    >
      <View style={styles.headerSection}>
        <Text style={styles.title}>Напредок</Text>
        <Text style={styles.subtitle}>Следи ја својата трансформација низ времето.</Text>
      </View>

      <View style={styles.bentoGrid}>
        <View style={styles.bentoCard}>
          <Dumbbell size={22} color={colors.primary} />
          <Text style={styles.bentoLabel}>ВКУПНО ТРЕНИНЗИ</Text>
          <Text style={styles.bentoValue} numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.55}>{formatNumberMK(stats?.sessions ?? 0)}</Text>
        </View>
        <View style={styles.bentoCard}>
          <ListChecks size={22} color={colors.primary} />
          <Text style={styles.bentoLabel}>ЗАВРШЕНИ СЕТОВИ</Text>
          <Text style={styles.bentoValue} numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.55}>{formatNumberMK(stats?.totalSets ?? 0)}</Text>
        </View>
      </View>

      <TouchableOpacity
        style={styles.historyRow}
        activeOpacity={0.85}
        onPress={() => (navigation as any).navigate('WorkoutHistory')}
        accessibilityRole="button"
        accessibilityLabel="Историја на тренинзи"
      >
        <View style={styles.historyIcon}>
          <History size={18} color={colors.primary} />
        </View>
        <Text style={styles.historyText}>Историја на тренинзи</Text>
        <ChevronRight size={18} color={colors.textMuted} />
      </TouchableOpacity>

      {gamification && (
        <TouchableOpacity
          style={styles.gamificationBanner}
          activeOpacity={0.85}
          onPress={() => (navigation as any).navigate('Achievements')}
        >
          <View style={styles.gamificationLevel}>
            <Trophy size={18} color={colors.primaryLight} />
          </View>
          <View style={styles.gamificationText}>
            <Text style={styles.gamificationTitle}>
              Ниво {levelForXp(gamification.xp).level} · {levelForXp(gamification.xp).title}
            </Text>
            <Text style={styles.gamificationSub}>
              {formatNumberMK(gamification.xp)} XP  ·  достигнувања и значки
            </Text>
          </View>
          {gamification.current_streak_weeks > 0 && (
            <View style={styles.gamificationStreak}>
              <Flame size={14} color={colors.primary} fill={colors.primary} />
              <Text style={styles.gamificationStreakText}>{gamification.current_streak_weeks}</Text>
            </View>
          )}
          <ChevronRight size={18} color={colors.textMuted} />
        </TouchableOpacity>
      )}

      <TouchableOpacity
        style={styles.chartCard}
        onPress={() => navigation.navigate('WeightDetail')}
        activeOpacity={0.85}
        accessibilityRole="button"
        accessibilityLabel="Отвори детали за тежина"
      >
        <View style={styles.chartHeader}>
          <View style={styles.chartTitleTouchable}>
            <View style={styles.chartTitleRow}>
              <Text style={styles.chartTitle}>Тежина</Text>
              <ChevronRight size={16} color={colors.textMuted} />
            </View>
            <Text style={styles.chartSubtitle}>Последни мерења</Text>
            {profile?.weekly_weighin_daily ? (
              <Text style={styles.weighinReminder}>Потсетник: секој ден</Text>
            ) : profile?.weekly_weighin_day ? (
              <Text style={styles.weighinReminder}>
                Потсетник: {DAYS_OF_WEEK_MK[profile.weekly_weighin_day - 1]}
              </Text>
            ) : null}
          </View>
          <View style={styles.chartHeaderRight}>
            <View style={styles.chartValueRow}>
              {entries.length > 0 && (
                <TouchableOpacity
                  onPress={handleShareWeight}
                  hitSlop={8}
                  style={styles.shareIconButton}
                  accessibilityLabel="Сподели тежина"
                >
                  <Share2 size={16} color={colors.primary} />
                </TouchableOpacity>
              )}
              <Text style={styles.chartValue}>
                {latestEntry ? formatKgMK(latestEntry.weight_kg) : '--'}
              </Text>
            </View>
            {weightDelta !== null && (
              <View style={styles.deltaRow}>
                {weightDelta < 0 ? (
                  <TrendingDown size={14} color={colors.success} />
                ) : (
                  <TrendingUp size={14} color={colors.error} />
                )}
                <Text
                  style={[
                    styles.deltaText,
                    { color: weightDelta < 0 ? colors.success : colors.error },
                  ]}
                >
                  {`${weightDelta >= 0 ? '+' : ''}${weightDelta.toFixed(1).replace('.', ',')} кг`}
                </Text>
              </View>
            )}
          </View>
        </View>

        {chartWeights.length >= 1 ? (
          <LineChart
            data={{ labels: chartWeights.map(() => ''), datasets: [{ data: chartWeights, color: () => colors.primary, strokeWidth: 2.5 }] }}
            width={CHART_WIDTH}
            height={100}
            chartConfig={chartConfig}
            bezier
            withDots={false}
            withShadow={false}
            withInnerLines={false}
            withOuterLines={false}
            withVerticalLabels={false}
            withHorizontalLabels={false}
            style={styles.chart}
          />
        ) : (
          <View style={styles.chartEmpty}>
            <Text style={styles.chartEmptyText}>
              {latestEntry ? 'Нема мерења во овој период.' : 'Допри за да внесеш прво мерење на тежина.'}
            </Text>
          </View>
        )}
      </TouchableOpacity>

      <MeasurementsCard />

      <View style={styles.prCard}>
        <View style={styles.prHeaderRow}>
          <Text style={styles.prTitle}>Рекорди</Text>
          <TouchableOpacity
            style={styles.historyLink}
            onPress={() => (navigation as any).navigate('WorkoutHistory')}
            hitSlop={8}
            accessibilityRole="button"
            accessibilityLabel="Историја на тренинзи"
          >
            <Text style={styles.historyLinkText}>Историја</Text>
            <ChevronRight size={16} color={colors.primaryLight} />
          </TouchableOpacity>
        </View>

        {prsInitialLoading ? (
          <ActivityIndicator size="small" color={colors.primary} style={styles.prLoading} />
        ) : sortedPrs.length === 0 ? (
          <View style={styles.prEmpty}>
            <Text style={styles.prEmptyText}>
              Заврши тренинзи со тежини за да добиеш рекорди.
            </Text>
          </View>
        ) : (
          sortedPrs.map(pr => (
            <View key={pr.exercise_id} style={styles.prRow}>
              <View style={styles.prRowLeft}>
                <Text style={styles.prExerciseName} numberOfLines={1}>
                  {pr.exercise_name}
                </Text>
                <Text style={styles.prDate}>{formatDateMK(pr.achieved_at)}</Text>
              </View>
              <View style={styles.prRowRight}>
                <Text style={styles.prValue}>
                  {pr.best_weight_kg} кг × {pr.best_reps}
                </Text>
                <TouchableOpacity
                  onPress={() => handleSharePr(pr)}
                  hitSlop={8}
                  style={styles.shareIconButton}
                  accessibilityLabel={`Сподели рекорд ${pr.exercise_name}`}
                >
                  <Share2 size={16} color={colors.primary} />
                </TouchableOpacity>
              </View>
            </View>
          ))
        )}
      </View>

      <View style={styles.photosSection}>
        <View style={styles.photosHeader}>
          <View style={styles.photosTitleRow}>
            <Text style={styles.photosTitle}>Фотографии на напредок</Text>
            <TouchableOpacity
              onPress={() => (navigation as any).navigate('ProgressPhotos')}
              hitSlop={8}
              accessibilityLabel="Види ги сите фотографии"
            >
              <Text style={styles.seeAllLink}>Види ги сите</Text>
            </TouchableOpacity>
          </View>
          <TouchableOpacity
            style={styles.addPhotoButton}
            activeOpacity={0.85}
            onPress={handleAddPhoto}
            disabled={addingPhoto || uploading}
            accessibilityLabel="Додади нова фотографија"
          >
            {addingPhoto || uploading ? (
              <ActivityIndicator size="small" color={colors.onPrimary} />
            ) : (
              <>
                <ImagePlus size={18} color={colors.onPrimary} />
                <Text style={styles.addPhotoText}>Додади нова</Text>
              </>
            )}
          </TouchableOpacity>
        </View>

        {photosInitialLoading ? (
          <ActivityIndicator size="small" color={colors.primary} style={styles.photosLoading} />
        ) : photos.length === 0 ? (
          <View style={styles.photosEmpty}>
            <Text style={styles.photosEmptyText}>Сè уште немате додадено фотографии на напредок.</Text>
          </View>
        ) : (
          <FlatList
            data={photos.slice(0, 12)}
            keyExtractor={p => p.id}
            renderItem={renderPhotoItem}
            horizontal
            showsHorizontalScrollIndicator={false}
            contentContainerStyle={styles.photosRow}
          />
        )}
      </View>

    </ScreenContainer>
  );
};

const ProgressScreen: React.FC = () => (
  <ScreenErrorBoundary>
    <ProgressContent />
  </ScreenErrorBoundary>
);

export default ProgressScreen;

const makeStyles = (c: AppColors) => StyleSheet.create({
  headerSection: {
    marginBottom: 20,
  },
  title: {
    fontFamily: FONTS.headingBold,
    fontSize: FONTS.sizes.display,
    letterSpacing: -0.5,
    color: c.text,
  },
  subtitle: {
    fontSize: FONTS.sizes.sm,
    fontFamily: FONTS.body,
    color: c.textMuted,
    marginTop: 4,
  },
  gamificationBanner: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: c.primaryTint,
    borderWidth: 1,
    borderColor: c.primaryTintBorder,
    borderRadius: 20,
    padding: 14,
    marginBottom: 16,
    gap: 12,
  },
  gamificationLevel: {
    width: 40,
    height: 40,
    borderRadius: 20,
    backgroundColor: c.primaryTint,
    alignItems: 'center',
    justifyContent: 'center',
  },
  gamificationText: {
    flex: 1,
    minWidth: 0,
  },
  gamificationTitle: {
    fontFamily: FONTS.bodySemiBold,
    fontSize: FONTS.sizes.md,
    color: c.text,
  },
  gamificationSub: {
    fontFamily: FONTS.body,
    fontSize: FONTS.sizes.xs,
    color: c.textMuted,
    marginTop: 1,
  },
  gamificationStreak: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
  },
  gamificationStreakText: {
    fontFamily: FONTS.bodyBold,
    fontSize: FONTS.sizes.sm,
    color: c.primaryLight,
  },
  bentoGrid: {
    flexDirection: 'row',
    gap: 12,
    marginBottom: 16,
  },
  bentoCard: {
    flex: 1,
    backgroundColor: c.surfaceHigh,
    borderWidth: 1,
    borderColor: c.border,
    borderRadius: 12,
    padding: 16,
  },
  historyRow: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: c.surfaceHigh,
    borderWidth: 1,
    borderColor: c.border,
    borderRadius: 20,
    padding: 14,
    marginBottom: 16,
    gap: 12,
  },
  historyIcon: {
    width: 40,
    height: 40,
    borderRadius: 20,
    backgroundColor: c.primaryTint,
    alignItems: 'center',
    justifyContent: 'center',
  },
  historyText: {
    flex: 1,
    minWidth: 0,
    fontFamily: FONTS.bodySemiBold,
    fontSize: FONTS.sizes.md,
    color: c.text,
  },
  bentoLabel: {
    fontSize: FONTS.sizes.xs,
    fontFamily: FONTS.bodyBold,
    color: c.textMuted,
    letterSpacing: 0.5,
    marginTop: 8,
  },
  bentoValue: {
    fontSize: FONTS.sizes.stat,
    fontFamily: FONTS.headingBold,
    color: c.primary,
    marginTop: 4,
    letterSpacing: -0.5,
  },
  chartCard: {
    backgroundColor: c.surfaceHigh,
    borderWidth: 1,
    borderColor: c.border,
    borderRadius: 12,
    padding: 16,
    marginBottom: 16,
    overflow: 'hidden',
  },
  chartHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'flex-end',
    marginBottom: 8,
  },
  chartTitleTouchable: {
    flexShrink: 1,
  },
  chartTitleRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  chartTitle: {
    fontSize: FONTS.sizes.lg,
    fontFamily: FONTS.heading,
    color: c.text,
  },
  chartSubtitle: {
    fontSize: FONTS.sizes.xs,
    fontFamily: FONTS.body,
    color: c.textMuted,
    marginTop: 2,
  },
  weighinReminder: {
    fontSize: FONTS.sizes.xs,
    fontFamily: FONTS.bodyMedium,
    color: c.primary,
    marginTop: 2,
  },
  chartHeaderRight: {
    alignItems: 'flex-end',
  },
  chartValueRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  shareIconButton: {
    padding: 2,
  },
  chartValue: {
    fontSize: FONTS.sizes.lg,
    fontFamily: FONTS.heading,
    color: c.primary,
  },
  deltaRow: {
    flexDirection: 'row',
    alignItems: 'center',
    marginTop: 2,
  },
  deltaText: {
    fontSize: FONTS.sizes.xs,
    fontFamily: FONTS.bodyBold,
    marginLeft: 2,
  },
  chart: {
    marginLeft: -16,
    marginTop: 8,
  },
  chartEmpty: {
    height: 100,
    alignItems: 'center',
    justifyContent: 'center',
  },
  chartEmptyText: {
    fontSize: FONTS.sizes.sm,
    fontFamily: FONTS.body,
    color: c.textMuted,
    textAlign: 'center',
  },
  prCard: {
    backgroundColor: c.surfaceHigh,
    borderWidth: 1,
    borderColor: c.border,
    borderRadius: 12,
    padding: 16,
    marginBottom: 16,
  },
  prHeaderRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 10,
  },
  prTitle: {
    fontSize: FONTS.sizes.lg,
    fontFamily: FONTS.heading,
    color: c.text,
  },
  historyLink: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 2,
    minHeight: 32,
  },
  historyLinkText: {
    fontSize: FONTS.sizes.sm,
    fontFamily: FONTS.bodySemiBold,
    color: c.primaryLight,
  },
  prLoading: {
    marginVertical: 12,
  },
  prEmpty: {
    paddingVertical: SPACING.md,
    alignItems: 'center',
  },
  prEmptyText: {
    fontSize: FONTS.sizes.sm,
    fontFamily: FONTS.body,
    color: c.textMuted,
    textAlign: 'center',
  },
  prRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    borderTopWidth: 1,
    borderTopColor: c.border,
    paddingVertical: 12,
  },
  prRowLeft: {
    flexShrink: 1,
    marginRight: SPACING.sm,
  },
  prRowRight: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
  },
  prExerciseName: {
    fontSize: FONTS.sizes.sm,
    fontFamily: FONTS.bodySemiBold,
    color: c.text,
  },
  prDate: {
    fontSize: FONTS.sizes.xs,
    fontFamily: FONTS.body,
    color: c.textMuted,
    marginTop: 2,
  },
  prValue: {
    fontSize: FONTS.sizes.sm,
    fontFamily: FONTS.bodyBold,
    color: c.primary,
  },
  photosSection: {
    marginBottom: 12,
  },
  photosHeader: {
    marginBottom: 16,
  },
  photosTitleRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 10,
  },
  photosTitle: {
    fontSize: FONTS.sizes.lg,
    fontFamily: FONTS.heading,
    color: c.text,
  },
  seeAllLink: {
    fontSize: FONTS.sizes.sm,
    fontFamily: FONTS.bodySemiBold,
    color: c.primaryLight,
  },
  addPhotoButton: {
    flexDirection: 'row',
    alignItems: 'center',
    alignSelf: 'flex-end',
    backgroundColor: c.primary,
    borderRadius: 9999,
    paddingHorizontal: 16,
    paddingVertical: 10,
    minWidth: 90,
    justifyContent: 'center',
  },
  addPhotoText: {
    fontSize: FONTS.sizes.sm,
    fontFamily: FONTS.bodyBold,
    color: c.onPrimary,
    marginLeft: 6,
  },
  photosLoading: {
    marginVertical: 20,
  },
  photosEmpty: {
    borderWidth: 1,
    borderColor: c.border,
    borderRadius: 12,
    padding: 24,
    alignItems: 'center',
  },
  photosEmptyText: {
    fontSize: FONTS.sizes.sm,
    fontFamily: FONTS.body,
    color: c.textMuted,
    textAlign: 'center',
  },
  photosRow: {
    paddingBottom: 4,
  },
  photoCard: {
    width: 160,
    height: 256,
    borderRadius: 12,
    overflow: 'hidden',
    backgroundColor: c.surfaceHigh,
    marginRight: 12,
  },
  photoImage: {
    width: '100%',
    height: '100%',
  },
  photoOverlay: {
    ...StyleSheet.absoluteFillObject,
    top: '50%',
    backgroundColor: c.scrim,
  },
  photoLabelWrap: {
    position: 'absolute',
    left: 12,
    bottom: 12,
  },
  photoLabel: {
    fontSize: FONTS.sizes.xs,
    fontFamily: FONTS.bodyBold,
    color: c.text,
    textTransform: 'uppercase',
    letterSpacing: 0.5,
  },
  photoDate: {
    fontSize: FONTS.sizes.xs,
    fontFamily: FONTS.body,
    color: c.textMuted,
    marginTop: 2,
  },
});
