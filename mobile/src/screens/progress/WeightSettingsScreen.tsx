/**
 * WeightSettingsScreen · client-owned weigh-in reminder settings, reached
 * by tapping the weight widget on the Progress screen. Purely a personal
 * reminder — never restricts which days the client can actually log a
 * weight entry (that's handled by the date picker in the log-weight modal).
 */

import React, { useState } from 'react';
import { View, Text, StyleSheet, TouchableOpacity } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useNavigation } from '@react-navigation/native';
import { ChevronLeft, BellOff, Bell } from 'lucide-react-native';
import { useAuthContext } from '../../contexts/AuthContext';
import { supabase } from '../../services/supabase';
import { useToast } from '../../components/common';
import { FONTS, SPACING, BORDER_RADIUS, DAYS_OF_WEEK_SHORT_MK } from '../../utils/constants';
import { useTheme } from '../../theme/ThemeContext';
import { AmbientBackground } from '../../components/ui/Glass';
import type { AppColors } from '../../theme/palettes';
import { toUserMessage } from '../../utils/errors';

type ReminderChoice = { kind: 'off' } | { kind: 'day'; day: number } | { kind: 'daily' };

const WeightSettingsScreen: React.FC = () => {
  const navigation = useNavigation<any>();
  const { colors } = useTheme();
  const styles = React.useMemo(() => makeStyles(colors), [colors]);
  const { profile, refreshProfile } = useAuthContext();
  const toast = useToast();

  const initialChoice: ReminderChoice = profile?.weekly_weighin_daily
    ? { kind: 'daily' }
    : profile?.weekly_weighin_day
      ? { kind: 'day', day: profile.weekly_weighin_day }
      : { kind: 'off' };

  const [choice, setChoice] = useState<ReminderChoice>(initialChoice);
  const [saving, setSaving] = useState(false);

  const sameChoice = (a: ReminderChoice, b: ReminderChoice) =>
    a.kind === b.kind && (a.kind !== 'day' || (b as any).day === (a as any).day);

  const handlePick = async (next: ReminderChoice) => {
    if (saving || sameChoice(next, choice)) return;
    const previous = choice;
    setChoice(next);
    setSaving(true);
    try {
      const { error } = await supabase
        .from('profiles')
        .update({
          weekly_weighin_day: next.kind === 'day' ? next.day : null,
          weekly_weighin_daily: next.kind === 'daily',
        })
        .eq('id', profile?.id);
      if (error) throw error;
      await refreshProfile();
    } catch (err: any) {
      setChoice(previous);
      toast.error(toUserMessage(err, 'Не успеа зачувувањето.'));
    } finally {
      setSaving(false);
    }
  };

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
          <Text style={styles.headerTitle}>Поставки за мерење</Text>
          <View style={styles.headerButton} />
        </View>

        <View style={styles.content}>
          <Text style={styles.sectionLabel}>Потсетник за мерење тежина</Text>
          <Text style={styles.sectionHint}>
            Само потсетник · можеш да измериш и запишеш тежина било кој ден.
          </Text>

          <View style={styles.optionList}>
            <TouchableOpacity
              style={[styles.optionRow, choice.kind === 'off' && styles.optionRowActive]}
              onPress={() => handlePick({ kind: 'off' })}
              activeOpacity={0.7}
              disabled={saving}
            >
              <BellOff size={18} color={choice.kind === 'off' ? colors.primary : colors.textMuted} />
              <Text style={[styles.optionText, choice.kind === 'off' && styles.optionTextActive]}>
                Без потсетник
              </Text>
            </TouchableOpacity>

            <TouchableOpacity
              style={[styles.optionRow, choice.kind === 'daily' && styles.optionRowActive]}
              onPress={() => handlePick({ kind: 'daily' })}
              activeOpacity={0.7}
              disabled={saving}
            >
              <Bell size={18} color={choice.kind === 'daily' ? colors.primary : colors.textMuted} />
              <Text style={[styles.optionText, choice.kind === 'daily' && styles.optionTextActive]}>
                Секој ден
              </Text>
            </TouchableOpacity>
          </View>

          <Text style={styles.sectionLabel}>Или еден конкретен ден</Text>
          <View style={styles.dayGrid}>
            {DAYS_OF_WEEK_SHORT_MK.map((label, index) => {
              const dayNumber = index + 1;
              const isSelected = choice.kind === 'day' && choice.day === dayNumber;
              return (
                <TouchableOpacity
                  key={dayNumber}
                  style={[styles.dayChip, isSelected && styles.dayChipSelected]}
                  onPress={() => handlePick({ kind: 'day', day: dayNumber })}
                  activeOpacity={0.7}
                  disabled={saving}
                >
                  <Text style={[styles.dayChipText, isSelected && styles.dayChipTextSelected]}>
                    {label.toUpperCase()}
                  </Text>
                </TouchableOpacity>
              );
            })}
          </View>
        </View>
      </SafeAreaView>
    </View>
  );
};

export default WeightSettingsScreen;

const makeStyles = (c: AppColors) => StyleSheet.create({
  root: {
    flex: 1,
    backgroundColor: c.background,
  },
  safe: {
    flex: 1,
    backgroundColor: 'transparent',
  },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: SPACING.md,
    paddingVertical: SPACING.md,
    borderBottomWidth: 1,
    borderBottomColor: c.border,
  },
  headerButton: {
    width: 32,
    height: 32,
    alignItems: 'center',
    justifyContent: 'center',
  },
  headerTitle: {
    flex: 1,
    textAlign: 'center',
    fontFamily: FONTS.heading,
    fontSize: FONTS.sizes.lg,
    color: c.text,
    marginHorizontal: SPACING.sm,
  },
  content: {
    padding: SPACING.lg,
  },
  sectionLabel: {
    fontFamily: FONTS.bodyMedium,
    fontSize: FONTS.sizes.sm,
    color: c.text,
    marginBottom: 4,
  },
  sectionHint: {
    fontFamily: FONTS.body,
    fontSize: FONTS.sizes.xs,
    color: c.textMuted,
    marginBottom: SPACING.md,
  },
  optionList: {
    gap: SPACING.sm,
    marginBottom: SPACING.lg,
  },
  optionRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: SPACING.sm,
    padding: SPACING.md,
    borderRadius: BORDER_RADIUS.lg,
    backgroundColor: c.surface,
    borderWidth: 1,
    borderColor: c.border,
  },
  optionRowActive: {
    backgroundColor: c.primaryTint,
    borderColor: c.primaryTintBorder,
  },
  optionText: {
    fontFamily: FONTS.bodyMedium,
    fontSize: FONTS.sizes.sm,
    color: c.text,
  },
  optionTextActive: {
    color: c.primary,
  },
  dayGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 6,
  },
  dayChip: {
    flexBasis: '13%',
    flexGrow: 1,
    alignItems: 'center',
    paddingVertical: 10,
    paddingHorizontal: 4,
    borderRadius: 10,
    backgroundColor: c.surfaceHigh,
    borderWidth: 1,
    borderColor: c.border,
  },
  dayChipSelected: {
    backgroundColor: c.primaryTint,
    borderColor: c.primaryTintBorder,
  },
  dayChipText: {
    fontSize: FONTS.sizes.xs,
    fontFamily: FONTS.bodyBold,
    color: c.textMuted,
  },
  dayChipTextSelected: {
    color: c.primary,
  },
});
