/**
 * ProgressPhotosScreen — full photo history: monthly grid, type filters,
 * side-by-side compare with share, add (own view only), long-press delete.
 *
 * Route param `userId` lets a trainer view a client's photos (read-only —
 * add/delete are hidden, and the weight-at-date caption in compare view is
 * only shown for the signed-in user's own photos since `useProgress` only
 * ever returns the caller's own entries).
 */

import React, { useEffect, useMemo, useState } from 'react';
import {
  View,
  Text,
  StyleSheet,
  TouchableOpacity,
  ScrollView,
  Dimensions,
  ActivityIndicator,
  Modal,
  Alert,
} from 'react-native';
import { Image } from 'expo-image';
import { useNavigation, useRoute, RouteProp } from '@react-navigation/native';
import { ArrowLeft, ImagePlus, Share2, X } from 'lucide-react-native';
import { parseISO } from 'date-fns';
import { ScreenContainer, ScreenErrorBoundary, ChipTabs } from '../../components/ui';
import { GlassSheet } from '../../components/ui/Glass';
import { ShareSheet } from '../../components/social/ShareSheet';
import { ShareCard } from '../../types/cards';
import { useProgressPhotos } from '../../hooks/useProgressPhotos';
import { useProgress } from '../../hooks/useProgress';
import { useSubscriptionContext } from '../../contexts/SubscriptionContext';
import { useAuthContext } from '../../contexts/AuthContext';
import { RootStackParamList } from '../../navigation/types';
import { ProgressPhoto, PhotoType, ProgressEntry } from '../../types/database';
import { FONTS, SPACING, BORDER_RADIUS, PHOTO_TYPE_LABELS_MK } from '../../utils/constants';
import { formatDateMK } from '../../utils/formatters';
import { useTheme } from '../../theme/ThemeContext';
import type { AppColors } from '../../theme/palettes';

// Intl's mk locale isn't reliably available on-device — build month names by hand.
const MK_MONTHS = [
  'Јануари', 'Февруари', 'Март', 'Април', 'Мај', 'Јуни',
  'Јули', 'Август', 'Септември', 'Октомври', 'Ноември', 'Декември',
];

type FilterValue = 'all' | PhotoType;
const FILTERS: { key: FilterValue; label: string }[] = [
  { key: 'all', label: 'Сите' },
  { key: 'front', label: 'Напред' },
  { key: 'side', label: 'Страна' },
  { key: 'back', label: 'Грб' },
];

const PHOTO_TYPE_ORDER: PhotoType[] = ['front', 'side', 'back'];

const SCREEN_WIDTH = Dimensions.get('window').width;
const GRID_PADDING = 20;
const GRID_GAP = 8;
const GRID_COLS = 3;
const CELL_WIDTH = (SCREEN_WIDTH - GRID_PADDING * 2 - GRID_GAP * (GRID_COLS - 1)) / GRID_COLS;
const CELL_HEIGHT = CELL_WIDTH * (4 / 3); // matches the 3:4 picker aspect ratio

const WEIGHT_WINDOW_MS = 14 * 24 * 60 * 60 * 1000;

const formatWeightMK = (kg: number): string => `${kg.toFixed(1).replace('.', ',')} кг`;

/** Nearest progress_entries weight within ±14 days of `dateStr`, or null. */
const nearestWeightKg = (dateStr: string, entries: ProgressEntry[]): number | null => {
  const target = parseISO(dateStr).getTime();
  let bestWeight: number | null = null;
  let bestDiff = Infinity;
  for (const entry of entries) {
    const diff = Math.abs(parseISO(entry.date).getTime() - target);
    if (diff <= WEIGHT_WINDOW_MS && diff < bestDiff) {
      bestDiff = diff;
      bestWeight = entry.weight_kg;
    }
  }
  return bestWeight;
};

interface MonthGroup {
  key: string;
  label: string;
  photos: ProgressPhoto[];
}

/** photos are already ordered taken_at DESC, so a single pass groups them. */
const groupByMonth = (photos: ProgressPhoto[]): MonthGroup[] => {
  const groups: MonthGroup[] = [];
  let current: MonthGroup | null = null;
  for (const photo of photos) {
    const d = parseISO(photo.taken_at);
    const key = `${d.getFullYear()}-${d.getMonth()}`;
    if (!current || current.key !== key) {
      current = { key, label: `${MK_MONTHS[d.getMonth()]} ${d.getFullYear()}`, photos: [] };
      groups.push(current);
    }
    current.photos.push(photo);
  }
  return groups;
};

const ProgressPhotosContent: React.FC = () => {
  const { colors } = useTheme();
  const styles = React.useMemo(() => makeStyles(colors), [colors]);
  const navigation = useNavigation<any>();
  const route = useRoute<RouteProp<RootStackParamList, 'ProgressPhotos'>>();
  const userId = route.params?.userId;
  const { user } = useAuthContext();
  const { isPremium } = useSubscriptionContext();
  const canEdit = !userId || userId === user?.id;

  const { photos, loading, error, uploading, addPhoto, deletePhoto, signedUrl, refetch } =
    useProgressPhotos(userId);
  const { entries } = useProgress();

  const [filter, setFilter] = useState<FilterValue>('all');
  const [selectMode, setSelectMode] = useState(false);
  const [selected, setSelected] = useState<ProgressPhoto[]>([]);
  const [view, setView] = useState<'grid' | 'compare'>('grid');
  const [typePickerVisible, setTypePickerVisible] = useState(false);
  const [addingPhoto, setAddingPhoto] = useState(false);
  const [sharing, setSharing] = useState(false);
  const [shareCard, setShareCard] = useState<ShareCard | null>(null);
  const [shareVisible, setShareVisible] = useState(false);
  // Resolved on-demand rather than trusting the stored `photo_url` column —
  // the bucket is private, so any row written before the signed-URL fix
  // (or one whose 1-year signature has since expired) would otherwise
  // render as a broken image.
  const [displayUrls, setDisplayUrls] = useState<Record<string, string>>({});

  useEffect(() => {
    const missing = photos.filter(p => !displayUrls[p.id]);
    if (missing.length === 0) return;
    let cancelled = false;
    (async () => {
      const resolved = await Promise.all(
        missing.map(async p => [p.id, await signedUrl(p.storage_path)] as const)
      );
      if (cancelled) return;
      setDisplayUrls(prev => {
        const next = { ...prev };
        for (const [id, url] of resolved) {
          if (url) next[id] = url;
        }
        return next;
      });
    })();
    return () => {
      cancelled = true;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [photos]);

  const imageUriFor = (photo: ProgressPhoto) => displayUrls[photo.id] || photo.photo_url;

  const filteredPhotos = useMemo(
    () => (filter === 'all' ? photos : photos.filter(p => p.photo_type === filter)),
    [photos, filter]
  );
  const monthGroups = useMemo(() => groupByMonth(filteredPhotos), [filteredPhotos]);

  const resetSelection = () => {
    setSelectMode(false);
    setSelected([]);
    setView('grid');
  };

  const handleToggleSelectMode = () => {
    if (selectMode) {
      resetSelection();
    } else {
      setSelectMode(true);
      setSelected([]);
    }
  };

  const handleTilePress = (photo: ProgressPhoto) => {
    if (!selectMode) return;
    setSelected(prev => {
      const already = prev.some(p => p.id === photo.id);
      if (already) return prev.filter(p => p.id !== photo.id);
      if (prev.length >= 2) return prev;
      const next = [...prev, photo];
      if (next.length === 2) setView('compare');
      return next;
    });
  };

  const handleBack = () => {
    if (view === 'compare') {
      resetSelection();
      return;
    }
    navigation.goBack();
  };

  const handleLongPressPhoto = (photo: ProgressPhoto) => {
    if (!canEdit || selectMode) return;
    Alert.alert(
      'Избриши фотографија',
      'Дали сте сигурни дека сакате да ја избришете оваа фотографија?',
      [
        { text: 'Откажи', style: 'cancel' },
        {
          text: 'Избриши',
          style: 'destructive',
          onPress: async () => {
            const result = await deletePhoto(photo);
            if (!result.success) {
              Alert.alert('Грешка', 'Неуспешно бришење на фотографијата.');
              return;
            }
            // deleting a photo that's part of the current compare selection
            // invalidates it — drop back to browsing.
            if (selected.some(p => p.id === photo.id)) {
              resetSelection();
            }
          },
        },
      ]
    );
  };

  const handleOpenAddPhoto = () => {
    if (!isPremium) {
      // progress_photos INSERT is gated by a premium-only RLS policy — same
      // friendly prompt as ProgressScreen instead of a raw Postgres error.
      Alert.alert('Премиум функција', 'Фотографиите за напредок се достапни со Premium.', [
        { text: 'Откажи', style: 'cancel' },
        { text: 'Види понуда', onPress: () => navigation.navigate('Upgrade') },
      ]);
      return;
    }
    setTypePickerVisible(true);
  };

  const handlePickType = async (type: PhotoType) => {
    setTypePickerVisible(false);
    setAddingPhoto(true);
    const result = await addPhoto(type);
    setAddingPhoto(false);
    if (!result.success && result.error) {
      Alert.alert('Грешка', result.error);
    }
  };

  const handleShareCompare = async () => {
    if (selected.length !== 2 || sharing) return;
    const [a, b] = selected;
    const before = parseISO(a.taken_at) <= parseISO(b.taken_at) ? a : b;
    const after = before === a ? b : a;

    setSharing(true);
    const [beforeUrl, afterUrl] = await Promise.all([
      signedUrl(before.storage_path),
      signedUrl(after.storage_path),
    ]);
    setSharing(false);

    if (!beforeUrl || !afterUrl) {
      Alert.alert('Грешка', 'Неуспешно подготвување на фотографиите за споделување.');
      return;
    }

    const card: ShareCard = {
      type: 'photo_compare',
      v: 1,
      before_url: beforeUrl,
      before_date: before.taken_at,
      after_url: afterUrl,
      after_date: after.taken_at,
    };
    setShareCard(card);
    setShareVisible(true);
  };

  const renderCompare = () => {
    if (selected.length !== 2) return null;
    const [a, b] = selected;
    const before = parseISO(a.taken_at) <= parseISO(b.taken_at) ? a : b;
    const after = before === a ? b : a;
    // only caption with weight for the signed-in user's own photos —
    // useProgress() has no userId param, so entries would be wrong when
    // a trainer is viewing a client.
    const beforeWeight = canEdit ? nearestWeightKg(before.taken_at, entries) : null;
    const afterWeight = canEdit ? nearestWeightKg(after.taken_at, entries) : null;

    return (
      <ScrollView showsVerticalScrollIndicator={false} contentContainerStyle={styles.compareScroll}>
        <View style={styles.compareRow}>
          <View style={styles.compareCol}>
            <Image source={{ uri: imageUriFor(before) }} style={styles.compareImage} contentFit="cover" />
            <Text style={styles.compareDate}>{formatDateMK(before.taken_at)}</Text>
            {beforeWeight !== null && <Text style={styles.compareWeight}>{formatWeightMK(beforeWeight)}</Text>}
          </View>
          <View style={styles.compareCol}>
            <Image source={{ uri: imageUriFor(after) }} style={styles.compareImage} contentFit="cover" />
            <Text style={styles.compareDate}>{formatDateMK(after.taken_at)}</Text>
            {afterWeight !== null && <Text style={styles.compareWeight}>{formatWeightMK(afterWeight)}</Text>}
          </View>
        </View>

        {canEdit && (
          <>
            <TouchableOpacity
              style={[styles.shareButton, sharing && styles.shareButtonDisabled]}
              activeOpacity={0.85}
              onPress={handleShareCompare}
              disabled={sharing}
            >
              {sharing ? (
                <ActivityIndicator size="small" color={colors.onPrimary} />
              ) : (
                <>
                  <Share2 size={18} color={colors.onPrimary} />
                  <Text style={styles.shareButtonText}>Сподели</Text>
                </>
              )}
            </TouchableOpacity>
            <Text style={styles.shareCaption}>Споделените фотографии ќе бидат видливи за примачите.</Text>
          </>
        )}
      </ScrollView>
    );
  };

  return (
    <ScreenContainer scrollable={false} hasDock={false}>
      <View style={styles.headerRow}>
        <TouchableOpacity onPress={handleBack} hitSlop={8} style={styles.backButton}>
          <ArrowLeft size={22} color={colors.text} />
        </TouchableOpacity>
        <Text style={styles.header}>{view === 'compare' ? 'Спореди' : 'Фотографии'}</Text>
        {view === 'grid' && (
          <TouchableOpacity
            onPress={handleToggleSelectMode}
            hitSlop={8}
            style={styles.compareToggle}
            disabled={!selectMode && filteredPhotos.length < 2}
          >
            <Text
              style={[
                styles.compareToggleText,
                !selectMode && filteredPhotos.length < 2 && styles.compareToggleTextDisabled,
              ]}
            >
              {selectMode ? 'Откажи' : 'Спореди'}
            </Text>
          </TouchableOpacity>
        )}
      </View>

      {loading ? (
        <View style={styles.centerState}>
          <ActivityIndicator size="large" color={colors.primary} />
        </View>
      ) : error ? (
        <View style={styles.centerState}>
          <Text style={styles.centerStateText}>Се случи грешка</Text>
          <Text style={styles.centerStateSub}>{error}</Text>
          <TouchableOpacity onPress={refetch} style={styles.retryButton}>
            <Text style={styles.retryButtonText}>Обиди се повторно</Text>
          </TouchableOpacity>
        </View>
      ) : view === 'compare' ? (
        renderCompare()
      ) : (
        <>
          <View style={styles.chipsWrap}>
            <ChipTabs
              options={FILTERS.map(f => f.label)}
              active={FILTERS.find(f => f.key === filter)?.label ?? 'Сите'}
              onChange={label => {
                const found = FILTERS.find(f => f.label === label);
                if (found) setFilter(found.key);
              }}
            />
          </View>

          {selectMode && (
            <View style={styles.selectHintWrap}>
              <Text style={styles.selectHintText}>Изберете 2 фотографии за споредба ({selected.length}/2)</Text>
            </View>
          )}

          <ScrollView showsVerticalScrollIndicator={false} contentContainerStyle={styles.scrollContent}>
            {monthGroups.length === 0 ? (
              <View style={styles.empty}>
                <Text style={styles.emptyText}>
                  {canEdit ? 'Сè уште немате фотографии на напредок.' : 'Нема достапни фотографии.'}
                </Text>
              </View>
            ) : (
              monthGroups.map(group => (
                <View key={group.key} style={styles.monthSection}>
                  <Text style={styles.monthLabel}>{group.label}</Text>
                  <View style={styles.grid}>
                    {group.photos.map(photo => {
                      const selectedIndex = selected.findIndex(p => p.id === photo.id);
                      return (
                        <TouchableOpacity
                          key={photo.id}
                          style={styles.tile}
                          activeOpacity={0.85}
                          onPress={() => handleTilePress(photo)}
                          onLongPress={() => handleLongPressPhoto(photo)}
                          delayLongPress={400}
                        >
                          <Image source={{ uri: imageUriFor(photo) }} style={styles.tileImage} contentFit="cover" />
                          <View style={styles.tileLabelWrap} pointerEvents="none">
                            <Text style={styles.tileLabel} numberOfLines={1}>
                              {PHOTO_TYPE_LABELS_MK[photo.photo_type] || photo.photo_type}
                            </Text>
                          </View>
                          {selectMode && selectedIndex !== -1 && (
                            <View style={styles.selectionBadge}>
                              <Text style={styles.selectionBadgeText}>{selectedIndex + 1}</Text>
                            </View>
                          )}
                        </TouchableOpacity>
                      );
                    })}
                  </View>
                </View>
              ))
            )}
          </ScrollView>

          {canEdit && (
            <TouchableOpacity
              style={styles.addButton}
              activeOpacity={0.85}
              onPress={handleOpenAddPhoto}
              disabled={addingPhoto || uploading}
              accessibilityLabel="Додади нова фотографија"
            >
              {addingPhoto || uploading ? (
                <ActivityIndicator size="small" color={colors.onPrimary} />
              ) : (
                <>
                  <ImagePlus size={18} color={colors.onPrimary} />
                  <Text style={styles.addButtonText}>Додади</Text>
                </>
              )}
            </TouchableOpacity>
          )}
        </>
      )}

      <Modal
        visible={typePickerVisible}
        animationType="slide"
        transparent
        onRequestClose={() => setTypePickerVisible(false)}
      >
        <View style={styles.modalOverlay}>
          <GlassSheet style={styles.modalContent}>
            <View style={styles.modalHeaderRow}>
              <Text style={styles.modalTitle}>Тип на фотографија</Text>
              <TouchableOpacity onPress={() => setTypePickerVisible(false)} hitSlop={10}>
                <X size={20} color={colors.textMuted} />
              </TouchableOpacity>
            </View>
            {PHOTO_TYPE_ORDER.map(type => (
              <TouchableOpacity
                key={type}
                style={styles.typeOption}
                activeOpacity={0.8}
                onPress={() => handlePickType(type)}
              >
                <Text style={styles.typeOptionText}>{PHOTO_TYPE_LABELS_MK[type]}</Text>
              </TouchableOpacity>
            ))}
          </GlassSheet>
        </View>
      </Modal>

      <ShareSheet visible={shareVisible} card={shareCard} onClose={() => setShareVisible(false)} />
    </ScreenContainer>
  );
};

const ProgressPhotosScreen: React.FC = () => (
  <ScreenErrorBoundary>
    <ProgressPhotosContent />
  </ScreenErrorBoundary>
);

export default ProgressPhotosScreen;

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
    flex: 1,
    fontFamily: FONTS.heading,
    fontSize: FONTS.sizes.xl,
    color: c.text,
  },
  compareToggle: {
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderRadius: BORDER_RADIUS.full,
    backgroundColor: 'rgba(56,189,248,0.14)',
    borderWidth: 1,
    borderColor: 'rgba(56,189,248,0.32)',
  },
  compareToggleText: {
    fontFamily: FONTS.bodySemiBold,
    fontSize: FONTS.sizes.sm,
    color: c.primaryLight,
  },
  compareToggleTextDisabled: {
    color: c.textMuted,
  },
  centerState: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 30,
  },
  centerStateText: {
    fontFamily: FONTS.headingMedium,
    fontSize: FONTS.sizes.lg,
    color: c.text,
  },
  centerStateSub: {
    fontFamily: FONTS.body,
    fontSize: FONTS.sizes.sm,
    color: c.textMuted,
    marginTop: 6,
    textAlign: 'center',
  },
  retryButton: {
    marginTop: 16,
    paddingHorizontal: 20,
    paddingVertical: 10,
    borderRadius: BORDER_RADIUS.full,
    backgroundColor: c.primary,
  },
  retryButtonText: {
    fontFamily: FONTS.bodyBold,
    color: c.onPrimary,
  },
  chipsWrap: {
    paddingHorizontal: 20,
  },
  selectHintWrap: {
    paddingHorizontal: 20,
    marginBottom: 10,
    marginTop: -10,
  },
  selectHintText: {
    fontFamily: FONTS.bodyMedium,
    fontSize: FONTS.sizes.sm,
    color: c.primaryLight,
  },
  scrollContent: {
    paddingHorizontal: GRID_PADDING,
    paddingBottom: 100,
  },
  empty: {
    borderWidth: 1,
    borderColor: c.border,
    borderRadius: BORDER_RADIUS.lg,
    padding: 24,
    alignItems: 'center',
    marginTop: 20,
  },
  emptyText: {
    fontFamily: FONTS.body,
    fontSize: FONTS.sizes.sm,
    color: c.textMuted,
    textAlign: 'center',
  },
  monthSection: {
    marginBottom: 20,
  },
  monthLabel: {
    fontFamily: FONTS.heading,
    fontSize: FONTS.sizes.md,
    color: c.text,
    marginBottom: 10,
  },
  grid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: GRID_GAP,
  },
  tile: {
    width: CELL_WIDTH,
    height: CELL_HEIGHT,
    borderRadius: BORDER_RADIUS.md,
    overflow: 'hidden',
    backgroundColor: c.surfaceHigh,
  },
  tileImage: {
    width: '100%',
    height: '100%',
  },
  tileLabelWrap: {
    position: 'absolute',
    left: 6,
    bottom: 5,
    right: 6,
  },
  tileLabel: {
    fontSize: 9.5,
    fontFamily: FONTS.bodyBold,
    color: c.text,
    textTransform: 'uppercase',
    letterSpacing: 0.3,
    textShadowColor: 'rgba(0,0,0,0.85)',
    textShadowOffset: { width: 0, height: 1 },
    textShadowRadius: 3,
  },
  selectionBadge: {
    position: 'absolute',
    top: 6,
    right: 6,
    width: 20,
    height: 20,
    borderRadius: 10,
    backgroundColor: c.primary,
    alignItems: 'center',
    justifyContent: 'center',
  },
  selectionBadgeText: {
    fontFamily: FONTS.bodyBold,
    fontSize: 11,
    color: c.onPrimary,
  },
  addButton: {
    position: 'absolute',
    right: 20,
    bottom: 24,
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: c.primary,
    borderRadius: BORDER_RADIUS.full,
    paddingHorizontal: 18,
    paddingVertical: 12,
    gap: 6,
  },
  addButtonText: {
    fontFamily: FONTS.bodyBold,
    fontSize: FONTS.sizes.sm,
    color: c.onPrimary,
  },
  compareScroll: {
    paddingHorizontal: 20,
    paddingBottom: 40,
  },
  compareRow: {
    flexDirection: 'row',
    gap: 12,
    marginTop: 4,
  },
  compareCol: {
    flex: 1,
    alignItems: 'center',
  },
  compareImage: {
    width: '100%',
    aspectRatio: 3 / 4,
    borderRadius: BORDER_RADIUS.lg,
    backgroundColor: c.surfaceHigh,
  },
  compareDate: {
    fontFamily: FONTS.bodyMedium,
    fontSize: FONTS.sizes.sm,
    color: c.text,
    marginTop: 8,
  },
  compareWeight: {
    fontFamily: FONTS.bodySemiBold,
    fontSize: FONTS.sizes.sm,
    color: c.primaryLight,
    marginTop: 2,
  },
  shareButton: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    backgroundColor: c.primary,
    borderRadius: BORDER_RADIUS.full,
    paddingVertical: 14,
    marginTop: 24,
  },
  shareButtonDisabled: {
    opacity: 0.6,
  },
  shareButtonText: {
    fontFamily: FONTS.bodySemiBold,
    fontSize: FONTS.sizes.md,
    color: c.onPrimary,
  },
  shareCaption: {
    fontFamily: FONTS.body,
    fontSize: FONTS.sizes.xs,
    color: c.textMuted,
    textAlign: 'center',
    marginTop: 10,
  },
  modalOverlay: {
    flex: 1,
    justifyContent: 'flex-end',
    backgroundColor: 'rgba(0,0,0,0.6)',
  },
  modalContent: {
    padding: SPACING.lg,
    paddingBottom: 34,
  },
  modalHeaderRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: SPACING.md,
  },
  modalTitle: {
    fontFamily: FONTS.heading,
    fontSize: FONTS.sizes.lg,
    color: c.text,
  },
  typeOption: {
    paddingVertical: 14,
    paddingHorizontal: 16,
    borderRadius: BORDER_RADIUS.md,
    backgroundColor: c.surface,
    marginBottom: 8,
  },
  typeOptionText: {
    fontFamily: FONTS.bodyMedium,
    fontSize: FONTS.sizes.md,
    color: c.text,
  },
});
