/**
 * MeasurementsCard — glass card on the Progress screen showing the 7 body
 * measurement rows (cm). Tapping a row with >=2 non-null entries expands an
 * inline TrendLineChart with a share-to-coach/friend entry point; only one
 * row is expanded at a time. Adding measurements is premium-gated at the DB
 * level (RLS 42501 on `body_measurements`), surfaced here as an upgrade
 * prompt for free users.
 */

import React, { useMemo, useState } from 'react';
import {
  View,
  Text,
  StyleSheet,
  TouchableOpacity,
  Modal,
  KeyboardAvoidingView,
  Platform,
  ScrollView,
  Alert,
} from 'react-native';
import { useNavigation } from '@react-navigation/native';
import { ChevronDown, ChevronRight, Share2, Plus } from 'lucide-react-native';
import { GlassSheet } from '../ui/Glass';
import { TrendLineChart } from '../ui';
import { ShareSheet } from '../social/ShareSheet';
import { Button, Input, ErrorMessage } from '../common';
import { useMeasurements, MEASUREMENT_FIELDS, MeasurementKey } from '../../hooks/useMeasurements';
import { ShareCard } from '../../types/cards';
import { FONTS, SPACING, BORDER_RADIUS } from '../../utils/constants';
import { useTheme } from '../../theme/ThemeContext';
import type { AppColors } from '../../theme/palettes';

interface Props {
  userId?: string;
  readOnly?: boolean;
}

const formatCm = (v: number | null | undefined): string =>
  v != null ? `${v.toLocaleString('mk-MK')} см` : '—';

export const MeasurementsCard: React.FC<Props> = ({ userId, readOnly = false }) => {
  const navigation = useNavigation();
  const { colors } = useTheme();
  const styles = useMemo(() => makeStyles(colors), [colors]);
  const { entries, latest, addMeasurement } = useMeasurements(userId);

  const [expandedKey, setExpandedKey] = useState<MeasurementKey | null>(null);
  const [modalVisible, setModalVisible] = useState(false);
  const [inputs, setInputs] = useState<Partial<Record<MeasurementKey, string>>>({});
  const [saving, setSaving] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);
  const [shareCard, setShareCard] = useState<ShareCard | null>(null);
  const [shareVisible, setShareVisible] = useState(false);

  const rows = useMemo(
    () =>
      MEASUREMENT_FIELDS.map((field) => {
        const points = entries
          .filter((e) => e[field.key] != null)
          .map((e) => ({ date: e.date, value: e[field.key] as number }));
        const latestValue = points.length ? points[points.length - 1].value : null;
        const firstValue = points.length ? points[0].value : null;
        const delta =
          points.length >= 2 && latestValue != null && firstValue != null
            ? Number((latestValue - firstValue).toFixed(1))
            : null;
        return { field, points, latestValue, delta };
      }),
    [entries, latest]
  );

  const openAddModal = () => {
    const prefilled: Partial<Record<MeasurementKey, string>> = {};
    MEASUREMENT_FIELDS.forEach((f) => {
      const v = latest ? (latest[f.key] as number | null) : null;
      if (v != null) prefilled[f.key] = String(v).replace('.', ',');
    });
    setInputs(prefilled);
    setFormError(null);
    setModalVisible(true);
  };

  const closeAddModal = () => {
    setModalVisible(false);
    setInputs({});
    setFormError(null);
  };

  const handleSave = async () => {
    const values: Partial<Record<MeasurementKey, number>> = {};
    for (const field of MEASUREMENT_FIELDS) {
      const raw = inputs[field.key];
      if (!raw || !raw.trim()) continue;
      // users type '92,5' — normalize the decimal comma to a dot before Number()
      const normalized = raw.trim().replace(',', '.');
      const num = Number(normalized);
      if (Number.isFinite(num) && num > 0) {
        values[field.key] = num;
      }
    }
    if (Object.keys(values).length === 0) {
      setFormError('Внесете барем едно мерење.');
      return;
    }

    setFormError(null);
    setSaving(true);
    const result = await addMeasurement(values);
    setSaving(false);

    if (result.success) {
      closeAddModal();
      return;
    }

    if (result.code === '42501') {
      closeAddModal();
      Alert.alert('Премиум функција', 'Мерењата се дел од премиум.', [
        { text: 'Откажи', style: 'cancel' },
        { text: 'Види понуда', onPress: () => navigation.navigate('Upgrade' as never) },
      ]);
      return;
    }

    setFormError(result.error ?? 'Неуспешно зачувување.');
  };

  const toggleRow = (key: MeasurementKey, expandable: boolean) => {
    if (!expandable) return;
    setExpandedKey((prev) => (prev === key ? null : key));
  };

  const openShare = (row: (typeof rows)[number]) => {
    if (row.latestValue == null) return;
    const first = row.points.length ? row.points[0].value : null;
    const card: ShareCard = {
      type: 'measurement',
      v: 1,
      label: row.field.label,
      value_cm: row.latestValue,
      delta_cm: first != null ? Number((row.latestValue - first).toFixed(1)) : null,
    };
    setShareCard(card);
    setShareVisible(true);
  };

  return (
    <View style={styles.card}>
      <View style={styles.headerRow}>
        <Text style={styles.title}>Мерења</Text>
        {!readOnly && (
          <TouchableOpacity style={styles.addButton} onPress={openAddModal} activeOpacity={0.85}>
            <Plus size={16} color={colors.onPrimary} />
            <Text style={styles.addButtonText}>Додади мерења</Text>
          </TouchableOpacity>
        )}
      </View>

      {rows.map((row) => {
        const expandable = row.points.length >= 2;
        const isExpanded = expandedKey === row.field.key;
        return (
          <View key={row.field.key} style={styles.rowWrap}>
            <TouchableOpacity
              style={styles.row}
              activeOpacity={expandable ? 0.7 : 1}
              onPress={() => toggleRow(row.field.key, expandable)}
              disabled={!expandable}
            >
              <View style={styles.rowLeft}>
                {expandable ? (
                  isExpanded ? (
                    <ChevronDown size={16} color={colors.textMuted} />
                  ) : (
                    <ChevronRight size={16} color={colors.textMuted} />
                  )
                ) : (
                  <View style={styles.chevronSpacer} />
                )}
                <Text style={styles.rowLabel}>{row.field.label}</Text>
              </View>
              <View style={styles.rowRight}>
                <Text style={styles.rowValue}>{formatCm(row.latestValue)}</Text>
                {row.delta != null && row.delta !== 0 && (
                  <Text
                    style={[
                      styles.rowDelta,
                      { color: row.delta < 0 ? colors.primaryLight : colors.textSecondary },
                    ]}
                  >
                    {row.delta < 0 ? '↓' : '↑'} {Math.abs(row.delta).toLocaleString('mk-MK')} см
                  </Text>
                )}
              </View>
            </TouchableOpacity>

            {isExpanded && (
              <View style={styles.expandedArea}>
                <View style={styles.expandedHeader}>
                  <Text style={styles.expandedLabel}>Тренд</Text>
                  {!readOnly && (
                    <TouchableOpacity
                      onPress={() => openShare(row)}
                      hitSlop={8}
                      accessibilityLabel={`Сподели ${row.field.label}`}
                    >
                      <Share2 size={16} color={colors.primary} />
                    </TouchableOpacity>
                  )}
                </View>
                <TrendLineChart points={row.points} unit="см" height={120} />
              </View>
            )}
          </View>
        );
      })}

      <Modal visible={modalVisible} animationType="slide" transparent onRequestClose={closeAddModal}>
        <KeyboardAvoidingView style={styles.modalOverlay} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
          <GlassSheet style={styles.modalContent}>
            <Text style={styles.modalTitle}>Додади мерења</Text>
            <ScrollView keyboardShouldPersistTaps="handled" style={styles.modalScroll}>
              {MEASUREMENT_FIELDS.map((field) => (
                <Input
                  key={field.key}
                  label={`${field.label} (см)`}
                  value={inputs[field.key] ?? ''}
                  onChangeText={(text) => setInputs((prev) => ({ ...prev, [field.key]: text }))}
                  placeholder="пр. 92,5"
                  keyboardType="decimal-pad"
                />
              ))}
            </ScrollView>

            {formError && <ErrorMessage message={formError} />}

            <Button title="Зачувај" onPress={handleSave} variant="primary" fullWidth loading={saving} />
            <Button title="Откажи" onPress={closeAddModal} variant="outline" fullWidth style={styles.cancelButton} />
          </GlassSheet>
        </KeyboardAvoidingView>
      </Modal>

      <ShareSheet visible={shareVisible} card={shareCard} onClose={() => setShareVisible(false)} />
    </View>
  );
};

const makeStyles = (c: AppColors) => StyleSheet.create({
  card: {
    backgroundColor: c.surfaceHigh,
    borderWidth: 1,
    borderColor: c.border,
    borderRadius: 12,
    padding: 16,
    marginBottom: 16,
  },
  headerRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 10,
  },
  title: {
    fontSize: FONTS.sizes.lg,
    fontFamily: FONTS.heading,
    color: c.text,
  },
  addButton: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: c.primary,
    borderRadius: BORDER_RADIUS.full,
    paddingHorizontal: 12,
    paddingVertical: 8,
    gap: 4,
  },
  addButtonText: {
    fontSize: FONTS.sizes.xs,
    fontFamily: FONTS.bodyBold,
    color: c.onPrimary,
  },
  rowWrap: {
    borderTopWidth: 1,
    borderTopColor: c.border,
  },
  row: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingVertical: 12,
  },
  rowLeft: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    flexShrink: 1,
  },
  chevronSpacer: {
    width: 16,
  },
  rowLabel: {
    fontSize: FONTS.sizes.sm,
    fontFamily: FONTS.body,
    color: c.textSecondary,
  },
  rowRight: {
    alignItems: 'flex-end',
  },
  rowValue: {
    fontSize: FONTS.sizes.md,
    fontFamily: FONTS.bodySemiBold,
    color: c.text,
  },
  rowDelta: {
    fontSize: FONTS.sizes.xs,
    fontFamily: FONTS.bodyMedium,
    marginTop: 2,
  },
  expandedArea: {
    paddingBottom: 14,
  },
  expandedHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 6,
  },
  expandedLabel: {
    fontSize: FONTS.sizes.xs,
    fontFamily: FONTS.bodyMedium,
    color: c.textMuted,
    textTransform: 'uppercase',
    letterSpacing: 0.5,
  },
  modalOverlay: {
    flex: 1,
    justifyContent: 'flex-end',
    backgroundColor: 'rgba(0,0,0,0.6)',
  },
  modalContent: {
    padding: SPACING.lg,
    maxHeight: '85%',
  },
  modalTitle: {
    fontFamily: FONTS.heading,
    fontSize: FONTS.sizes.lg,
    color: c.text,
    marginBottom: SPACING.md,
  },
  modalScroll: {
    marginBottom: SPACING.sm,
  },
  cancelButton: {
    marginTop: SPACING.sm,
  },
});
