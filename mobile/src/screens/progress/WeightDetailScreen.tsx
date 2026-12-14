/**
 * WeightDetailScreen · full weight-tracking hub, reached by tapping the
 * weight widget on the Progress screen. Chart (raw + 7-day rolling average
 * with dated x-axis labels), goal weight with a projected-date estimate,
 * the full entry history (edit/delete), and a "Мерки" tab for body
 * measurements so all body-progress tracking lives in one place.
 * Adding/editing a weight entry always goes through here now —
 * ProgressScreen's card is a read-only preview.
 */

import React, { useMemo, useState } from 'react';
import {
  View,
  Text,
  StyleSheet,
  TouchableOpacity,
  ScrollView,
  Modal,
  Platform,
  Dimensions,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useNavigation } from '@react-navigation/native';
import { LineChart } from 'react-native-chart-kit';
import DateTimePicker from '@react-native-community/datetimepicker';
import { ChevronLeft, Settings, Pencil, Trash2, Target } from 'lucide-react-native';
import { parseISO, format, subDays, subMonths } from 'date-fns';
import { mk } from 'date-fns/locale';
import { useAuthContext } from '../../contexts/AuthContext';
import { useProgress } from '../../hooks/useProgress';
import { supabase } from '../../services/supabase';
import { GlassSheet } from '../../components/ui/Glass';
import { MeasurementsCard } from '../../components/progress/MeasurementsCard';
import { Button, Input, ErrorMessage, ConfirmSheet, useToast } from '../../components/common';
import { FONTS, SPACING, BORDER_RADIUS } from '../../utils/constants';
import { formatKgMK, localDateString } from '../../utils/formatters';
import { useTheme } from '../../theme/ThemeContext';
import { AmbientBackground } from '../../components/ui/Glass';
import type { AppColors } from '../../theme/palettes';
import type { ProgressEntry } from '../../types/database';
import { toUserMessage } from '../../utils/errors';

type RangeKey = '1M' | '3M' | '6M' | 'ALL';
type Tab = 'weight' | 'measurements';

const CHART_WIDTH = Dimensions.get('window').width - SPACING.lg * 2;

const RANGE_OPTIONS: { key: RangeKey; label: string }[] = [
  { key: '1M', label: '1М' },
  { key: '3M', label: '3М' },
  { key: '6M', label: '6М' },
  { key: 'ALL', label: 'СЀ' },
];

/** Average of the weigh-ins in the last `days` calendar days · entries oldest-first. */
const rollingAverage = (entries: ProgressEntry[], days: number): number[] =>
  entries.map((entry, i) => {
    const from = format(subDays(parseISO(entry.date), days - 1), 'yyyy-MM-dd');
    const slice = entries.slice(0, i + 1).filter((e) => e.date >= from);
    return slice.reduce((sum, e) => sum + e.weight_kg, 0) / slice.length;
  });

const WeightDetailContent: React.FC = () => {
  const navigation = useNavigation<any>();
  const { colors } = useTheme();
  const styles = useMemo(() => makeStyles(colors), [colors]);
  const { user, profile, refreshProfile } = useAuthContext();
  const { entries, loading, error, addEntry, updateEntry, deleteEntry, refetch } = useProgress();
  const toast = useToast();

  const [tab, setTab] = useState<Tab>('weight');
  const [selectedRange, setSelectedRange] = useState<RangeKey>('3M');

  // ---------- Chart data ----------
  const rangeEntries = useMemo(() => {
    const valid = entries.filter(e => typeof e.weight_kg === 'number');
    if (selectedRange === 'ALL') return valid;
    const months = selectedRange === '1M' ? 1 : selectedRange === '3M' ? 3 : 6;
    const cutoff = subMonths(new Date(), months);
    return valid.filter(e => parseISO(e.date) >= cutoff);
  }, [entries, selectedRange]);

  const chartEntries = useMemo(() => [...rangeEntries].reverse(), [rangeEntries]); // oldest-first
  const chartWeights = useMemo(() => chartEntries.map(e => e.weight_kg), [chartEntries]);
  const chartAverage = useMemo(() => rollingAverage(chartEntries, 7), [chartEntries]);
  // Thin the x-axis labels to ~6 evenly-spaced dates (always including the
  // last point) so they stay readable regardless of how many entries are
  // in the selected range.
  const chartLabels = useMemo(() => {
    if (chartEntries.length === 0) return [];
    const maxLabels = 6;
    const interval = Math.max(1, Math.ceil(chartEntries.length / maxLabels));
    return chartEntries.map((e, i) =>
      i % interval === 0 || i === chartEntries.length - 1
        ? format(parseISO(e.date), 'd MMM', { locale: mk })
        : ''
    );
  }, [chartEntries]);

  const weightDelta = useMemo(() => {
    if (rangeEntries.length < 2) return null;
    return rangeEntries[0].weight_kg - rangeEntries[rangeEntries.length - 1].weight_kg;
  }, [rangeEntries]);

  const latestEntry = entries[0] ?? null;

  const chartConfig = useMemo(
    () => ({
      backgroundGradientFrom: 'transparent',
      backgroundGradientFromOpacity: 0,
      backgroundGradientTo: 'transparent',
      backgroundGradientToOpacity: 0,
      decimalPlaces: 1,
      color: (opacity = 1) => `rgba(56, 189, 248, ${opacity})`,
      labelColor: () => colors.textMuted,
      propsForDots: { r: '3', strokeWidth: '2', stroke: colors.primary },
      propsForBackgroundLines: { stroke: colors.border },
    }),
    [colors]
  );

  // ---------- Goal weight + projection ----------
  const [goalModalVisible, setGoalModalVisible] = useState(false);
  const [goalInput, setGoalInput] = useState('');
  const [savingGoal, setSavingGoal] = useState(false);

  const projection = useMemo(() => {
    const goal = profile?.target_weight_kg;
    if (!goal || rangeEntries.length < 2 || !latestEntry) return null;
    const oldest = rangeEntries[rangeEntries.length - 1];
    const days =
      (parseISO(latestEntry.date).getTime() - parseISO(oldest.date).getTime()) / 86400000;
    if (days < 3) return null; // not enough spread to trust a rate
    const ratePerDay = (latestEntry.weight_kg - oldest.weight_kg) / days;
    const remaining = goal - latestEntry.weight_kg;
    // Wrong direction (rate moving away from goal) or already there · no ETA to show.
    if (ratePerDay === 0 || Math.sign(ratePerDay) !== Math.sign(remaining)) return null;
    const daysToGoal = remaining / ratePerDay;
    if (daysToGoal <= 0 || daysToGoal > 3650) return null;
    const eta = new Date();
    eta.setDate(eta.getDate() + Math.round(daysToGoal));
    return eta;
  }, [profile?.target_weight_kg, rangeEntries, latestEntry]);

  const openGoalModal = () => {
    setGoalInput(profile?.target_weight_kg != null ? String(profile.target_weight_kg) : '');
    setGoalModalVisible(true);
  };

  const handleSaveGoal = async () => {
    if (!user) return;
    const trimmed = goalInput.trim().replace(',', '.');
    const value = trimmed ? Number(trimmed) : null;
    if (trimmed && (!Number.isFinite(value) || (value as number) <= 0)) {
      toast.error('Внесете важечка цел-тежина.');
      return;
    }
    setSavingGoal(true);
    try {
      const { error: updateError } = await supabase
        .from('profiles')
        .update({ target_weight_kg: value })
        .eq('id', user.id);
      if (updateError) throw updateError;
      await refreshProfile();
      setGoalModalVisible(false);
    } catch (err: any) {
      toast.error(toUserMessage(err, 'Не успеа зачувувањето.'));
    } finally {
      setSavingGoal(false);
    }
  };

  // ---------- Add/edit entry modal ----------
  const [entryModalVisible, setEntryModalVisible] = useState(false);
  const [editingEntry, setEditingEntry] = useState<ProgressEntry | null>(null);
  const [weightInput, setWeightInput] = useState('');
  const [notesInput, setNotesInput] = useState('');
  const [entryDate, setEntryDate] = useState(localDateString());
  const [showDatePicker, setShowDatePicker] = useState(false);
  const [entryFormError, setEntryFormError] = useState<string | null>(null);
  const [savingEntry, setSavingEntry] = useState(false);

  const openAddModal = () => {
    setEditingEntry(null);
    setWeightInput('');
    setNotesInput('');
    setEntryDate(localDateString());
    setEntryFormError(null);
    setEntryModalVisible(true);
  };

  const openEditModal = (entry: ProgressEntry) => {
    setEditingEntry(entry);
    setWeightInput(String(entry.weight_kg));
    setNotesInput(entry.notes ?? '');
    setEntryDate(entry.date);
    setEntryFormError(null);
    setEntryModalVisible(true);
  };

  const handleSaveEntry = async () => {
    const normalized = weightInput.trim().replace(',', '.');
    const weightNumber = Number(normalized);
    if (!normalized || !Number.isFinite(weightNumber) || weightNumber <= 0) {
      setEntryFormError('Внесете важечка тежина.');
      return;
    }
    setEntryFormError(null);
    setSavingEntry(true);
    const result = editingEntry
      ? await updateEntry(editingEntry.id, {
          weight_kg: weightNumber,
          notes: notesInput.trim() || null,
          date: entryDate,
        })
      : await addEntry(weightNumber, notesInput.trim() || undefined, entryDate);
    setSavingEntry(false);
    if (result.success) {
      setEntryModalVisible(false);
    } else {
      setEntryFormError(result.error ?? 'Неуспешно зачувување.');
    }
  };

  const [deleteTarget, setDeleteTarget] = useState<ProgressEntry | null>(null);
  const [deleting, setDeleting] = useState(false);
  const handleConfirmDelete = async () => {
    if (!deleteTarget) return;
    setDeleting(true);
    const result = await deleteEntry(deleteTarget.id);
    setDeleting(false);
    setDeleteTarget(null);
    if (!result.success) toast.error(result.error ?? 'Не успеа бришењето.');
  };

  // ---------- History rows (delta vs the entry right after it, chronologically) ----------
  const historyRows = useMemo(
    () =>
      entries.map((entry, i) => {
        const older = entries[i + 1];
        const delta = older ? Number((entry.weight_kg - older.weight_kg).toFixed(1)) : null;
        return { entry, delta };
      }),
    [entries]
  );

  return (
    <View style={styles.root}>
      <AmbientBackground />
      <SafeAreaView style={styles.safe}>
        <View style={styles.header}>
          <TouchableOpacity
            onPress={() => navigation.goBack()}
            style={styles.headerButton}
            activeOpacity={0.7}
            accessibilityRole="button"
            accessibilityLabel="Назад"
          >
            <ChevronLeft color={colors.text} size={24} />
          </TouchableOpacity>
          <Text style={styles.headerTitle}>Тежина</Text>
          <TouchableOpacity
            onPress={() => navigation.navigate('WeightSettings')}
            style={styles.headerButton}
            activeOpacity={0.7}
            accessibilityRole="button"
            accessibilityLabel="Поставки за мерење"
          >
            <Settings color={colors.text} size={20} />
          </TouchableOpacity>
        </View>

        <View style={styles.tabRow}>
          <TouchableOpacity
            style={[styles.tabButton, tab === 'weight' && styles.tabButtonActive]}
            onPress={() => setTab('weight')}
            activeOpacity={0.7}
          >
            <Text style={[styles.tabText, tab === 'weight' && styles.tabTextActive]}>Тежина</Text>
          </TouchableOpacity>
          <TouchableOpacity
            style={[styles.tabButton, tab === 'measurements' && styles.tabButtonActive]}
            onPress={() => setTab('measurements')}
            activeOpacity={0.7}
          >
            <Text style={[styles.tabText, tab === 'measurements' && styles.tabTextActive]}>
              Мерки
            </Text>
          </TouchableOpacity>
        </View>

        {tab === 'measurements' ? (
          <ScrollView contentContainerStyle={styles.scrollContent} showsVerticalScrollIndicator={false}>
            <MeasurementsCard />
          </ScrollView>
        ) : error ? (
          <ErrorMessage message={error} onRetry={refetch} />
        ) : (
          <ScrollView contentContainerStyle={styles.scrollContent} showsVerticalScrollIndicator={false}>
            <View style={styles.summaryRow}>
              <View>
                <Text style={styles.summaryValue}>
                  {latestEntry ? formatKgMK(latestEntry.weight_kg) : '--'}
                </Text>
                {weightDelta !== null && (
                  <Text
                    style={[
                      styles.summaryDelta,
                      { color: weightDelta < 0 ? colors.success : colors.error },
                    ]}
                  >
                    {`${weightDelta >= 0 ? '+' : ''}${weightDelta.toFixed(1).replace('.', ',')} кг`}
                  </Text>
                )}
              </View>
              <Button title="+ Мерење" onPress={openAddModal} variant="primary" style={styles.addBtn} />
            </View>

            <TouchableOpacity style={styles.goalRow} onPress={openGoalModal} activeOpacity={0.7}>
              <Target size={16} color={colors.primary} />
              {profile?.target_weight_kg ? (
                <Text style={styles.goalText}>
                  Цел: {formatKgMK(profile.target_weight_kg)}
                  {projection ? ` · очекувано ${format(projection, 'd MMM', { locale: mk })}` : ''}
                </Text>
              ) : (
                <Text style={styles.goalTextEmpty}>Постави цел-тежина</Text>
              )}
            </TouchableOpacity>

            <View style={styles.rangeRow}>
              {RANGE_OPTIONS.map(option => {
                const isSelected = option.key === selectedRange;
                return (
                  <TouchableOpacity
                    key={option.key}
                    style={[styles.rangePill, isSelected && styles.rangePillSelected]}
                    onPress={() => setSelectedRange(option.key)}
                    activeOpacity={0.8}
                  >
                    <Text style={[styles.rangePillText, isSelected && styles.rangePillTextSelected]}>
                      {option.label}
                    </Text>
                  </TouchableOpacity>
                );
              })}
            </View>

            {chartWeights.length >= 1 ? (
              <>
                <LineChart
                  data={{
                    labels: chartLabels,
                    datasets: [
                      { data: chartWeights, color: () => colors.textMuted, strokeWidth: 1.5 },
                      { data: chartAverage, color: () => colors.primary, strokeWidth: 2.5 },
                    ],
                  }}
                  width={CHART_WIDTH}
                  height={180}
                  chartConfig={chartConfig}
                  bezier
                  withDots={false}
                  withShadow={false}
                  withInnerLines
                  withOuterLines={false}
                  withVerticalLabels
                  withHorizontalLabels={false}
                  verticalLabelRotation={0}
                  style={styles.chart}
                />
                <Text style={styles.chartLegend}>
                  Сива линија: дневни мерења · Сина линија: 7-дневен просек
                </Text>
              </>
            ) : (
              <View style={styles.chartEmpty}>
                <Text style={styles.chartEmptyText}>Внесете мерење за преглед на графикот.</Text>
              </View>
            )}

            <Text style={styles.sectionLabel}>Историја</Text>
            {historyRows.length === 0 && !loading ? (
              <Text style={styles.historyEmpty}>Нема внесени мерења.</Text>
            ) : (
              <View style={styles.historyList}>
                {historyRows.map(({ entry, delta }, index) => (
                  <View key={entry.id}>
                    <View style={styles.historyRow}>
                      <View style={styles.historyRowInfo}>
                        <Text style={styles.historyDate}>
                          {format(parseISO(entry.date), 'd MMMM yyyy', { locale: mk })}
                        </Text>
                        {entry.notes ? (
                          <Text style={styles.historyNotes} numberOfLines={1}>
                            {entry.notes}
                          </Text>
                        ) : null}
                      </View>
                      <View style={styles.historyRowRight}>
                        <Text style={styles.historyWeight}>{formatKgMK(entry.weight_kg)}</Text>
                        {delta !== null && (
                          <Text
                            style={[
                              styles.historyDelta,
                              { color: delta <= 0 ? colors.success : colors.error },
                            ]}
                          >
                            {`${delta >= 0 ? '+' : ''}${delta.toFixed(1).replace('.', ',')}`}
                          </Text>
                        )}
                      </View>
                      <TouchableOpacity
                        onPress={() => openEditModal(entry)}
                        style={styles.historyIconButton}
                        hitSlop={8}
                        accessibilityLabel="Измени мерење"
                      >
                        <Pencil size={15} color={colors.textMuted} />
                      </TouchableOpacity>
                      <TouchableOpacity
                        onPress={() => setDeleteTarget(entry)}
                        style={styles.historyIconButton}
                        hitSlop={8}
                        accessibilityLabel="Избриши мерење"
                      >
                        <Trash2 size={15} color={colors.textMuted} />
                      </TouchableOpacity>
                    </View>
                    {index < historyRows.length - 1 && <View style={styles.divider} />}
                  </View>
                ))}
              </View>
            )}
          </ScrollView>
        )}
      </SafeAreaView>

      {/* Add/edit entry modal */}
      <Modal
        visible={entryModalVisible}
        animationType="slide"
        transparent
        onRequestClose={() => setEntryModalVisible(false)}
      >
        <View style={styles.modalOverlay}>
          <GlassSheet style={styles.modalContent}>
            <Text style={styles.modalTitle}>
              {editingEntry ? 'Измени мерење' : 'Додади мерење'}
            </Text>

            <Text style={styles.dateRowLabel}>Датум</Text>
            <TouchableOpacity
              style={styles.dateInputButton}
              onPress={() => setShowDatePicker(true)}
              activeOpacity={0.7}
            >
              <Text style={styles.dateInputText}>
                {format(parseISO(entryDate), 'd MMMM yyyy', { locale: mk })}
              </Text>
            </TouchableOpacity>

            {showDatePicker && (
              <View style={styles.inlinePickerWrap}>
                <DateTimePicker
                  value={parseISO(entryDate)}
                  mode="date"
                  display={Platform.OS === 'ios' ? 'spinner' : 'default'}
                  maximumDate={new Date()}
                  onChange={(_event: any, selected?: Date) => {
                    if (Platform.OS === 'android') setShowDatePicker(false);
                    if (selected) setEntryDate(localDateString(selected));
                  }}
                />
                {Platform.OS === 'ios' && (
                  <Button
                    title="Готово"
                    onPress={() => setShowDatePicker(false)}
                    variant="outline"
                    style={styles.cancelButton}
                  />
                )}
              </View>
            )}

            <Input
              label="Тежина (кг)"
              required
              value={weightInput}
              onChangeText={setWeightInput}
              placeholder="пр. 72.5"
              keyboardType="decimal-pad"
            />
            <Input
              label="Белешка (незадолжително)"
              value={notesInput}
              onChangeText={setNotesInput}
              placeholder="пр. наутро, на гладно"
            />

            {entryFormError && <ErrorMessage message={entryFormError} />}

            <Button
              title="Зачувај"
              onPress={handleSaveEntry}
              variant="primary"
              fullWidth
              loading={savingEntry}
            />
            <Button
              title="Откажи"
              onPress={() => setEntryModalVisible(false)}
              variant="outline"
              fullWidth
              style={styles.cancelButton}
            />
          </GlassSheet>
        </View>
      </Modal>

      {/* Goal weight modal */}
      <Modal
        visible={goalModalVisible}
        animationType="slide"
        transparent
        onRequestClose={() => setGoalModalVisible(false)}
      >
        <View style={styles.modalOverlay}>
          <GlassSheet style={styles.modalContent}>
            <Text style={styles.modalTitle}>Цел-тежина</Text>
            <Input
              label="Цел (кг)"
              value={goalInput}
              onChangeText={setGoalInput}
              placeholder="пр. 75 · остави празно за да отстраниш"
              keyboardType="decimal-pad"
            />
            <Button
              title="Зачувај"
              onPress={handleSaveGoal}
              variant="primary"
              fullWidth
              loading={savingGoal}
            />
            <Button
              title="Откажи"
              onPress={() => setGoalModalVisible(false)}
              variant="outline"
              fullWidth
              style={styles.cancelButton}
            />
          </GlassSheet>
        </View>
      </Modal>

      <ConfirmSheet
        visible={deleteTarget != null}
        title="Избриши мерење?"
        message={deleteTarget ? `${formatKgMK(deleteTarget.weight_kg)} · ${format(parseISO(deleteTarget.date), 'd MMMM', { locale: mk })}` : undefined}
        confirmLabel="Избриши"
        cancelLabel="Откажи"
        busy={deleting}
        onConfirm={handleConfirmDelete}
        onCancel={() => setDeleteTarget(null)}
      />
    </View>
  );
};

const WeightDetailScreen: React.FC = () => <WeightDetailContent />;

export default WeightDetailScreen;

const makeStyles = (c: AppColors) => StyleSheet.create({
  root: { flex: 1, backgroundColor: c.background },
  safe: { flex: 1 },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: SPACING.md,
    paddingVertical: SPACING.md,
    borderBottomWidth: 1,
    borderBottomColor: c.border,
  },
  headerButton: { width: 32, height: 32, alignItems: 'center', justifyContent: 'center' },
  headerTitle: {
    flex: 1,
    textAlign: 'center',
    fontFamily: FONTS.heading,
    fontSize: FONTS.sizes.lg,
    color: c.text,
  },
  tabRow: {
    flexDirection: 'row',
    marginHorizontal: SPACING.lg,
    marginTop: SPACING.md,
    backgroundColor: c.surface,
    borderRadius: BORDER_RADIUS.lg,
    padding: 4,
  },
  tabButton: { flex: 1, paddingVertical: SPACING.sm, borderRadius: BORDER_RADIUS.md, alignItems: 'center' },
  tabButtonActive: { backgroundColor: c.surfaceHighest },
  tabText: { fontFamily: FONTS.bodyMedium, fontSize: FONTS.sizes.sm, color: c.textMuted },
  tabTextActive: { color: c.text },
  scrollContent: { padding: SPACING.lg, paddingBottom: SPACING.xl },
  summaryRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: SPACING.sm,
  },
  summaryValue: { fontFamily: FONTS.heading, fontSize: 32, color: c.text },
  summaryDelta: { fontFamily: FONTS.bodyBold, fontSize: FONTS.sizes.sm, marginTop: 2 },
  addBtn: { borderRadius: 9999 },
  goalRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    marginBottom: SPACING.md,
  },
  goalText: { fontFamily: FONTS.bodyMedium, fontSize: FONTS.sizes.sm, color: c.text },
  goalTextEmpty: { fontFamily: FONTS.body, fontSize: FONTS.sizes.sm, color: c.textMuted },
  rangeRow: { flexDirection: 'row', gap: 8, marginBottom: SPACING.md },
  rangePill: {
    flex: 1,
    paddingVertical: 8,
    borderRadius: BORDER_RADIUS.full,
    alignItems: 'center',
    backgroundColor: c.surface,
    borderWidth: 1,
    borderColor: c.border,
  },
  rangePillSelected: { backgroundColor: c.primaryTint, borderColor: c.primaryTintBorder },
  rangePillText: { fontFamily: FONTS.bodyMedium, fontSize: FONTS.sizes.xs, color: c.textMuted },
  rangePillTextSelected: { color: c.primary },
  chart: { borderRadius: BORDER_RADIUS.lg, marginVertical: SPACING.sm },
  chartLegend: {
    fontFamily: FONTS.body,
    fontSize: FONTS.sizes.xxs,
    color: c.textMuted,
    textAlign: 'center',
    marginBottom: SPACING.md,
  },
  chartEmpty: {
    height: 140,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: c.surface,
    borderRadius: BORDER_RADIUS.lg,
    marginBottom: SPACING.md,
  },
  chartEmptyText: { fontFamily: FONTS.body, fontSize: FONTS.sizes.sm, color: c.textMuted },
  sectionLabel: {
    fontFamily: FONTS.bodyBold,
    fontSize: FONTS.sizes.xxs,
    letterSpacing: 0.6,
    textTransform: 'uppercase',
    color: c.textSecondary,
    marginTop: SPACING.md,
    marginBottom: SPACING.sm,
  },
  historyEmpty: { fontFamily: FONTS.body, fontSize: FONTS.sizes.sm, color: c.textMuted },
  historyList: {
    borderRadius: BORDER_RADIUS.lg,
    backgroundColor: c.surface,
    borderWidth: 1,
    borderColor: c.border,
    overflow: 'hidden',
  },
  historyRow: {
    flexDirection: 'row',
    alignItems: 'center',
    padding: SPACING.md,
    gap: SPACING.sm,
  },
  historyRowInfo: { flex: 1, minWidth: 0 },
  historyDate: { fontFamily: FONTS.bodyMedium, fontSize: FONTS.sizes.sm, color: c.text },
  historyNotes: { fontFamily: FONTS.body, fontSize: FONTS.sizes.xs, color: c.textMuted, marginTop: 2 },
  historyRowRight: { alignItems: 'flex-end' },
  historyWeight: { fontFamily: FONTS.bodyBold, fontSize: FONTS.sizes.sm, color: c.text },
  historyDelta: { fontFamily: FONTS.body, fontSize: FONTS.sizes.xs, marginTop: 1 },
  historyIconButton: { padding: 4 },
  divider: { height: 1, backgroundColor: c.border, marginLeft: SPACING.md },
  modalOverlay: { flex: 1, justifyContent: 'flex-end', backgroundColor: c.scrim },
  modalContent: { padding: SPACING.lg },
  modalTitle: { fontFamily: FONTS.heading, fontSize: FONTS.sizes.lg, color: c.text, marginBottom: SPACING.md },
  dateRowLabel: { fontFamily: FONTS.bodyMedium, fontSize: FONTS.sizes.sm, color: c.text, marginBottom: SPACING.xs },
  dateInputButton: {
    paddingVertical: SPACING.sm,
    paddingHorizontal: SPACING.md,
    borderRadius: BORDER_RADIUS.lg,
    backgroundColor: c.surface,
    borderWidth: 1,
    borderColor: c.border,
    marginBottom: SPACING.md,
  },
  dateInputText: { fontFamily: FONTS.bodyMedium, fontSize: FONTS.sizes.sm, color: c.text },
  inlinePickerWrap: { marginBottom: SPACING.md, alignItems: 'center' },
  cancelButton: { marginTop: SPACING.sm },
});
