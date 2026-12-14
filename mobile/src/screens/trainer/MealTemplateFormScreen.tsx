/**
 * MealTemplateFormScreen · full-screen create/edit for a coach's reusable
 * meal template (name, image, prep notes, ingredient breakdown). Same
 * `meal_templates` table + shape the web Meals screen uses.
 */

import React, { useState } from 'react';
import { View, Text, StyleSheet, TouchableOpacity, ScrollView, Platform } from 'react-native';
import { KeyboardAvoidingView } from '../../components/ui/KeyboardAvoidingView';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useNavigation, useRoute, RouteProp } from '@react-navigation/native';
import { Image as ExpoImage } from 'expo-image';
import * as ImagePicker from 'expo-image-picker';
import { ChevronLeft, ImagePlus, Plus, X, Trash2 } from 'lucide-react-native';
import { Button, Input, ErrorMessage, ConfirmSheet, useToast } from '../../components/common';
import FoodListCard, { macroLine } from '../../components/nutrition/FoodListCard';
import { useMealTemplates } from '../../hooks/useMealTemplates';
import { useFoods, createFood } from '../../hooks/useFoods';
import { uploadMealImage } from '../../hooks/useMealPlanBuilder';
import { useAuthContext } from '../../contexts/AuthContext';
import { RootStackParamList } from '../../navigation/types';
import { FONTS, SPACING, BORDER_RADIUS } from '../../utils/constants';
import { useTheme } from '../../theme/ThemeContext';
import { AmbientBackground } from '../../components/ui/Glass';
import type { AppColors } from '../../theme/palettes';
import type { Food, MealComponent } from '../../types/database';
import { toUserMessage } from '../../utils/errors';

const round1 = (n: number) => Math.round(n * 10) / 10;

const MealTemplateFormScreen: React.FC = () => {
  const navigation = useNavigation<any>();
  const route = useRoute<RouteProp<RootStackParamList, 'MealTemplateForm'>>();
  const editingTemplate = route.params?.template ?? null;
  const { colors } = useTheme();
  const styles = React.useMemo(() => makeStyles(colors), [colors]);
  const { user } = useAuthContext();
  const toast = useToast();
  const { createTemplate, updateTemplate, deleteTemplate } = useMealTemplates();
  const { results: foodResults, search: searchFoods, loading: foodsLoading } = useFoods();

  const [name, setName] = useState(editingTemplate?.name ?? '');
  const [prepNotes, setPrepNotes] = useState(editingTemplate?.prep_notes ?? '');
  const [imageUrl, setImageUrl] = useState<string | null>(editingTemplate?.image_url ?? null);
  const [uploadingImage, setUploadingImage] = useState(false);
  const [components, setComponents] = useState<MealComponent[]>(editingTemplate?.components ?? []);
  const [formError, setFormError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const [deleteVisible, setDeleteVisible] = useState(false);
  const [deleting, setDeleting] = useState(false);

  // Ingredient picker
  const [query, setQuery] = useState('');
  const [picked, setPicked] = useState<Food | null>(null);
  const [grams, setGrams] = useState('100');
  const [foodFormOpen, setFoodFormOpen] = useState(false);
  const [foodForm, setFoodForm] = useState({ name: '', kcal: '', p: '', c: '', f: '' });
  const [savingFood, setSavingFood] = useState(false);

  // Templates from before the ingredient-breakdown feature (or ones only
  // ever edited via the old flat-macro forms) have components: [] — totals
  // must fall back to the template's own stored macros in that case, or
  // saving any other field (e.g. prep_notes) on one of those would silently
  // zero out its calories/macros too.
  const totals = React.useMemo(() => {
    if (components.length === 0) {
      return {
        kcal: editingTemplate?.calories ?? 0,
        protein: editingTemplate?.protein_g ?? 0,
        carbs: editingTemplate?.carbs_g ?? 0,
        fat: editingTemplate?.fat_g ?? 0,
      };
    }
    return components.reduce(
      (acc, c) => ({
        kcal: acc.kcal + c.kcal,
        protein: acc.protein + c.protein,
        carbs: acc.carbs + c.carbs,
        fat: acc.fat + c.fat,
      }),
      { kcal: 0, protein: 0, carbs: 0, fat: 0 }
    );
  }, [components, editingTemplate]);

  const resetPicker = () => {
    setQuery('');
    setPicked(null);
    setGrams('100');
    setFoodFormOpen(false);
    setFoodForm({ name: '', kcal: '', p: '', c: '', f: '' });
  };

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
    } catch (err: any) {
      toast.error(toUserMessage(err, 'Прикачувањето на сликата не успеа.'));
    } finally {
      setUploadingImage(false);
    }
  };

  const addComponent = () => {
    if (!picked) return;
    const g = Number(grams.trim().replace(',', '.'));
    if (!Number.isFinite(g) || g <= 0) {
      toast.error('Внесете важечки број на грамови.');
      return;
    }
    setComponents(prev => [
      ...prev,
      {
        food_id: picked.id,
        name: picked.name_mk,
        grams: g,
        kcal: Math.round((picked.kcal_per_100 * g) / 100),
        protein: round1((picked.protein_per_100 * g) / 100),
        carbs: round1((picked.carbs_per_100 * g) / 100),
        fat: round1((picked.fat_per_100 * g) / 100),
      },
    ]);
    resetPicker();
  };

  const removeComponent = (index: number) => {
    setComponents(prev => prev.filter((_, i) => i !== index));
  };

  const submitNewFood = async () => {
    const nm = foodForm.name.trim();
    if (!nm || !user) return;
    setSavingFood(true);
    const res = await createFood(
      {
        name_mk: nm,
        category: 'друго',
        kcal_per_100: Math.round(Number(foodForm.kcal) || 0),
        protein_per_100: round1(Number(foodForm.p) || 0),
        carbs_per_100: round1(Number(foodForm.c) || 0),
        fat_per_100: round1(Number(foodForm.f) || 0),
      },
      user.id
    );
    setSavingFood(false);
    if (res.success && res.food) {
      setPicked(res.food);
      setFoodFormOpen(false);
      setFoodForm({ name: '', kcal: '', p: '', c: '', f: '' });
    } else {
      toast.error(res.error ?? 'Не успеа додавањето на состојката.');
    }
  };

  const handleSave = async () => {
    const trimmedName = name.trim();
    if (!trimmedName) {
      setFormError('Внесете име на оброкот.');
      return;
    }
    // Only brand-new templates require at least one ingredient — there's no
    // fallback macro data for those. An existing template may legitimately
    // have been created via flat macro entry with no ingredient breakdown;
    // editing e.g. its prep notes shouldn't be blocked by that.
    if (!editingTemplate && components.length === 0) {
      setFormError('Додадете барем една состојка.');
      return;
    }
    setFormError(null);
    setSaving(true);

    const input = {
      name: trimmedName,
      calories: Math.round(totals.kcal),
      protein_g: round1(totals.protein),
      carbs_g: round1(totals.carbs),
      fat_g: round1(totals.fat),
      components,
      prep_notes: prepNotes.trim() || null,
      image_url: imageUrl,
    };

    const result = editingTemplate
      ? await updateTemplate(editingTemplate.id, input)
      : await createTemplate(input);

    setSaving(false);

    if (result.success) {
      navigation.goBack();
    } else {
      setFormError(result.error || 'Неуспешно зачувување.');
    }
  };

  const handleDelete = async () => {
    if (!editingTemplate) return;
    setDeleting(true);
    const result = await deleteTemplate(editingTemplate.id);
    setDeleting(false);
    setDeleteVisible(false);
    if (result.success) {
      navigation.goBack();
    } else {
      toast.error(result.error || 'Бришењето не успеа.');
    }
  };

  const showAddMissing = query.trim().length >= 2 && !foodsLoading && !picked && foodResults.length === 0;

  return (
    <View style={styles.root}>
      <AmbientBackground />
      <SafeAreaView style={styles.safe}>
      <KeyboardAvoidingView style={styles.flex} behavior={Platform.OS === 'ios' ? 'padding' : 'height'}>
      <View style={styles.headerRow}>
        <TouchableOpacity onPress={() => navigation.goBack()} hitSlop={8} style={styles.backButton}>
          <ChevronLeft size={26} color={colors.text} />
        </TouchableOpacity>
        <Text style={styles.heading}>{editingTemplate ? 'Измени оброк' : 'Нов оброк'}</Text>
        <View style={styles.spacer} />
      </View>

      <ScrollView style={styles.scroll} contentContainerStyle={styles.scrollContent} keyboardShouldPersistTaps="handled">
        <TouchableOpacity
          style={styles.imagePickerWrap}
          onPress={handlePickImage}
          activeOpacity={0.8}
          disabled={uploadingImage}
          accessibilityRole="button"
          accessibilityLabel="Прикачи слика на оброкот"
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

        <Input label="Име" required value={name} onChangeText={setName} placeholder="пр. Пилешки гради со ориз" />
        <Input
          label="Начин на подготовка"
          value={prepNotes ?? ''}
          onChangeText={setPrepNotes}
          placeholder="незадолжително"
          multiline
          numberOfLines={3}
        />

        <View style={styles.totalsBar}>
          <Text style={styles.totalsKcal}>
            {Math.round(totals.kcal)}
            <Text style={styles.totalsKcalUnit}> кал</Text>
          </Text>
          <Text style={styles.totalsMacros}>
            П {round1(totals.protein)}г · Ј {round1(totals.carbs)}г · М {round1(totals.fat)}г
          </Text>
        </View>

        <Text style={styles.sectionLabel}>Состојки</Text>

        {components.length > 0 && (
          <View style={styles.componentList}>
            {components.map((c, i) => (
              <View key={i} style={styles.componentRow}>
                <View style={styles.componentInfo}>
                  <Text style={styles.componentName} numberOfLines={1}>{c.name}</Text>
                  <Text style={styles.componentMeta}>
                    {c.grams}г · {macroLine({ calories: c.kcal, protein_g: c.protein, carbs_g: c.carbs, fat_g: c.fat })}
                  </Text>
                </View>
                <TouchableOpacity
                  onPress={() => removeComponent(i)}
                  hitSlop={8}
                  accessibilityRole="button"
                  accessibilityLabel={`Отстрани ${c.name}`}
                >
                  <Trash2 size={16} color={colors.textMuted} />
                </TouchableOpacity>
              </View>
            ))}
          </View>
        )}

        {picked ? (
          <View style={styles.pickerBox}>
            <View style={styles.pickerBoxHeader}>
              <Text style={styles.pickerBoxName}>{picked.name_mk}</Text>
              <TouchableOpacity onPress={() => setPicked(null)} accessibilityRole="button" accessibilityLabel="Промени состојка">
                <X size={18} color={colors.textMuted} />
              </TouchableOpacity>
            </View>
            <Input label="Грами" value={grams} onChangeText={setGrams} keyboardType="numeric" placeholder="100" />
            <Button title="Додади состојка" onPress={addComponent} variant="primary" fullWidth style={styles.pickerAddBtn} />
          </View>
        ) : foodFormOpen ? (
          <View style={styles.pickerBox}>
            <View style={styles.pickerBoxHeader}>
              <Text style={styles.pickerBoxName}>Нова состојка</Text>
              <TouchableOpacity onPress={() => setFoodFormOpen(false)} accessibilityRole="button" accessibilityLabel="Затвори">
                <X size={18} color={colors.textMuted} />
              </TouchableOpacity>
            </View>
            <Input
              label="Име"
              value={foodForm.name}
              onChangeText={t => setFoodForm(prev => ({ ...prev, name: t }))}
              placeholder="пр. Домашен ајвар"
            />
            <View style={styles.macroRow}>
              <Input
                label="Кал/100г"
                value={foodForm.kcal}
                onChangeText={t => setFoodForm(prev => ({ ...prev, kcal: t }))}
                keyboardType="numeric"
                containerStyle={styles.macroInput}
              />
              <Input
                label="П/100г"
                value={foodForm.p}
                onChangeText={t => setFoodForm(prev => ({ ...prev, p: t }))}
                keyboardType="numeric"
                containerStyle={styles.macroInput}
              />
              <Input
                label="Ј/100г"
                value={foodForm.c}
                onChangeText={t => setFoodForm(prev => ({ ...prev, c: t }))}
                keyboardType="numeric"
                containerStyle={styles.macroInput}
              />
              <Input
                label="М/100г"
                value={foodForm.f}
                onChangeText={t => setFoodForm(prev => ({ ...prev, f: t }))}
                keyboardType="numeric"
                containerStyle={styles.macroInput}
              />
            </View>
            <Button
              title="Додади"
              onPress={submitNewFood}
              variant="primary"
              fullWidth
              loading={savingFood}
              disabled={!foodForm.name.trim()}
              style={styles.pickerAddBtn}
            />
          </View>
        ) : (
          <>
            <Input
              placeholder="Пребарај состојка…"
              value={query}
              onChangeText={t => {
                setQuery(t);
                searchFoods(t);
              }}
            />
            {query.trim().length >= 2 && (
              <View style={styles.foodResults}>
                {foodsLoading && <Text style={styles.helperText}>Пребарување...</Text>}
                {foodResults.map(food => (
                  <FoodListCard
                    key={food.id}
                    title={food.name_mk}
                    macros={`${macroLine({
                      calories: food.kcal_per_100,
                      protein_g: food.protein_per_100,
                      carbs_g: food.carbs_per_100,
                      fat_g: food.fat_per_100,
                    })} · на 100 г`}
                    onPress={() => setPicked(food)}
                  />
                ))}
                {showAddMissing && (
                  <TouchableOpacity
                    style={styles.addMissingBtn}
                    onPress={() => setFoodFormOpen(true)}
                    activeOpacity={0.7}
                    accessibilityRole="button"
                    accessibilityLabel={`Додади „${query.trim()}“ како нова состојка`}
                  >
                    <Plus size={14} color={colors.primary} />
                    <Text style={styles.addMissingText}>Додади „{query.trim()}“ како нова состојка</Text>
                  </TouchableOpacity>
                )}
              </View>
            )}
          </>
        )}

        {formError && <ErrorMessage message={formError} />}

        {editingTemplate && (
          <Button
            title="Избриши оброк"
            onPress={() => setDeleteVisible(true)}
            variant="danger"
            fullWidth
            style={styles.deleteButton}
          />
        )}
      </ScrollView>

      <View style={styles.footer}>
        <Button title="Зачувај" onPress={handleSave} variant="primary" fullWidth loading={saving} />
      </View>

      <ConfirmSheet
        visible={deleteVisible}
        title="Избриши оброк?"
        message="Оваа акција не може да се врати."
        busy={deleting}
        onCancel={() => setDeleteVisible(false)}
        onConfirm={handleDelete}
      />
      </KeyboardAvoidingView>
      </SafeAreaView>
    </View>
  );
};

export default MealTemplateFormScreen;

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
  imagePickerWrap: {
    alignSelf: 'center',
    marginBottom: SPACING.md,
  },
  imagePickerPreview: {
    width: 96,
    height: 96,
    borderRadius: BORDER_RADIUS.lg,
    backgroundColor: c.surfaceHigh,
  },
  imagePickerEmpty: {
    alignItems: 'center',
    justifyContent: 'center',
    gap: 4,
    borderWidth: 1,
    borderColor: c.border,
    borderStyle: 'dashed',
  },
  imagePickerEmptyText: {
    fontFamily: FONTS.body,
    fontSize: FONTS.sizes.xxs,
    color: c.textMuted,
    textAlign: 'center',
    paddingHorizontal: 4,
  },
  totalsBar: {
    alignItems: 'center',
    padding: SPACING.md,
    marginTop: SPACING.sm,
    marginBottom: SPACING.md,
    backgroundColor: c.surface,
    borderWidth: 1,
    borderColor: c.border,
    borderRadius: BORDER_RADIUS.xl,
  },
  totalsKcal: {
    fontFamily: FONTS.headingBold,
    fontSize: FONTS.sizes.xxl,
    color: c.primary,
    fontVariant: ['tabular-nums'],
  },
  totalsKcalUnit: {
    fontFamily: FONTS.body,
    fontSize: FONTS.sizes.sm,
    color: c.textMuted,
  },
  totalsMacros: {
    fontFamily: FONTS.bodyMedium,
    fontSize: FONTS.sizes.sm,
    color: c.textSecondary,
    marginTop: SPACING.xs,
    fontVariant: ['tabular-nums'],
  },
  sectionLabel: {
    fontSize: FONTS.sizes.sm,
    fontFamily: FONTS.bodyMedium,
    color: c.text,
    marginBottom: SPACING.sm,
  },
  componentList: {
    gap: SPACING.xs,
    marginBottom: SPACING.md,
  },
  componentRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: SPACING.sm,
    padding: SPACING.sm,
    backgroundColor: c.surface,
    borderWidth: 1,
    borderColor: c.border,
    borderRadius: BORDER_RADIUS.lg,
  },
  componentInfo: {
    flex: 1,
    minWidth: 0,
  },
  componentName: {
    fontFamily: FONTS.bodyMedium,
    fontSize: FONTS.sizes.sm,
    color: c.text,
  },
  componentMeta: {
    fontFamily: FONTS.body,
    fontSize: FONTS.sizes.xs,
    color: c.textMuted,
    marginTop: 2,
  },
  pickerBox: {
    backgroundColor: c.surface,
    borderRadius: BORDER_RADIUS.lg,
    padding: SPACING.md,
    marginBottom: SPACING.md,
  },
  pickerBoxHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: SPACING.sm,
  },
  pickerBoxName: {
    flex: 1,
    fontFamily: FONTS.bodyMedium,
    fontSize: FONTS.sizes.md,
    color: c.text,
    marginRight: SPACING.sm,
  },
  pickerAddBtn: {
    marginTop: SPACING.sm,
  },
  macroRow: {
    flexDirection: 'row',
    gap: SPACING.xs,
  },
  macroInput: {
    flex: 1,
  },
  foodResults: {
    marginTop: SPACING.sm,
    marginBottom: SPACING.md,
    gap: SPACING.sm,
  },
  helperText: {
    fontFamily: FONTS.body,
    fontSize: FONTS.sizes.xs,
    color: c.textMuted,
  },
  addMissingBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingVertical: SPACING.sm,
    paddingHorizontal: SPACING.md,
    borderRadius: BORDER_RADIUS.lg,
    borderWidth: 1,
    borderColor: c.primary,
    alignSelf: 'flex-start',
  },
  addMissingText: {
    fontFamily: FONTS.bodyMedium,
    fontSize: FONTS.sizes.xs,
    color: c.primary,
  },
  deleteButton: {
    marginTop: SPACING.sm,
    marginBottom: SPACING.sm,
  },
  footer: {
    paddingHorizontal: 20,
    paddingTop: 10,
    paddingBottom: 30,
    borderTopWidth: 1,
    borderTopColor: c.border,
  },
});
