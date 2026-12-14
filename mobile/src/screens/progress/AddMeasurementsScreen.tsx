/**
 * AddMeasurementsScreen · full-screen form to log body measurements (native-
 * stack push · back arrow + native swipe-back gesture from the navigator).
 * Pre-fills each field with the latest known value so a re-measure only
 * needs touching the numbers that actually changed.
 */

import React, { useEffect, useState } from 'react';
import { View, Text, StyleSheet, TouchableOpacity, ScrollView, Platform } from 'react-native';
import { KeyboardAvoidingView } from '../../components/ui/KeyboardAvoidingView';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useNavigation } from '@react-navigation/native';
import { ChevronLeft } from 'lucide-react-native';
import { Button, Input, ErrorMessage } from '../../components/common';
import { useMeasurements, MEASUREMENT_FIELDS, MeasurementKey } from '../../hooks/useMeasurements';
import { FONTS, SPACING } from '../../utils/constants';
import { useTheme } from '../../theme/ThemeContext';
import type { AppColors } from '../../theme/palettes';
import { AmbientBackground } from '../../components/ui/Glass';

const AddMeasurementsScreen: React.FC = () => {
  const navigation = useNavigation();
  const { colors } = useTheme();
  const styles = React.useMemo(() => makeStyles(colors), [colors]);
  const { latest, addMeasurement } = useMeasurements();

  const [inputs, setInputs] = useState<Partial<Record<MeasurementKey, string>>>({});

  // The last measurement arrives after the first render · fill only the fields
  // the user hasn't touched meanwhile.
  useEffect(() => {
    if (!latest) return;
    const prefilled: Partial<Record<MeasurementKey, string>> = {};
    MEASUREMENT_FIELDS.forEach((f) => {
      const v = latest ? (latest[f.key] as number | null) : null;
      if (v != null) prefilled[f.key] = String(v).replace('.', ',');
    });
    setInputs((prev) => ({ ...prefilled, ...prev }));
  }, [latest]);
  const [saving, setSaving] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);

  const handleSave = async () => {
    const values: Partial<Record<MeasurementKey, number>> = {};
    for (const field of MEASUREMENT_FIELDS) {
      const raw = inputs[field.key];
      if (!raw || !raw.trim()) continue;
      // users type '92,5' · normalize the decimal comma to a dot before Number()
      const normalized = raw.trim().replace(',', '.');
      const num = Number(normalized);
      if (!Number.isFinite(num) || num <= 0) {
        setFormError(`Проверете ја вредноста за „${field.label}“.`);
        return;
      }
      values[field.key] = num;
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
      navigation.goBack();
      return;
    }
    setFormError(result.error ?? 'Неуспешно зачувување.');
  };

  return (
    <View style={styles.root}>
      <AmbientBackground />
      <SafeAreaView style={styles.safe}>
        <KeyboardAvoidingView style={styles.flex} behavior={Platform.OS === 'ios' ? 'padding' : 'height'}>
          <View style={styles.header}>
            <TouchableOpacity
              onPress={() => navigation.goBack()}
              style={styles.backButton}
              activeOpacity={0.7}
              hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}
              accessibilityRole="button"
              accessibilityLabel="Назад"
            >
              <ChevronLeft size={24} color={colors.text} />
            </TouchableOpacity>
            <Text style={styles.heading}>Додади мерења</Text>
            <View style={styles.backButton} />
          </View>

          <ScrollView keyboardShouldPersistTaps="handled" contentContainerStyle={styles.scrollContent}>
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
            {formError && <ErrorMessage message={formError} />}
          </ScrollView>

          <View style={styles.footer}>
            <Button title="Зачувај" onPress={handleSave} variant="primary" fullWidth loading={saving} />
          </View>
        </KeyboardAvoidingView>
      </SafeAreaView>
    </View>
  );
};

const makeStyles = (c: AppColors) =>
  StyleSheet.create({
    root: { flex: 1, backgroundColor: c.background },
    safe: { flex: 1, backgroundColor: 'transparent' },
    flex: { flex: 1 },
    header: {
      flexDirection: 'row',
      alignItems: 'center',
      paddingHorizontal: SPACING.md,
      paddingTop: SPACING.xs,
      paddingBottom: SPACING.sm,
    },
    backButton: { width: 32, padding: 2 },
    heading: {
      flex: 1,
      textAlign: 'center',
      fontFamily: FONTS.headingBold,
      fontSize: FONTS.sizes.lg,
      color: c.text,
    },
    scrollContent: {
      paddingHorizontal: SPACING.lg,
      paddingBottom: SPACING.md,
    },
    footer: {
      paddingHorizontal: SPACING.lg,
      paddingTop: SPACING.sm,
      paddingBottom: SPACING.lg,
      borderTopWidth: 1,
      borderTopColor: c.border,
    },
  });

export default AddMeasurementsScreen;
