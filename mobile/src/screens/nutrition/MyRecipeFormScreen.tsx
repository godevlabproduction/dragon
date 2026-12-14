/**
 * MyRecipeFormScreen · create/edit one of the client's own private recipes
 * (meal_templates, created_by = the client themselves — see
 * migrations/023_personal_recipes.sql for how privacy falls out of RLS).
 *
 * Deliberately simpler than the trainer's MealPlanItemFormScreen: no
 * food-search/structured-components builder, just manual macro totals +
 * one free-text field ("Состојки и белешки") mapped to prep_notes. A
 * client jotting down their own recipe doesn't need per-ingredient macro
 * math the way a coach building a client's plan does.
 */

import React, { useState } from 'react';
import { View, Text, StyleSheet, TouchableOpacity, ScrollView, Platform } from 'react-native';
import { KeyboardAvoidingView } from '../../components/ui/KeyboardAvoidingView';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useNavigation, useRoute, RouteProp } from '@react-navigation/native';
import { Image as ExpoImage } from 'expo-image';
import * as ImagePicker from 'expo-image-picker';
import { ChevronLeft, ImagePlus, Trash2 } from 'lucide-react-native';
import { Button, Input, ErrorMessage, ConfirmSheet, useToast } from '../../components/common';
import { useMealTemplates } from '../../hooks/useMealTemplates';
import { uploadMealImage } from '../../hooks/useMealPlanBuilder';
import { useAuthContext } from '../../contexts/AuthContext';
import { RootStackParamList } from '../../navigation/types';
import { FONTS, SPACING, BORDER_RADIUS } from '../../utils/constants';
import { useTheme } from '../../theme/ThemeContext';
import type { AppColors } from '../../theme/palettes';
import { AmbientBackground } from '../../components/ui/Glass';
import { toUserMessage } from '../../utils/errors';

type MyRecipeFormRouteProp = RouteProp<RootStackParamList, 'MyRecipeForm'>;

const MyRecipeFormScreen: React.FC = () => {
  const navigation = useNavigation<any>();
  const route = useRoute<MyRecipeFormRouteProp>();
  const editingRecipe = route.params?.recipe ?? null;
  const { colors } = useTheme();
  const styles = React.useMemo(() => makeStyles(colors), [colors]);
  const toast = useToast();
  const { user } = useAuthContext();
  const { createTemplate, updateTemplate, deleteTemplate } = useMealTemplates();

  const [name, setName] = useState(editingRecipe?.name ?? '');
  const [calories, setCalories] = useState(editingRecipe ? String(editingRecipe.calories) : '');
  const [protein, setProtein] = useState(editingRecipe?.protein_g != null ? String(editingRecipe.protein_g) : '');
  const [carbs, setCarbs] = useState(editingRecipe?.carbs_g != null ? String(editingRecipe.carbs_g) : '');
  const [fat, setFat] = useState(editingRecipe?.fat_g != null ? String(editingRecipe.fat_g) : '');
  const [notes, setNotes] = useState(editingRecipe?.prep_notes ?? '');
  const [imageUrl, setImageUrl] = useState<string | null>(editingRecipe?.image_url ?? null);
  const [uploadingImage, setUploadingImage] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const [deleting, setDeleting] = useState(false);
  const [deleteVisible, setDeleteVisible] = useState(false);

  const handlePickImage = async () => {
    const permission = await ImagePicker.requestMediaLibraryPermissionsAsync();
    if (!permission.granted) {
      toast.error('Потребна е дозвола за пристап до слики.');
      return;
    }
    const result = await ImagePicker.launchImageLibraryAsync({
      mediaTypes: ImagePicker.MediaTypeOptions.Images,
      allowsEditing: true,
      aspect: [1, 1],
      quality: 0.85,
    });
    if (result.canceled || !result.assets?.[0] || !user) return;
    setUploadingImage(true);
    try {
      const asset = result.assets[0];
      const url = await uploadMealImage(user.id, asset.uri, asset.mimeType);
      setImageUrl(url);
    } catch (err) {
      toast.error(toUserMessage(err, 'Прикачувањето на сликата не успеа.'));
    } finally {
      setUploadingImage(false);
    }
  };

  const parseMacro = (value: string): number | null | undefined => {
    if (!value.trim()) return undefined;
    const n = Number(value.trim().replace(',', '.'));
    return Number.isFinite(n) && n >= 0 ? n : null;
  };

  const handleSave = async () => {
    const trimmedName = name.trim();
    const caloriesNumber = Number(calories.trim().replace(',', '.'));

    if (!trimmedName) {
      setFormError('Внесете име на рецептот.');
      return;
    }
    if (!calories.trim() || !Number.isInteger(caloriesNumber) || caloriesNumber < 0) {
      setFormError('Внесете важечки број на калории.');
      return;
    }
    const proteinValue = parseMacro(protein);
    const carbsValue = parseMacro(carbs);
    const fatValue = parseMacro(fat);
    if (proteinValue === null || carbsValue === null || fatValue === null) {
      setFormError('Внесете важечки број на грамови за макронутриентите.');
      return;
    }

    setFormError(null);
    setSaving(true);
    const payload = {
      name: trimmedName,
      calories: Math.round(caloriesNumber),
      protein_g: proteinValue ?? null,
      carbs_g: carbsValue ?? null,
      fat_g: fatValue ?? null,
      components: editingRecipe?.components ?? [],
      prep_notes: notes.trim() || null,
      image_url: imageUrl,
    };
    const result = editingRecipe
      ? await updateTemplate(editingRecipe.id, payload)
      : await createTemplate(payload);
    setSaving(false);

    if (result.success) {
      navigation.goBack();
    } else {
      setFormError(result.error ?? 'Неуспешно зачувување.');
    }
  };

  const handleConfirmDelete = async () => {
    if (!editingRecipe) return;
    setDeleting(true);
    const result = await deleteTemplate(editingRecipe.id);
    setDeleting(false);
    setDeleteVisible(false);
    if (result.success) {
      toast.success('Рецептот е избришан.');
      navigation.goBack();
    } else {
      toast.error(result.error ?? 'Неуспешно бришење.');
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
            <Text style={styles.heading}>{editingRecipe ? 'Уреди рецепт' : 'Нов рецепт'}</Text>
            <View style={styles.backButton} />
          </View>

          <ScrollView
            style={styles.flex}
            contentContainerStyle={styles.scrollContent}
            keyboardShouldPersistTaps="handled"
            showsVerticalScrollIndicator={false}
          >
            <TouchableOpacity
              style={styles.imagePickerWrap}
              onPress={handlePickImage}
              activeOpacity={0.8}
              disabled={uploadingImage}
              accessibilityRole="button"
              accessibilityLabel="Прикачи слика на рецептот"
            >
              {imageUrl ? (
                <ExpoImage source={{ uri: imageUrl }} style={styles.imagePickerPreview} contentFit="cover" />
              ) : (
                <View style={[styles.imagePickerPreview, styles.imagePickerEmpty]}>
                  <ImagePlus size={22} color={colors.textMuted} />
                  <Text style={styles.imagePickerEmptyText}>{uploadingImage ? 'Се прикачува...' : 'Додади слика'}</Text>
                </View>
              )}
            </TouchableOpacity>

            <Input label="Име" required value={name} onChangeText={setName} placeholder="пр. Мојот протеински шејк" />
            <Input
              label="Калории"
              required
              value={calories}
              onChangeText={setCalories}
              placeholder="пр. 350"
              keyboardType="numeric"
            />
            <View style={styles.macroRow}>
              <Input label="П (г)" value={protein} onChangeText={setProtein} keyboardType="numeric" containerStyle={styles.macroInput} />
              <Input label="Ј (г)" value={carbs} onChangeText={setCarbs} keyboardType="numeric" containerStyle={styles.macroInput} />
              <Input label="М (г)" value={fat} onChangeText={setFat} keyboardType="numeric" containerStyle={styles.macroInput} />
            </View>
            <Text style={styles.macroHelper}>Макронутриенти · незадолжително</Text>

            <Input
              label="Состојки и белешки"
              value={notes}
              onChangeText={setNotes}
              placeholder="незадолжително · што содржи и како се подготвува"
              multiline
              numberOfLines={4}
            />

            {editingRecipe && (
              <TouchableOpacity
                style={styles.deleteBtn}
                onPress={() => setDeleteVisible(true)}
                activeOpacity={0.7}
                accessibilityRole="button"
                accessibilityLabel="Избриши рецепт"
              >
                <Trash2 size={16} color={colors.error} />
                <Text style={styles.deleteText}>Избриши</Text>
              </TouchableOpacity>
            )}

            {formError && <ErrorMessage message={formError} />}
          </ScrollView>

          <View style={styles.footer}>
            <Button title="Зачувај" onPress={handleSave} variant="primary" fullWidth loading={saving} />
          </View>
        </KeyboardAvoidingView>

        <ConfirmSheet
          visible={deleteVisible}
          title="Избриши рецепт?"
          message={editingRecipe?.name ?? ''}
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

export default MyRecipeFormScreen;

const makeStyles = (c: AppColors) => StyleSheet.create({
  root: { flex: 1, backgroundColor: c.background },
  safe: { flex: 1, backgroundColor: 'transparent' },
  flex: { flex: 1 },
  headerRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 20,
    paddingTop: 16,
    paddingBottom: 12,
  },
  backButton: { padding: 2 },
  heading: {
    fontFamily: FONTS.headingBold,
    fontSize: FONTS.sizes.lg,
    color: c.text,
  },
  scrollContent: {
    paddingHorizontal: 20,
    paddingBottom: 24,
  },
  imagePickerWrap: {
    marginBottom: SPACING.md,
  },
  imagePickerPreview: {
    width: '100%',
    height: 160,
    borderRadius: BORDER_RADIUS.lg,
    backgroundColor: c.surfaceHigh,
  },
  imagePickerEmpty: {
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 1,
    borderColor: c.border,
    borderStyle: 'dashed',
    gap: 6,
  },
  imagePickerEmptyText: {
    fontFamily: FONTS.body,
    fontSize: FONTS.sizes.xs,
    color: c.textMuted,
  },
  macroRow: {
    flexDirection: 'row',
    gap: SPACING.sm,
  },
  macroInput: {
    flex: 1,
  },
  macroHelper: {
    fontFamily: FONTS.body,
    fontSize: FONTS.sizes.xs,
    color: c.textSecondary,
    marginTop: SPACING.xs,
    marginBottom: SPACING.md,
  },
  deleteBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: SPACING.xs,
    minHeight: 44,
    paddingHorizontal: SPACING.md,
    borderRadius: BORDER_RADIUS.lg,
    borderWidth: 1,
    borderColor: c.error,
    marginTop: SPACING.md,
  },
  deleteText: {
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
