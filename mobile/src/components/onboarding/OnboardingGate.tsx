/**
 * OnboardingGate
 *
 * Full-screen modal that collects gender, birth date, fitness goal,
 * experience level, weight and height from a signed-in, non-trainer user who
 * hasn't completed onboarding yet (profile.fitness_goal is still empty).
 * Renders null otherwise.
 */

import React, { useState } from 'react';
import { View, Text, StyleSheet, Modal, TouchableOpacity, ScrollView, Platform } from 'react-native';
import { KeyboardAvoidingView } from '../ui/KeyboardAvoidingView';
import { ChevronLeft, Feather, Dumbbell, HeartPulse, User, UserRound } from 'lucide-react-native';
import { useAuthContext } from '../../contexts/AuthContext';
import { supabase } from '../../services/supabase';
import { Button, Input, ErrorMessage } from '../../components/common';
import { FONTS, SPACING, BORDER_RADIUS } from '../../utils/constants';
import { useTheme } from '../../theme/ThemeContext';
import type { AppColors } from '../../theme/palettes';
import { toUserMessage } from '../../utils/errors';

type FitnessGoal = 'lose_weight' | 'build_muscle' | 'endurance';
type ExperienceLevel = 'beginner' | 'intermediate' | 'advanced';
type Gender = 'male' | 'female';

const GENDER_OPTIONS: { value: Gender; label: string; icon: React.ComponentType<any> }[] = [
  { value: 'male', label: 'Маж', icon: User },
  { value: 'female', label: 'Жена', icon: UserRound },
];

const GOAL_OPTIONS: { value: FitnessGoal; label: string; icon: React.ComponentType<any> }[] = [
  { value: 'lose_weight', label: 'Ослабување', icon: Feather },
  { value: 'build_muscle', label: 'Мускулна маса', icon: Dumbbell },
  { value: 'endurance', label: 'Кондиција', icon: HeartPulse },
];

const EXPERIENCE_OPTIONS: { value: ExperienceLevel; label: string }[] = [
  { value: 'beginner', label: 'Почетник' },
  { value: 'intermediate', label: 'Средно' },
  { value: 'advanced', label: 'Напредно' },
];

const TOTAL_STEPS = 4;

const parseNumber = (value: string): number | null => {
  if (!value.trim()) return null;
  const n = Number(value.replace(',', '.'));
  return Number.isFinite(n) && n > 0 ? n : null;
};

/** Validates day/month/year strings and returns YYYY-MM-DD, or null when invalid. */
export const buildBirthDate = (d: string, m: string, y: string): string | null => {
  const day = Number(d.trim());
  const month = Number(m.trim());
  const year = Number(y.trim());
  if (!Number.isInteger(day) || !Number.isInteger(month) || !Number.isInteger(year)) return null;
  const now = new Date();
  if (year < 1900 || year > now.getFullYear()) return null;
  if (month < 1 || month > 12 || day < 1 || day > 31) return null;
  const date = new Date(year, month - 1, day);
  if (date.getFullYear() !== year || date.getMonth() !== month - 1 || date.getDate() !== day) return null;
  if (date > now) return null;
  return `${year}-${String(month).padStart(2, '0')}-${String(day).padStart(2, '0')}`;
};

const todayLocalDate = (): string => {
  const now = new Date();
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, '0');
  const d = String(now.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
};

const OnboardingGate: React.FC = () => {
  const { user, profile, isGuest, refreshProfile } = useAuthContext();
  const { colors } = useTheme();
  const styles = React.useMemo(() => makeStyles(colors), [colors]);

  const [step, setStep] = useState(0);
  const [gender, setGender] = useState<Gender | null>(null);
  const [birthDay, setBirthDay] = useState('');
  const [birthMonth, setBirthMonth] = useState('');
  const [birthYear, setBirthYear] = useState('');
  const [goal, setGoal] = useState<FitnessGoal | null>(null);
  const [experience, setExperience] = useState<ExperienceLevel | null>(null);
  const [weight, setWeight] = useState('');
  const [height, setHeight] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  const shouldShow = !!profile && !profile.is_trainer && !isGuest && !profile.fitness_goal;

  if (!shouldShow || !user) {
    return null;
  }

  const handleBack = () => {
    setError(null);
    setStep(prev => Math.max(0, prev - 1));
  };

  const handleNext = () => {
    setError(null);

    if (step === 0) {
      if (!gender) {
        setError('Изберете пол.');
        return;
      }
      if (!buildBirthDate(birthDay, birthMonth, birthYear)) {
        setError('Внесете важечки датум на раѓање.');
        return;
      }
      setStep(1);
      return;
    }

    if (step === 1) {
      if (!goal) {
        setError('Изберете ја вашата цел.');
        return;
      }
      setStep(2);
      return;
    }

    if (step === 2) {
      if (!experience) {
        setError('Изберете го вашето искуство.');
        return;
      }
      setStep(3);
      return;
    }

    handleFinish();
  };

  const handleFinish = async () => {
    const weightValue = parseNumber(weight);
    const heightValue = parseNumber(height);

    if (!weightValue || !heightValue) {
      setError('Внесете важечка тежина и висина.');
      return;
    }

    try {
      setSaving(true);
      setError(null);

      const { error: updateError } = await supabase
        .from('profiles')
        .update({
          gender,
          birth_date: buildBirthDate(birthDay, birthMonth, birthYear),
          fitness_goal: goal,
          experience_level: experience,
          height_cm: heightValue,
        })
        .eq('id', user.id);

      if (updateError) throw updateError;

      // Free tier allows at most one progress entry per day · a duplicate
      // insert error here is expected and should not block onboarding.
      const { error: insertError } = await supabase.from('progress_entries').insert({
        user_id: user.id,
        date: todayLocalDate(),
        weight_kg: weightValue,
        height_cm: heightValue,
      });

      if (insertError && insertError.code !== '23505') {
        console.warn('⚠️ Could not insert initial progress entry:', insertError.message);
      }

      await refreshProfile();
      // Modal closes automatically once profile.fitness_goal is set.
    } catch (err: any) {
      setError(toUserMessage(err, 'Неуспешно зачувување.'));
    } finally {
      setSaving(false);
    }
  };

  const renderStep = () => {
    if (step === 0) {
      return (
        <View>
          <Text style={styles.stepTitle}>Кажи ни нешто за тебе</Text>
          <Text style={styles.fieldLabel}>Пол</Text>
          {GENDER_OPTIONS.map(option => {
            const Icon = option.icon;
            const selected = gender === option.value;
            return (
              <TouchableOpacity
                key={option.value}
                style={[styles.optionCard, selected && styles.optionCardSelected]}
                onPress={() => setGender(option.value)}
                activeOpacity={0.8}
              >
                <View style={styles.optionIconCircle}>
                  <Icon size={22} color={selected ? colors.primary : colors.textMuted} />
                </View>
                <Text style={[styles.optionLabel, selected && styles.optionLabelSelected]}>
                  {option.label}
                </Text>
              </TouchableOpacity>
            );
          })}

          <Text style={[styles.fieldLabel, { marginTop: SPACING.md }]}>Датум на раѓање</Text>
          <View style={styles.dateRow}>
            <Input
              label="Ден"
              value={birthDay}
              onChangeText={setBirthDay}
              placeholder="ДД"
              keyboardType="number-pad"
              maxLength={2}
              containerStyle={styles.dateField}
            />
            <Input
              label="Месец"
              value={birthMonth}
              onChangeText={setBirthMonth}
              placeholder="ММ"
              keyboardType="number-pad"
              maxLength={2}
              containerStyle={styles.dateField}
            />
            <Input
              label="Година"
              value={birthYear}
              onChangeText={setBirthYear}
              placeholder="ГГГГ"
              keyboardType="number-pad"
              maxLength={4}
              containerStyle={styles.dateFieldWide}
            />
          </View>
        </View>
      );
    }

    if (step === 1) {
      return (
        <View>
          <Text style={styles.stepTitle}>Која е твојата цел?</Text>
          {GOAL_OPTIONS.map(option => {
            const Icon = option.icon;
            const selected = goal === option.value;
            return (
              <TouchableOpacity
                key={option.value}
                style={[styles.optionCard, selected && styles.optionCardSelected]}
                onPress={() => setGoal(option.value)}
                activeOpacity={0.8}
              >
                <View style={styles.optionIconCircle}>
                  <Icon size={22} color={selected ? colors.primary : colors.textMuted} />
                </View>
                <Text style={[styles.optionLabel, selected && styles.optionLabelSelected]}>
                  {option.label}
                </Text>
              </TouchableOpacity>
            );
          })}
        </View>
      );
    }

    if (step === 2) {
      return (
        <View>
          <Text style={styles.stepTitle}>Колку искуство имаш?</Text>
          {EXPERIENCE_OPTIONS.map(option => {
            const selected = experience === option.value;
            return (
              <TouchableOpacity
                key={option.value}
                style={[styles.optionCard, selected && styles.optionCardSelected]}
                onPress={() => setExperience(option.value)}
                activeOpacity={0.8}
              >
                <Text style={[styles.optionLabel, selected && styles.optionLabelSelected]}>
                  {option.label}
                </Text>
              </TouchableOpacity>
            );
          })}
        </View>
      );
    }

    return (
      <View>
        <Text style={styles.stepTitle}>Тековна тежина и висина</Text>
        <Input
          label="Тежина (кг)"
          required
          value={weight}
          onChangeText={setWeight}
          placeholder="пр. 75"
          keyboardType="numeric"
        />
        <Input
          label="Висина (см)"
          required
          value={height}
          onChangeText={setHeight}
          placeholder="пр. 180"
          keyboardType="numeric"
        />
      </View>
    );
  };

  return (
    <Modal visible transparent={false} animationType="fade" onRequestClose={() => {}}>
      <KeyboardAvoidingView
        style={styles.container}
        behavior={Platform.OS === 'ios' ? 'padding' : 'height'}
      >
        <View style={styles.header}>
          {step > 0 ? (
            <TouchableOpacity
              onPress={handleBack}
              style={styles.backButton}
              activeOpacity={0.7}
              accessibilityRole="button"
              accessibilityLabel="Назад"
            >
              <ChevronLeft size={24} color={colors.text} />
            </TouchableOpacity>
          ) : (
            <View style={styles.backButton} />
          )}
          <View style={styles.dotsRow}>
            {Array.from({ length: TOTAL_STEPS }).map((_, index) => (
              <View
                key={index}
                style={[styles.dot, index === step && styles.dotActive]}
              />
            ))}
          </View>
          <View style={styles.backButton} />
        </View>

        <ScrollView
          style={styles.content}
          contentContainerStyle={styles.contentContainer}
          keyboardShouldPersistTaps="handled"
        >
          {renderStep()}

          {error && <ErrorMessage message={error} />}
        </ScrollView>

        <View style={styles.footer}>
          <Button
            title={step === TOTAL_STEPS - 1 ? 'Заврши' : 'Продолжи'}
            onPress={handleNext}
            variant="primary"
            fullWidth
            loading={saving}
          />
        </View>
      </KeyboardAvoidingView>
    </Modal>
  );
};

const makeStyles = (c: AppColors) => StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: c.background,
  },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: SPACING.md,
    paddingTop: SPACING.xl,
    paddingBottom: SPACING.md,
  },
  backButton: {
    width: 40,
    height: 40,
    alignItems: 'center',
    justifyContent: 'center',
  },
  dotsRow: {
    flexDirection: 'row',
    gap: 8,
  },
  dot: {
    width: 8,
    height: 8,
    borderRadius: 4,
    backgroundColor: c.surfaceHigh,
  },
  dotActive: {
    backgroundColor: c.primary,
    width: 20,
  },
  content: {
    flex: 1,
  },
  contentContainer: {
    paddingHorizontal: SPACING.lg,
    paddingTop: SPACING.lg,
  },
  stepTitle: {
    fontFamily: FONTS.heading,
    fontSize: FONTS.sizes.xxl,
    color: c.text,
    marginBottom: SPACING.lg,
  },
  fieldLabel: {
    fontFamily: FONTS.bodyMedium,
    fontSize: FONTS.sizes.sm,
    color: c.textSecondary,
    marginBottom: SPACING.sm,
  },
  dateRow: {
    flexDirection: 'row',
    gap: SPACING.sm,
  },
  dateField: {
    flex: 1,
  },
  dateFieldWide: {
    flex: 1.4,
  },
  optionCard: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: SPACING.md,
    backgroundColor: c.surface,
    borderWidth: 1,
    borderColor: c.border,
    borderRadius: BORDER_RADIUS.lg,
    padding: SPACING.md,
    marginBottom: SPACING.md,
  },
  optionCardSelected: {
    borderColor: c.primary,
    backgroundColor: c.surfaceHigh,
  },
  optionIconCircle: {
    width: 44,
    height: 44,
    borderRadius: 22,
    backgroundColor: c.surfaceHighest,
    alignItems: 'center',
    justifyContent: 'center',
  },
  optionLabel: {
    fontFamily: FONTS.bodyMedium,
    fontSize: FONTS.sizes.md,
    color: c.textSecondary,
  },
  optionLabelSelected: {
    color: c.text,
    fontFamily: FONTS.bodyBold,
  },
  footer: {
    paddingHorizontal: SPACING.lg,
    paddingBottom: SPACING.xl,
    paddingTop: SPACING.md,
  },
});

export default OnboardingGate;
