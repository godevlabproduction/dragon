/**
 * NutritionGoalsScreen · full-screen editor for daily calorie/macro goals.
 */

import React, { useState } from 'react';
import { View, Text, StyleSheet, TouchableOpacity, ScrollView, Platform } from 'react-native';
import { KeyboardAvoidingView } from '../../components/ui/KeyboardAvoidingView';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useNavigation } from '@react-navigation/native';
import { ChevronLeft } from 'lucide-react-native';
import { supabase } from '../../services/supabase';
import { useAuthContext } from '../../contexts/AuthContext';
import { Button, Input, ErrorMessage, useToast } from '../../components/common';
import { FONTS } from '../../utils/constants';
import { toUserMessage } from '../../utils/errors';
import { useTheme } from '../../theme/ThemeContext';
import { AmbientBackground } from '../../components/ui/Glass';
import type { AppColors } from '../../theme/palettes';

const NutritionGoalsScreen: React.FC = () => {
  const navigation = useNavigation<any>();
  const { colors } = useTheme();
  const styles = React.useMemo(() => makeStyles(colors), [colors]);
  const toast = useToast();
  const { profile, user, refreshProfile } = useAuthContext();

  const [goalCalories, setGoalCalories] = useState(
    profile?.daily_calorie_goal != null ? String(profile.daily_calorie_goal) : ''
  );
  const [goalProtein, setGoalProtein] = useState(
    profile?.daily_protein_goal != null ? String(profile.daily_protein_goal) : ''
  );
  const [goalCarbs, setGoalCarbs] = useState(
    profile?.daily_carbs_goal != null ? String(profile.daily_carbs_goal) : ''
  );
  const [goalFat, setGoalFat] = useState(
    profile?.daily_fat_goal != null ? String(profile.daily_fat_goal) : ''
  );
  const [goalsError, setGoalsError] = useState<string | null>(null);
  const [goalsSaving, setGoalsSaving] = useState(false);

  const parseGoalValue = (value: string): number | null | undefined => {
    if (!value.trim()) return null;
    const n = Number(value.trim().replace(',', '.'));
    if (!Number.isFinite(n) || n < 0) return undefined;
    return Math.round(n); // the goals are stored as whole numbers
  };

  const handleSaveGoals = async () => {
    if (!user) return;

    const cal = parseGoalValue(goalCalories);
    const proteinGoalValue = parseGoalValue(goalProtein);
    const carbsGoalValue = parseGoalValue(goalCarbs);
    const fatGoalValue = parseGoalValue(goalFat);

    if (cal === undefined || proteinGoalValue === undefined || carbsGoalValue === undefined || fatGoalValue === undefined) {
      setGoalsError('Внесете важечки позитивни броеви.');
      return;
    }

    setGoalsError(null);
    setGoalsSaving(true);

    try {
      const { error: updateError } = await supabase
        .from('profiles')
        .update({
          daily_calorie_goal: cal || null,
          daily_protein_goal: proteinGoalValue || null,
          daily_carbs_goal: carbsGoalValue || null,
          daily_fat_goal: fatGoalValue || null,
        })
        .eq('id', user.id);

      if (updateError) throw updateError;

      await refreshProfile();
      toast.success('Целите се зачувани.');
      navigation.goBack();
    } catch (err) {
      console.error('❌ Error saving nutrition goals:', err);
      setGoalsError(toUserMessage(err, 'Неуспешно зачувување. Обидете се повторно.'));
    } finally {
      setGoalsSaving(false);
    }
  };

  return (
    <View style={styles.root}>
      <AmbientBackground />
      <SafeAreaView style={styles.safe}>
      <KeyboardAvoidingView style={styles.flex} behavior={Platform.OS === 'ios' ? 'padding' : 'height'}>
      <View style={styles.headerRow}>
        <TouchableOpacity onPress={() => navigation.goBack()} hitSlop={8} style={styles.backButton}>
          <ChevronLeft size={26} color={colors.text} />
        </TouchableOpacity>
        <Text style={styles.heading}>Цели</Text>
        <View style={styles.spacer} />
      </View>

      <ScrollView style={styles.scroll} contentContainerStyle={styles.scrollContent} keyboardShouldPersistTaps="handled">
        <Input label="Калории" value={goalCalories} onChangeText={setGoalCalories} placeholder="пр. 2200" keyboardType="numeric" />
        <Input label="Протеини (г)" value={goalProtein} onChangeText={setGoalProtein} placeholder="пр. 150" keyboardType="numeric" />
        <Input label="Јаглехидрати (г)" value={goalCarbs} onChangeText={setGoalCarbs} placeholder="пр. 220" keyboardType="numeric" />
        <Input label="Масти (г)" value={goalFat} onChangeText={setGoalFat} placeholder="пр. 70" keyboardType="numeric" />

        {goalsError && <ErrorMessage message={goalsError} />}
      </ScrollView>

      <View style={styles.footer}>
        <Button title="Зачувај" onPress={handleSaveGoals} variant="primary" fullWidth loading={goalsSaving} />
      </View>
      </KeyboardAvoidingView>
      </SafeAreaView>
    </View>
  );
};

export default NutritionGoalsScreen;

const makeStyles = (c: AppColors) => StyleSheet.create({
  root: {
    flex: 1,
    backgroundColor: c.background,
  },
  safe: {
    flex: 1,
    backgroundColor: 'transparent',
  },
  flex: {
    flex: 1,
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
  footer: {
    paddingHorizontal: 20,
    paddingTop: 10,
    paddingBottom: 30,
    borderTopWidth: 1,
    borderTopColor: c.border,
  },
});
