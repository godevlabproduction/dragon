/**
 * GoalFormScreen · full-screen add/edit for a custom goal (user_goals).
 */

import React, { useState } from 'react';
import { View, Text, StyleSheet, TouchableOpacity, ScrollView } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useNavigation, useRoute, RouteProp } from '@react-navigation/native';
import { ChevronLeft } from 'lucide-react-native';
import { ConfirmSheet, Input, SelectChip, useToast } from '../../components/common';
import { useUserGoals, UserGoalPeriod } from '../../hooks/useUserGoals';
import { RootStackParamList } from '../../navigation/types';
import { FONTS, SPACING, BORDER_RADIUS } from '../../utils/constants';
import { useTheme } from '../../theme/ThemeContext';
import { AmbientBackground } from '../../components/ui/Glass';
import type { AppColors } from '../../theme/palettes';

const PERIOD_LABEL: Record<UserGoalPeriod, string> = {
  weekly: 'Неделно',
  monthly: 'Месечно',
};

const GoalFormScreen: React.FC = () => {
  const navigation = useNavigation<any>();
  const route = useRoute<RouteProp<RootStackParamList, 'GoalForm'>>();
  const editingGoal = route.params?.goal ?? null;
  const { colors } = useTheme();
  const styles = React.useMemo(() => makeStyles(colors), [colors]);
  const toast = useToast();
  const { addGoal, updateGoal, deleteGoal } = useUserGoals();

  const [formTitle, setFormTitle] = useState(editingGoal?.title ?? '');
  const [formTarget, setFormTarget] = useState(editingGoal ? String(editingGoal.target) : '');
  const [formPeriod, setFormPeriod] = useState<UserGoalPeriod>(editingGoal?.period ?? 'weekly');
  const [savingForm, setSavingForm] = useState(false);
  const [deleteVisible, setDeleteVisible] = useState(false);
  const [deleting, setDeleting] = useState(false);

  const handleSaveGoalForm = async () => {
    if (savingForm) return;
    const title = formTitle.trim();
    const target = parseInt(formTarget, 10);
    if (!title) {
      toast.error('Внеси наслов на целта.');
      return;
    }
    if (!Number.isFinite(target) || target < 1) {
      toast.error('Целта мора да е број поголем од 0.');
      return;
    }
    setSavingForm(true);
    const result = editingGoal
      ? await updateGoal(editingGoal.id, { title, target, period: formPeriod })
      : await addGoal({ title, target, period: formPeriod });
    setSavingForm(false);
    if (!result.success) {
      toast.error('Зачувувањето не успеа. Обиди се повторно.');
      return;
    }
    navigation.goBack();
  };

  const handleDeleteGoal = async () => {
    if (!editingGoal || deleting) return;
    setDeleting(true);
    const result = await deleteGoal(editingGoal.id);
    setDeleting(false);
    setDeleteVisible(false);
    if (!result.success) {
      toast.error('Бришењето не успеа. Обиди се повторно.');
      return;
    }
    navigation.goBack();
  };

  return (
    <View style={styles.root}>
      <AmbientBackground />
      <SafeAreaView style={styles.safe}>
      <View style={styles.headerRow}>
        <TouchableOpacity onPress={() => navigation.goBack()} hitSlop={8} style={styles.backButton}>
          <ChevronLeft size={26} color={colors.text} />
        </TouchableOpacity>
        <Text style={styles.heading}>{editingGoal ? 'Измени цел' : 'Нова цел'}</Text>
        <View style={styles.spacer} />
      </View>

      <ScrollView style={styles.scroll} contentContainerStyle={styles.scrollContent} keyboardShouldPersistTaps="handled">
        <Input
          label="Наслов"
          placeholder="на пр. Пливање"
          value={formTitle}
          onChangeText={setFormTitle}
          maxLength={60}
        />
        <Input
          label="Цел (број)"
          placeholder="на пр. 3"
          value={formTarget}
          onChangeText={text => setFormTarget(text.replace(/[^0-9]/g, ''))}
          keyboardType="number-pad"
          maxLength={4}
        />
        <Text style={styles.formLabel}>Период</Text>
        <View style={styles.goalChipsRow}>
          {(['weekly', 'monthly'] as UserGoalPeriod[]).map(period => (
            <SelectChip
              key={period}
              label={PERIOD_LABEL[period]}
              selected={period === formPeriod}
              onPress={() => setFormPeriod(period)}
            />
          ))}
        </View>

        <TouchableOpacity
          style={styles.saveBtn}
          onPress={handleSaveGoalForm}
          disabled={savingForm}
          activeOpacity={0.8}
          accessibilityRole="button"
          accessibilityLabel="Зачувај цел"
        >
          <Text style={styles.saveBtnText}>{savingForm ? 'Се зачувува…' : 'Зачувај'}</Text>
        </TouchableOpacity>

        {editingGoal ? (
          <TouchableOpacity
            style={styles.deleteBtn}
            onPress={() => setDeleteVisible(true)}
            activeOpacity={0.7}
            accessibilityRole="button"
            accessibilityLabel="Избриши цел"
          >
            <Text style={styles.deleteBtnText}>Избриши цел</Text>
          </TouchableOpacity>
        ) : null}
      </ScrollView>

      <ConfirmSheet
        visible={deleteVisible}
        title={`Избриши „${editingGoal?.title ?? ''}“?`}
        message="Целта и нејзиниот напредок ќе се избришат."
        busy={deleting}
        onCancel={() => setDeleteVisible(false)}
        onConfirm={handleDeleteGoal}
      />
      </SafeAreaView>
    </View>
  );
};

export default GoalFormScreen;

const makeStyles = (c: AppColors) => StyleSheet.create({
  root: {
    flex: 1,
    backgroundColor: c.background,
  },
  safe: {
    flex: 1,
    backgroundColor: 'transparent',
  },
  headerRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 20,
    paddingTop: 16,
    paddingBottom: 12,
  },
  backButton: {
    padding: 2,
  },
  spacer: {
    width: 32,
  },
  heading: {
    fontFamily: FONTS.headingBold,
    fontSize: FONTS.sizes.lg,
    color: c.text,
  },
  scroll: {
    flex: 1,
  },
  scrollContent: {
    paddingHorizontal: 20,
    paddingBottom: 24,
  },
  formLabel: {
    fontFamily: FONTS.bodyMedium,
    fontSize: FONTS.sizes.sm,
    color: c.textSecondary,
    marginBottom: SPACING.sm,
  },
  goalChipsRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: SPACING.sm,
  },
  saveBtn: {
    marginTop: SPACING.lg,
    minHeight: 48,
    borderRadius: BORDER_RADIUS.full,
    backgroundColor: c.primary,
    alignItems: 'center',
    justifyContent: 'center',
  },
  saveBtnText: {
    fontFamily: FONTS.bodyBold,
    fontSize: FONTS.sizes.md,
    color: c.onPrimary,
  },
  deleteBtn: {
    marginTop: SPACING.sm,
    minHeight: 44,
    alignItems: 'center',
    justifyContent: 'center',
  },
  deleteBtnText: {
    fontFamily: FONTS.bodyBold,
    fontSize: FONTS.sizes.sm,
    color: c.error,
  },
});
