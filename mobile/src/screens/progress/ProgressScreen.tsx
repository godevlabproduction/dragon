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
  ScrollView,
  TouchableOpacity,
  Dimensions,
  Alert,
  ActivityIndicator,
  Modal,
  KeyboardAvoidingView,
  Platform,
} from 'react-native';
import { Image } from 'expo-image';
import { useNavigation } from '@react-navigation/native';
import { LineChart } from 'react-native-chart-kit';
import { Dumbbell, Weight, TrendingDown, TrendingUp, ImagePlus, Trophy, Flame, ChevronRight, Share2 } from 'lucide-react-native';
import { parseISO, format, subMonths } from 'date-fns';
import { mk } from 'date-fns/locale';
import { ScreenContainer, ScreenErrorBoundary } from '../../components/ui';
import { GlassSheet } from '../../components/ui/Glass';
import { Button, Input, ErrorMessage } from '../../components/common';
import { MeasurementsCard } from '../../components/progress/MeasurementsCard';
import { ShareSheet } from '../../components/social/ShareSheet';
import { ShareCard } from '../../types/cards';
import { useSubscriptionContext } from '../../contexts/SubscriptionContext';
import { useGamification } from '../../hooks/useGamification';
import { levelForXp } from '../../utils/gamification';
import { useProgress } from '../../hooks/useProgress';
import { useWorkoutStats } from '../../hooks/useWorkoutStats';
import { useProgressPhotos } from '../../hooks/useProgressPhotos';
import { usePrs } from '../../hooks/useExerciseHistory';
import type { PrRecord } from '../../types/database';
import { FONTS, SPACING, BORDER_RADIUS, PHOTO_TYPE_LABELS_MK } from '../../utils/constants';
import { formatDateMK } from '../../utils/formatters';
import { useTheme } from '../../theme/ThemeContext';
import type { AppColors } from '../../theme/palettes';

type RangeKey = '1M' | '3M' | '6M' | 'ALL';

const RANGE_OPTIONS: { key: RangeKey; label: string }[] = [
  { key: '1M', label: '1М' },
  { key: '3M', label: '3М' },
  { key: '6M', label: '6М' },
  { key: 'ALL', label: 'СЀ' },
];

const formatWeightMK = (kg: number): string => `${kg.toFixed(1).replace('.', ',')} кг`;

const SCREEN_WIDTH = Dimensions.get('window').width;
const CHART_WIDTH = SCREEN_WIDTH - 40 - 32; // screen padding + card padding

const makeChartConfig = (c: AppColors) => ({
  backgroundColor: 'transparent',
  backgroundGradientFrom: c.surface,
  backgroundGradientTo: c.surface,
  backgroundGradientFromOpacity: 0,
  backgroundGradientToOpacity: 0,
  decimalPlaces: 1,
  color: (opacity = 1) => `rgba(56, 189, 248, ${opacity})`,
  labelColor: (opacity = 1) => `rgba(163, 174, 189, ${opacity})`,
  propsForDots: { r: '0' },
  propsForBackgroundLines: {
    stroke: c.surface,
    strokeDasharray: '',
  },
});

const ProgressContent: React.FC = () => {
  const { colors } = useTheme();
  const styles = React.useMemo(() => makeStyles(colors), [colors]);
  const chartConfig = React.useMemo(() => makeChartConfig(colors), [colors]);
  const navigation = useNavigation();
  const { stats: gamification } = useGamification();
  const { isPremium } = useSubscriptionContext();
  const { entries, latestEntry, loading, error, addEntry, refetch } = useProgress();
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
  } = useProgressPhotos();
  const { prs, loading: prsLoading } = usePrs();

  const [addingPhoto, setAddingPhoto] = useState(false);
  const [weightModalVisible, setWeightModalVisible] = useState(false);
  const [weightInput, setWeightInput] = useState('');
  const [weightFormError, setWeightFormError] = useState<string | null>(null);
  const [savingWeight, setSavingWeight] = useState(false);
  const [selectedRange, setSelectedRange] = useState<RangeKey>('3M');
  const [selectedPoint, setSelectedPoint] = useState<{ weight: number; date: string } | null>(null);
  const [weightShareCard, setWeightShareCard] = useState<ShareCard | null>(null);
  const [weightShareVisible, setWeightShareVisible] = useState(false);
  const [prShareCard, setPrShareCard] = useState<ShareCard | null>(null);
  const [prShareVisible, setPrShareVisible] = useState(false);

  const combinedLoading = loading || statsLoading;
  const combinedError = error || statsError || null;

  const handleRetry = () => {
    refetch();
    refetchStats();
  };

  // entries are ordered newest-first; filter by the selected time range
  const rangeEntries = useMemo(() => {
    const validEntries = entries.filter(entry => typeof entry.weight_kg === 'number');
    if (selectedRange === 'ALL') return validEntries;

    const months = selectedRange === '1M' ? 1 : selectedRange === '3M' ? 3 : 6;
    const cutoff = subMonths(new Date(), months);
    return validEntries.filter(entry => parseISO(entry.date) >= cutoff);
  }, [entries, selectedRange]);

  const chartEntries = useMemo(() => {
    // chart needs oldest-first
    return [...rangeEntries].reverse();
  }, [rangeEntries]);

  const chartWeights = useMemo(() => chartEntries.map(entry => entry.weight_kg), [chartEntries]);

  const weightDelta = useMemo(() => {
    if (rangeEntries.length < 2) return null;
    return rangeEntries[0].weight_kg - rangeEntries[rangeEntries.length - 1].weight_kg;
  }, [rangeEntries]);

  const handleSelectRange = (key: RangeKey) => {
    setSelectedRange(key);
    setSelectedPoint(null);
  };

  const handleDataPointClick = (data: { index: number; value: number }) => {
    const entry = chartEntries[data.index];
    if (!entry) return;
    setSelectedPoint({ weight: data.value, date: entry.date });
  };

  const handleOpenWeightModal = () => {
    setWeightInput('');
    setWeightFormError(null);
    setWeightModalVisible(true);
  };

  const handleCloseWeightModal = () => {
    setWeightModalVisible(false);
    setWeightInput('');
    setWeightFormError(null);
  };

  const handleSaveWeight = async () => {
    const normalized = weightInput.trim().replace(',', '.');
    const weightNumber = Number(normalized);

    if (!normalized || !Number.isFinite(weightNumber) || weightNumber <= 0) {
      setWeightFormError('Внесете важечка тежина.');
      return;
    }

    setWeightFormError(null);
    setSavingWeight(true);
    const result = await addEntry(weightNumber);
    setSavingWeight(false);

    if (result.success) {
      handleCloseWeightModal();
    } else {
      setWeightFormError(result.error ?? 'Неуспешно зачувување.');
    }
  };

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
    setWeightShareCard(card);
    setWeightShareVisible(true);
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
    setPrShareCard(card);
    setPrShareVisible(true);
  };

  const handleAddPhoto = async () => {
    if (!isPremium) {
      // progress_photos INSERT is gated by a premium-only RLS policy — show a
      // friendly prompt instead of surfacing the raw Postgres error.
      Alert.alert('Премиум функција', 'Фотографиите за напредок се достапни со Premium.', [
        { text: 'Откажи', style: 'cancel' },
        { text: 'Види понуда', onPress: () => navigation.navigate('Upgrade' as never) },
      ]);
      return;
    }

    setAddingPhoto(true);
    const result = await addPhoto('front');
    setAddingPhoto(false);
    if (!result.success && result.error) {
      Alert.alert('Грешка', result.error);
    }
  };

  return (
    <ScreenContainer loading={combinedLoading} error={combinedError} onRetry={handleRetry} withHeader>
      <View style={styles.headerSection}>
        <Text style={styles.title}>Напредок</Text>
        <Text style={styles.subtitle}>Следи ја својата трансформација низ времето.</Text>
      </View>

      <View style={styles.bentoGrid}>
        <View style={styles.bentoCard}>
          <Dumbbell size={22} color={colors.primary} />
          <Text style={styles.bentoLabel}>ВКУПНО ТРЕНИНЗИ</Text>
          <Text style={styles.bentoValue} numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.55}>{(stats?.sessions ?? 0).toLocaleString('mk-MK')}</Text>
        </View>
        <View style={styles.bentoCard}>
          <Weight size={22} color={colors.primary} />
          <Text style={styles.bentoLabel}>ПОДИГНАТИ КГ</Text>
          <Text style={styles.bentoValue} numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.55}>{(stats?.totalWeightKg ?? 0).toLocaleString('mk-MK')}</Text>
        </View>
      </View>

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
              Ниво {levelForXp(gamification.xp).level} — {levelForXp(gamification.xp).title}
            </Text>
            <Text style={styles.gamificationSub}>
              {gamification.xp.toLocaleString('mk-MK')} XP  ·  достигнувања и значки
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

      <View style={styles.chartCard}>
        <View style={styles.chartHeader}>
          <View>
            <Text style={styles.chartTitle}>Тежина</Text>
            <Text style={styles.chartSubtitle}>Последни мерења</Text>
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
                {latestEntry ? formatWeightMK(latestEntry.weight_kg) : '--'}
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

        <View style={styles.rangeRow}>
          {RANGE_OPTIONS.map(option => {
            const isSelected = option.key === selectedRange;
            return (
              <TouchableOpacity
                key={option.key}
                style={[styles.rangePill, isSelected && styles.rangePillSelected]}
                onPress={() => handleSelectRange(option.key)}
                activeOpacity={0.8}
              >
                <Text style={[styles.rangePillText, isSelected && styles.rangePillTextSelected]}>
                  {option.label}
                </Text>
              </TouchableOpacity>
            );
          })}
        </View>

        <Button
          title="+ Додади мерење"
          onPress={handleOpenWeightModal}
          variant="outline"
          style={styles.addWeightButton}
          textStyle={styles.addWeightButtonText}
        />

        {chartWeights.length >= 2 ? (
          <>
            <LineChart
              data={{ labels: chartWeights.map(() => ''), datasets: [{ data: chartWeights, color: () => colors.primary, strokeWidth: 2.5 }] }}
              width={CHART_WIDTH}
              height={140}
              chartConfig={chartConfig}
              bezier
              withDots={false}
              withShadow={false}
              withInnerLines
              withOuterLines={false}
              withVerticalLabels={false}
              withHorizontalLabels={false}
              onDataPointClick={handleDataPointClick}
              style={styles.chart}
            />
            {selectedPoint && (
              <View style={styles.selectedPointPill}>
                <Text style={styles.selectedPointText}>
                  {`${formatWeightMK(selectedPoint.weight)} • ${format(parseISO(selectedPoint.date), 'd MMMM', { locale: mk })}`}
                </Text>
              </View>
            )}
          </>
        ) : (
          <View style={styles.chartEmpty}>
            <Text style={styles.chartEmptyText}>Внесете барем 2 мерења на тежина за преглед на графикот.</Text>
          </View>
        )}
      </View>

      <MeasurementsCard />

      <View style={styles.prCard}>
        <Text style={styles.prTitle}>Рекорди</Text>

        {prsLoading ? (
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

        {photosLoading ? (
          <ActivityIndicator size="small" color={colors.primary} style={styles.photosLoading} />
        ) : photos.length === 0 ? (
          <View style={styles.photosEmpty}>
            <Text style={styles.photosEmptyText}>Сè уште немате додадено фотографии на напредок.</Text>
          </View>
        ) : (
          <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.photosRow}>
            {photos.slice(0, 12).map(photo => (
              <View key={photo.id} style={styles.photoCard}>
                <Image source={{ uri: photo.photo_url }} style={styles.photoImage} />
                <View style={styles.photoOverlay} />
                <View style={styles.photoLabelWrap}>
                  <Text style={styles.photoLabel}>
                    {PHOTO_TYPE_LABELS_MK[photo.photo_type] || photo.photo_type}
                  </Text>
                  <Text style={styles.photoDate}>{formatDateMK(photo.taken_at)}</Text>
                </View>
              </View>
            ))}
          </ScrollView>
        )}
      </View>

      <Modal
        visible={weightModalVisible}
        animationType="slide"
        transparent
        onRequestClose={handleCloseWeightModal}
      >
        <KeyboardAvoidingView
          style={styles.modalOverlay}
          behavior={Platform.OS === 'ios' ? 'padding' : undefined}
        >
          <GlassSheet style={styles.modalContent}>
            <Text style={styles.modalTitle}>Додади мерење</Text>
            <Input
              label="Тежина (кг)"
              required
              value={weightInput}
              onChangeText={setWeightInput}
              placeholder="пр. 72.5"
              keyboardType="decimal-pad"
            />

            {weightFormError && <ErrorMessage message={weightFormError} />}

            <Button
              title="Зачувај"
              onPress={handleSaveWeight}
              variant="primary"
              fullWidth
              loading={savingWeight}
            />
            <Button
              title="Откажи"
              onPress={handleCloseWeightModal}
              variant="outline"
              fullWidth
              style={styles.cancelButton}
            />
          </GlassSheet>
        </KeyboardAvoidingView>
      </Modal>

      <ShareSheet
        visible={weightShareVisible}
        card={weightShareCard}
        onClose={() => setWeightShareVisible(false)}
      />

      <ShareSheet
        visible={prShareVisible}
        card={prShareCard}
        onClose={() => setPrShareVisible(false)}
      />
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
    fontSize: 26,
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
    backgroundColor: 'rgba(56,189,248,0.10)',
    borderWidth: 1,
    borderColor: 'rgba(56,189,248,0.30)',
    borderRadius: 20,
    padding: 14,
    marginBottom: 16,
    gap: 12,
  },
  gamificationLevel: {
    width: 40,
    height: 40,
    borderRadius: 20,
    backgroundColor: 'rgba(56,189,248,0.16)',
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
    marginBottom: 16,
  },
  bentoCard: {
    flex: 1,
    backgroundColor: c.surfaceHigh,
    borderWidth: 1,
    borderColor: c.border,
    borderRadius: 12,
    padding: 16,
    marginRight: 12,
  },
  bentoLabel: {
    fontSize: FONTS.sizes.xs,
    fontFamily: FONTS.bodyBold,
    color: c.textMuted,
    letterSpacing: 0.5,
    marginTop: 8,
  },
  bentoValue: {
    fontSize: 30,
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
  rangeRow: {
    flexDirection: 'row',
    marginTop: 4,
  },
  rangePill: {
    paddingHorizontal: SPACING.sm,
    paddingVertical: 6,
    borderRadius: BORDER_RADIUS.full,
    backgroundColor: c.surfaceHigh,
    marginRight: 8,
  },
  rangePillSelected: {
    backgroundColor: 'rgba(56,189,248,0.18)',
    borderWidth: 1,
    borderColor: 'rgba(56,189,248,0.40)',
  },
  rangePillText: {
    fontSize: FONTS.sizes.xs,
    fontFamily: FONTS.bodyBold,
    color: c.textSecondary,
  },
  rangePillTextSelected: {
    color: c.primaryLight,
  },
  chart: {
    marginLeft: -16,
    marginTop: 8,
  },
  selectedPointPill: {
    alignSelf: 'center',
    backgroundColor: c.surfaceHigh,
    borderRadius: BORDER_RADIUS.full,
    paddingHorizontal: SPACING.md,
    paddingVertical: 6,
    marginTop: -4,
    marginBottom: 4,
  },
  selectedPointText: {
    fontSize: FONTS.sizes.xs,
    fontFamily: FONTS.bodyBold,
    color: c.primary,
  },
  chartEmpty: {
    height: 140,
    alignItems: 'center',
    justifyContent: 'center',
  },
  chartEmptyText: {
    fontSize: FONTS.sizes.sm,
    fontFamily: FONTS.body,
    color: c.textMuted,
    textAlign: 'center',
  },
  addWeightButton: {
    alignSelf: 'flex-start',
    minHeight: 0,
    paddingVertical: SPACING.xs,
    paddingHorizontal: SPACING.md,
    marginTop: 4,
    borderRadius: BORDER_RADIUS.full,
  },
  addWeightButtonText: {
    fontSize: FONTS.sizes.sm,
  },
  modalOverlay: {
    flex: 1,
    justifyContent: 'flex-end',
    backgroundColor: 'rgba(0,0,0,0.6)',
  },
  modalContent: {
    padding: SPACING.lg,
  },
  modalTitle: {
    fontFamily: FONTS.heading,
    fontSize: FONTS.sizes.lg,
    color: c.text,
    marginBottom: SPACING.md,
  },
  cancelButton: {
    marginTop: SPACING.sm,
  },
  prCard: {
    backgroundColor: c.surfaceHigh,
    borderWidth: 1,
    borderColor: c.border,
    borderRadius: 12,
    padding: 16,
    marginBottom: 16,
  },
  prTitle: {
    fontSize: FONTS.sizes.lg,
    fontFamily: FONTS.heading,
    color: c.text,
    marginBottom: 10,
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
    backgroundColor: 'rgba(0,0,0,0.55)',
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
