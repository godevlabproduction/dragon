/**
 * EditMealEntryScreen · full-screen edit/delete for one logged nutrition entry.
 */

import React, { useState } from 'react';
import { View, Text, StyleSheet, TouchableOpacity, ScrollView, Platform } from 'react-native';
import { KeyboardAvoidingView } from '../../components/ui/KeyboardAvoidingView';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useNavigation, useRoute, RouteProp } from '@react-navigation/native';
import { ChevronLeft, Trash2 } from 'lucide-react-native';
import { useNutrition } from '../../hooks/useNutrition';
import { Button, Input, ErrorMessage, ConfirmSheet, useToast } from '../../components/common';
import { RootStackParamList } from '../../navigation/types';
import { FONTS, SPACING, BORDER_RADIUS } from '../../utils/constants';
import { useTheme } from '../../theme/ThemeContext';
import { AmbientBackground } from '../../components/ui/Glass';
import type { AppColors } from '../../theme/palettes';

const EditMealEntryScreen: React.FC = () => {
  const navigation = useNavigation<any>();
  const route = useRoute<RouteProp<RootStackParamList, 'EditMealEntry'>>();
  const { entry } = route.params;
  const { colors } = useTheme();
  const styles = React.useMemo(() => makeStyles(colors), [colors]);
  const toast = useToast();
  const { updateEntry, deleteEntry } = useNutrition(entry.eaten_at);

  const [editName, setEditName] = useState(entry.name);
  const [editCalories, setEditCalories] = useState(String(entry.calories));
  const [editProtein, setEditProtein] = useState(entry.protein_g != null ? String(entry.protein_g) : '');
  const [editCarbs, setEditCarbs] = useState(entry.carbs_g != null ? String(entry.carbs_g) : '');
  const [editFat, setEditFat] = useState(entry.fat_g != null ? String(entry.fat_g) : '');
  const [editError, setEditError] = useState<string | null>(null);
  const [editSaving, setEditSaving] = useState(false);
  const [deleteVisible, setDeleteVisible] = useState(false);
  const [deleting, setDeleting] = useState(false);

  const parseEditMacro = (value: string): number | null => {
    if (!value.trim()) return 0;
    const n = Number(value.trim().replace(',', '.'));
    return Number.isFinite(n) && n >= 0 ? n : null;
  };

  const handleSaveEdit = async () => {
    const trimmedName = editName.trim();
    const caloriesNumber = Number(editCalories.trim().replace(',', '.'));

    if (!trimmedName) {
      setEditError('Внесете име на оброкот.');
      return;
    }

    if (!editCalories.trim() || !Number.isInteger(caloriesNumber) || caloriesNumber < 0) {
      setEditError('Внесете важечки број на калории.');
      return;
    }

    const proteinValue = parseEditMacro(editProtein);
    const carbsValue = parseEditMacro(editCarbs);
    const fatValue = parseEditMacro(editFat);

    if (proteinValue === null || carbsValue === null || fatValue === null) {
      setEditError('Внесете важечки број на грамови за макронутриентите.');
      return;
    }

    setEditError(null);
    setEditSaving(true);

    const result = await updateEntry(entry.id, {
      name: trimmedName,
      calories: caloriesNumber,
      protein_g: proteinValue,
      carbs_g: carbsValue,
      fat_g: fatValue,
    });

    setEditSaving(false);

    if (result.success) {
      toast.success('Оброкот е ажуриран.');
      navigation.goBack();
    } else {
      setEditError('Неуспешно зачувување. Проверете ја интернет врската.');
    }
  };

  const handleConfirmDelete = async () => {
    setDeleting(true);
    const result = await deleteEntry(entry.id);
    setDeleting(false);
    setDeleteVisible(false);

    if (result.success) {
      toast.success('Оброкот е избришан.');
      navigation.goBack();
    } else {
      toast.error('Неуспешно бришење. Проверете ја интернет врската.');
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
        <Text style={styles.heading}>Уреди оброк</Text>
        <View style={styles.spacer} />
      </View>

      <ScrollView style={styles.scroll} contentContainerStyle={styles.scrollContent} keyboardShouldPersistTaps="handled">
        <Input label="Име" required value={editName} onChangeText={setEditName} placeholder="пр. Пилешки гради" />
        <Input
          label="Калории"
          required
          value={editCalories}
          onChangeText={setEditCalories}
          placeholder="пр. 350"
          keyboardType="numeric"
        />
        <Input label="Протеини (г)" value={editProtein} onChangeText={setEditProtein} placeholder="пр. 30" keyboardType="numeric" />
        <Input label="Јаглехидрати (г)" value={editCarbs} onChangeText={setEditCarbs} placeholder="пр. 40" keyboardType="numeric" />
        <Input label="Масти (г)" value={editFat} onChangeText={setEditFat} placeholder="пр. 15" keyboardType="numeric" />
        <Text style={styles.macroHelper}>Празно поле за макронутриент значи 0 г.</Text>

        <TouchableOpacity
          style={styles.editDeleteBtn}
          onPress={() => setDeleteVisible(true)}
          activeOpacity={0.7}
          accessibilityRole="button"
          accessibilityLabel="Избриши оброк"
        >
          <Trash2 size={16} color={colors.error} />
          <Text style={styles.editDeleteText}>Избриши</Text>
        </TouchableOpacity>

        {editError && <ErrorMessage message={editError} />}
      </ScrollView>

      <View style={styles.footer}>
        <Button title="Зачувај" onPress={handleSaveEdit} variant="primary" fullWidth loading={editSaving} />
      </View>
      </KeyboardAvoidingView>

      <ConfirmSheet
        visible={deleteVisible}
        title="Избриши оброк?"
        message={entry.name}
        confirmLabel="Избриши"
        cancelLabel="Откажи"
        busy={deleting}
        onConfirm={handleConfirmDelete}
        onCancel={() => setDeleteVisible(false)}
      />
      </SafeAreaView>
    </View>
  );
};

export default EditMealEntryScreen;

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
  macroHelper: {
    fontFamily: FONTS.body,
    fontSize: FONTS.sizes.xs,
    color: c.textSecondary,
    marginTop: SPACING.xs,
    marginBottom: SPACING.md,
  },
  editDeleteBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: SPACING.xs,
    minHeight: 44,
    paddingHorizontal: SPACING.md,
    borderRadius: BORDER_RADIUS.lg,
    borderWidth: 1,
    borderColor: c.error,
    marginBottom: SPACING.md,
  },
  editDeleteText: {
    fontFamily: FONTS.bodyMedium,
    fontSize: FONTS.sizes.sm,
    color: c.error,
  },
  footer: {
    paddingHorizontal: 20,
    paddingTop: 10,
    paddingBottom: 30,
    borderTopWidth: 1,
    borderTopColor: c.border,
  },
});
