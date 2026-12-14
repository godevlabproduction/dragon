/**
 * MealPlanItemFormScreen · full-screen add/edit for one meal-plan item.
 * Search a food (Пребарај) or enter one manually (Рачно), same pattern as
 * the client-facing add-meal flow. Adding (not editing) keeps the screen
 * open after a successful save so the trainer can add several meals in a row.
 */

import React, { useCallback, useState } from 'react';
import { View, Text, StyleSheet, TouchableOpacity, ScrollView, FlatList, Platform, TextInput } from 'react-native';
import { KeyboardAvoidingView } from '../../components/ui/KeyboardAvoidingView';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useNavigation, useRoute, useFocusEffect, RouteProp } from '@react-navigation/native';
import { Image as ExpoImage } from 'expo-image';
import * as ImagePicker from 'expo-image-picker';
import { ChevronLeft, ImagePlus, Plus, Pencil, UtensilsCrossed, CheckCircle, X } from 'lucide-react-native';
import { Button, Input, ErrorMessage, IconButton, useToast } from '../../components/common';
import FoodListCard, { macroLine } from '../../components/nutrition/FoodListCard';
import { useMealPlanBuilder, uploadMealImage } from '../../hooks/useMealPlanBuilder';
import { useMealTemplates } from '../../hooks/useMealTemplates';
import { useFoods } from '../../hooks/useFoods';
import { useAuthContext } from '../../contexts/AuthContext';
import { RootStackParamList } from '../../navigation/types';
import { FONTS, SPACING, BORDER_RADIUS } from '../../utils/constants';
import { useTheme } from '../../theme/ThemeContext';
import { AmbientBackground } from '../../components/ui/Glass';
import type { AppColors } from '../../theme/palettes';
import { Food, MealComponent, MealTemplate } from '../../types/database';
import { toUserMessage } from '../../utils/errors';

const round1 = (n: number) => Math.round(n * 10) / 10;

const MealPlanItemFormScreen: React.FC = () => {
  const navigation = useNavigation<any>();
  const route = useRoute<RouteProp<RootStackParamList, 'MealPlanItemForm'>>();
  const { planId, weekday, slot, item: editingItem } = route.params;
  const { colors } = useTheme();
  const styles = React.useMemo(() => makeStyles(colors), [colors]);
  const { user } = useAuthContext();
  const toast = useToast();
  const { addItem, updateItem } = useMealPlanBuilder();
  const { results: foodResults, search: searchFoods, loading: foodsLoading } = useFoods();
  const { templates, refetch: refetchTemplates } = useMealTemplates();

  // MealTemplateForm mutates meal_templates directly · refetch whenever
  // this screen regains focus so a newly created/edited meal shows up.
  useFocusEffect(
    useCallback(() => {
      refetchTemplates();
    }, [refetchTemplates])
  );

  const [addMode, setAddMode] = useState<'templates' | 'search' | 'manual'>(
    editingItem ? 'manual' : 'templates'
  );
  const [templateQuery, setTemplateQuery] = useState('');
  const [addedTemplateIds, setAddedTemplateIds] = useState<Set<string>>(new Set());
  const [name, setName] = useState(editingItem?.name ?? '');
  const [calories, setCalories] = useState(editingItem ? String(editingItem.calories) : '');
  const [protein, setProtein] = useState(editingItem?.protein_g != null ? String(editingItem.protein_g) : '');
  const [carbs, setCarbs] = useState(editingItem?.carbs_g != null ? String(editingItem.carbs_g) : '');
  const [fat, setFat] = useState(editingItem?.fat_g != null ? String(editingItem.fat_g) : '');
  const [notes, setNotes] = useState(editingItem?.notes ?? '');
  // Bug (22 Aug 2026): this form never had a field for prep_notes (the
  // coach's actual cooking instructions) — only "Белешка" (the separate,
  // short `notes` column). prep_notes only ever got set as a byproduct of
  // picking a saved meal template (see the template-pick handler below);
  // once an item existed, this screen could never show or edit it again,
  // matching web's identical gap in MealPlansPage.tsx's MealEditor.
  const [prepNotes, setPrepNotes] = useState(editingItem?.prep_notes ?? '');
  const [imageUrl, setImageUrl] = useState<string | null>(editingItem?.image_url ?? null);
  const [uploadingImage, setUploadingImage] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const [addedCount, setAddedCount] = useState(0);

  const [foodQuery, setFoodQuery] = useState('');
  const [selectedFood, setSelectedFood] = useState<Food | null>(null);
  const [grams, setGrams] = useState('100');

  // Ingredient breakdown for this specific plan item — independent copy of
  // whatever template it came from (if any), fully editable per-instance
  // per-grams so a client can get a bigger/smaller portion without
  // touching the shared meal_templates row.
  const [components, setComponents] = useState<MealComponent[]>(editingItem?.components ?? []);
  const [compQuery, setCompQuery] = useState('');
  const [compPicked, setCompPicked] = useState<Food | null>(null);
  const [compGrams, setCompGrams] = useState('100');
  const { results: compResults, search: searchCompFoods, loading: compFoodsLoading } = useFoods();

  const componentTotals = React.useMemo(
    () =>
      components.reduce(
        (acc, c) => ({
          kcal: acc.kcal + c.kcal,
          protein: acc.protein + c.protein,
          carbs: acc.carbs + c.carbs,
          fat: acc.fat + c.fat,
        }),
        { kcal: 0, protein: 0, carbs: 0, fat: 0 }
      ),
    [components]
  );

  const addComponent = () => {
    if (!compPicked) return;
    const g = Number(compGrams.trim().replace(',', '.'));
    if (!Number.isFinite(g) || g <= 0) {
      toast.error('Внесете важечки број на грамови.');
      return;
    }
    setComponents(prev => [
      ...prev,
      {
        food_id: compPicked.id,
        name: compPicked.name_mk,
        grams: g,
        kcal: Math.round((compPicked.kcal_per_100 * g) / 100),
        protein: round1((compPicked.protein_per_100 * g) / 100),
        carbs: round1((compPicked.carbs_per_100 * g) / 100),
        fat: round1((compPicked.fat_per_100 * g) / 100),
      },
    ]);
    setCompQuery('');
    setCompPicked(null);
    setCompGrams('100');
  };

  const removeComponent = (index: number) => {
    setComponents(prev => prev.filter((_, i) => i !== index));
  };

  // Rescale one already-added ingredient to a new gram amount — derives the
  // per-100g rate from what's already stored (kcal/grams*100) rather than
  // needing a food lookup, since a component only ever keeps the absolute
  // values, not the source food's rates. Edited one row at a time (index +
  // draft text) rather than storing in-progress text on the component
  // itself, since `grams` has to stay a number for everything else that
  // reads it (display, totals).
  const [editingGramsIndex, setEditingGramsIndex] = useState<number | null>(null);
  const [editingGramsText, setEditingGramsText] = useState('');

  const commitComponentGrams = () => {
    const index = editingGramsIndex;
    const text = editingGramsText;
    setEditingGramsIndex(null);
    if (index === null) return;
    const newGrams = Number(text.trim().replace(',', '.'));
    if (!Number.isFinite(newGrams) || newGrams <= 0) return;
    setComponents(prev =>
      prev.map((c, i) => {
        if (i !== index || c.grams <= 0) return c;
        const ratio = newGrams / c.grams;
        return {
          ...c,
          grams: newGrams,
          kcal: Math.round(c.kcal * ratio),
          protein: round1(c.protein * ratio),
          carbs: round1(c.carbs * ratio),
          fat: round1(c.fat * ratio),
        };
      })
    );
  };

  const isManualMode = addMode === 'manual';

  const gramsNumber = Number(grams.trim().replace(',', '.'));
  const validGrams = grams.trim() !== '' && Number.isFinite(gramsNumber) && gramsNumber > 0;
  const computedMacros =
    selectedFood && validGrams
      ? {
          kcal: round1((selectedFood.kcal_per_100 * gramsNumber) / 100),
          protein: round1((selectedFood.protein_per_100 * gramsNumber) / 100),
          carbs: round1((selectedFood.carbs_per_100 * gramsNumber) / 100),
          fat: round1((selectedFood.fat_per_100 * gramsNumber) / 100),
        }
      : null;

  const clearFormFields = () => {
    setName('');
    setCalories('');
    setProtein('');
    setCarbs('');
    setFat('');
    setNotes('');
    setPrepNotes('');
    setImageUrl(null);
    setFoodQuery('');
    setSelectedFood(null);
    setGrams('100');
    setComponents([]);
    setCompQuery('');
    setCompPicked(null);
    setCompGrams('100');
    setFormError(null);
  };

  const handlePickMealImage = async () => {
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
      console.error('❌ Error uploading meal image:', err);
      toast.error(toUserMessage(err, 'Прикачувањето на сликата не успеа.'));
    } finally {
      setUploadingImage(false);
    }
  };

  const handleSubmitManualItem = async () => {
    const trimmedName = name.trim();
    const hasCalories = calories.trim() !== '';
    const caloriesNumber = Number(calories.trim().replace(',', '.'));

    if (!trimmedName) {
      setFormError('Внесете име на оброкот.');
      return;
    }
    if (hasCalories && (!Number.isFinite(caloriesNumber) || caloriesNumber < 0)) {
      setFormError('Внесете важечки број на калории.');
      return;
    }

    const parseMacro = (value: string): number | undefined | null => {
      if (!value.trim()) return undefined;
      const n = Number(value.trim().replace(',', '.'));
      return Number.isFinite(n) && n >= 0 ? n : null;
    };

    const proteinValue = parseMacro(protein);
    const carbsValue = parseMacro(carbs);
    const fatValue = parseMacro(fat);

    if (proteinValue === null || carbsValue === null || fatValue === null) {
      setFormError('Внесете важечки број на грамови за макронутриентите.');
      return;
    }

    setFormError(null);
    setSaving(true);

    // With ingredients added, they're the source of truth for calories/macros
    // (like meal_templates already works) — the flat fields above are only
    // authoritative when there's no breakdown.
    const hasComponents = components.length > 0;
    const caloriesValue = hasComponents ? Math.round(componentTotals.kcal) : hasCalories ? Math.round(caloriesNumber) : 0;
    const proteinFinal = hasComponents ? round1(componentTotals.protein) : proteinValue ?? null;
    const carbsFinal = hasComponents ? round1(componentTotals.carbs) : carbsValue ?? null;
    const fatFinal = hasComponents ? round1(componentTotals.fat) : fatValue ?? null;

    const result = editingItem
      ? await updateItem(editingItem.id, {
          name: trimmedName,
          calories: caloriesValue,
          protein_g: proteinFinal,
          carbs_g: carbsFinal,
          fat_g: fatFinal,
          notes: notes.trim() || null,
          prep_notes: prepNotes.trim() || null,
          image_url: imageUrl,
          components,
        })
      : await addItem({
          plan_id: planId,
          weekday,
          slot,
          name: trimmedName,
          calories: caloriesValue,
          protein_g: proteinFinal,
          carbs_g: carbsFinal,
          fat_g: fatFinal,
          notes: notes.trim() || undefined,
          prep_notes: prepNotes.trim() || undefined,
          image_url: imageUrl,
          components,
        });

    setSaving(false);

    if (result.success) {
      if (editingItem) {
        navigation.goBack();
      } else {
        clearFormFields();
        setAddedCount(c => c + 1);
      }
    } else {
      setFormError((result as { error?: string }).error || 'Неуспешно зачувување.');
    }
  };

  const handleSubmitFoodItem = async () => {
    if (!selectedFood || !computedMacros) {
      setFormError('Изберете храна и внесете важечки број на грамови.');
      return;
    }

    setFormError(null);
    setSaving(true);

    const payload = {
      name: `${selectedFood.name_mk} ${grams.trim()} г`,
      calories: Math.round(computedMacros.kcal),
      protein_g: computedMacros.protein,
      carbs_g: computedMacros.carbs,
      fat_g: computedMacros.fat,
      image_url: imageUrl,
    };

    const result = editingItem
      ? await updateItem(editingItem.id, payload)
      : await addItem({ plan_id: planId, weekday, slot, ...payload });

    setSaving(false);

    if (result.success) {
      if (editingItem) {
        navigation.goBack();
      } else {
        clearFormFields();
        setAddedCount(c => c + 1);
      }
    } else {
      setFormError((result as { error?: string }).error || 'Неуспешно зачувување.');
    }
  };

  const handleSubmitItem = () => (addMode === 'search' ? handleSubmitFoodItem() : handleSubmitManualItem());

  const filteredTemplates = React.useMemo(() => {
    const q = templateQuery.trim().toLowerCase();
    if (!q) return templates;
    return templates.filter(t => t.name.toLowerCase().includes(q));
  }, [templates, templateQuery]);

  const handlePickTemplate = async (template: MealTemplate) => {
    if (addedTemplateIds.has(template.id)) return;

    if (editingItem) {
      setSaving(true);
      const result = await updateItem(editingItem.id, {
        name: template.name,
        calories: template.calories,
        protein_g: template.protein_g,
        carbs_g: template.carbs_g,
        fat_g: template.fat_g,
        notes: null,
        prep_notes: template.prep_notes,
        image_url: template.image_url,
        components: template.components,
      });
      setSaving(false);
      if (result.success) {
        navigation.goBack();
      } else {
        toast.error((result as { error?: string }).error || 'Неуспешно зачувување.');
      }
      return;
    }

    const result = await addItem({
      plan_id: planId,
      weekday,
      slot,
      name: template.name,
      calories: template.calories,
      protein_g: template.protein_g,
      carbs_g: template.carbs_g,
      fat_g: template.fat_g,
      prep_notes: template.prep_notes,
      image_url: template.image_url,
      components: template.components,
    });
    if (result.success) {
      setAddedTemplateIds(prev => new Set(prev).add(template.id));
      setAddedCount(c => c + 1);
    } else {
      toast.error((result as { error?: string }).error || 'Неуспешно зачувување.');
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
        <Text style={styles.heading}>{editingItem ? 'Уреди оброк' : 'Додади оброк'}</Text>
        <View style={styles.spacer} />
      </View>

      <View style={styles.segmentRow}>
        <TouchableOpacity
          style={[styles.segmentButton, addMode === 'templates' && styles.segmentButtonActive]}
          onPress={() => setAddMode('templates')}
          activeOpacity={0.7}
          accessibilityRole="button"
          accessibilityLabel="Пребарај оброци"
        >
          <Text style={[styles.segmentText, addMode === 'templates' && styles.segmentTextActive]}>Оброци</Text>
        </TouchableOpacity>
        <TouchableOpacity
          style={[styles.segmentButton, addMode === 'search' && styles.segmentButtonActive]}
          onPress={() => setAddMode('search')}
          activeOpacity={0.7}
          accessibilityRole="button"
          accessibilityLabel="Пребарај состојки"
        >
          <Text style={[styles.segmentText, addMode === 'search' && styles.segmentTextActive]}>Состојки</Text>
        </TouchableOpacity>
        <TouchableOpacity
          style={[styles.segmentButton, addMode === 'manual' && styles.segmentButtonActive]}
          onPress={() => setAddMode('manual')}
          activeOpacity={0.7}
          accessibilityRole="button"
          accessibilityLabel="Рачен внес"
        >
          <Text style={[styles.segmentText, addMode === 'manual' && styles.segmentTextActive]}>Рачно</Text>
        </TouchableOpacity>
      </View>

      {addMode === 'templates' ? (
        <View style={styles.templatesBody}>
          <View style={styles.templatesSearchRow}>
            <Input
              placeholder="Пребарај оброк…"
              value={templateQuery}
              onChangeText={setTemplateQuery}
              containerStyle={styles.templatesSearchInput}
            />
            <IconButton
              label="Нов оброк"
              onPress={() => navigation.navigate('MealTemplateForm', {})}
              size={44}
              style={styles.newTemplateBtn}
            >
              <Plus size={20} color={colors.onPrimary} />
            </IconButton>
          </View>

          {!editingItem && addedCount > 0 && (
            <Text style={styles.addedNote}>
              Додадено: {addedCount} {addedCount === 1 ? 'оброк' : 'оброци'}
            </Text>
          )}

          <FlatList
            data={filteredTemplates}
            keyExtractor={t => t.id}
            numColumns={2}
            columnWrapperStyle={styles.templatesColumns}
            contentContainerStyle={styles.templatesListContent}
            keyboardShouldPersistTaps="handled"
            showsVerticalScrollIndicator={false}
            ListEmptyComponent={
              <Text style={styles.macroHelper}>
                {templates.length === 0 ? 'Нема зачувани оброци · додади го првиот со „+“.' : 'Нема резултати.'}
              </Text>
            }
            renderItem={({ item }) => {
              const added = addedTemplateIds.has(item.id);
              return (
                <TouchableOpacity
                  style={[styles.templateCard, added && styles.templateCardAdded]}
                  onPress={() => handlePickTemplate(item)}
                  disabled={added}
                  activeOpacity={0.7}
                  accessibilityRole="button"
                  accessibilityLabel={`Додади ${item.name}`}
                >
                  <View style={styles.templateCardImageWrap}>
                    {item.image_url ? (
                      <ExpoImage
                        source={{ uri: item.image_url }}
                        style={styles.templateCardImage}
                        contentFit="cover"
                        cachePolicy="memory-disk"
                        recyclingKey={item.id}
                      />
                    ) : (
                      <View style={[styles.templateCardImage, styles.templateThumbEmpty]}>
                        <UtensilsCrossed size={24} color={colors.textMuted} />
                      </View>
                    )}
                    <View style={styles.templateCardBadge}>
                      {added ? <CheckCircle size={16} color={colors.success} /> : <Plus size={16} color={colors.onPrimary} />}
                    </View>
                    <TouchableOpacity
                      style={styles.templateEditBadge}
                      onPress={() => navigation.navigate('MealTemplateForm', { template: item })}
                      hitSlop={6}
                      accessibilityRole="button"
                      accessibilityLabel={`Измени ${item.name}`}
                    >
                      <Pencil size={13} color="#fff" />
                    </TouchableOpacity>
                  </View>
                  <Text style={styles.templateName} numberOfLines={2}>{item.name}</Text>
                  <Text style={styles.templateMeta} numberOfLines={1}>{item.calories} кал</Text>
                </TouchableOpacity>
              );
            }}
          />
        </View>
      ) : (
      <ScrollView
        style={styles.scroll}
        contentContainerStyle={styles.scrollContent}
        keyboardShouldPersistTaps="handled"
        showsVerticalScrollIndicator={false}
      >
        <TouchableOpacity
          style={styles.imagePickerWrap}
          onPress={handlePickMealImage}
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

        {isManualMode ? (
          <>
            <Input label="Име" required value={name} onChangeText={setName} placeholder="пр. Овесна каша" />
            <Input
              label="Калории"
              value={components.length > 0 ? String(Math.round(componentTotals.kcal)) : calories}
              onChangeText={setCalories}
              editable={components.length === 0}
              placeholder="незадолжително"
              keyboardType="numeric"
            />
            <View style={styles.macroRow}>
              <Input
                label="П (г)"
                value={components.length > 0 ? String(round1(componentTotals.protein)) : protein}
                onChangeText={setProtein}
                editable={components.length === 0}
                keyboardType="numeric"
                containerStyle={styles.macroInput}
              />
              <Input
                label="Ј (г)"
                value={components.length > 0 ? String(round1(componentTotals.carbs)) : carbs}
                onChangeText={setCarbs}
                editable={components.length === 0}
                keyboardType="numeric"
                containerStyle={styles.macroInput}
              />
              <Input
                label="М (г)"
                value={components.length > 0 ? String(round1(componentTotals.fat)) : fat}
                onChangeText={setFat}
                editable={components.length === 0}
                keyboardType="numeric"
                containerStyle={styles.macroInput}
              />
            </View>
            {components.length > 0 && (
              <Text style={styles.macroHelper}>Калориите и макросите се пресметани од состојките подолу.</Text>
            )}

            <Text style={styles.composerLabel}>Состојки</Text>
            {components.map((c, i) => (
              <View key={`${c.food_id}-${i}`} style={styles.componentRow}>
                <View style={styles.componentInfo}>
                  <Text style={styles.componentName} numberOfLines={1}>{c.name}</Text>
                  <Text style={styles.componentMeta}>{c.kcal} кал</Text>
                </View>
                <View style={styles.componentGramsWrap}>
                  <TextInput
                    style={styles.componentGramsInput}
                    value={editingGramsIndex === i ? editingGramsText : String(c.grams)}
                    onFocus={() => {
                      setEditingGramsIndex(i);
                      setEditingGramsText(String(c.grams));
                    }}
                    onChangeText={setEditingGramsText}
                    onBlur={commitComponentGrams}
                    keyboardType="numeric"
                    selectTextOnFocus
                  />
                  <Text style={styles.componentGramsUnit}>г</Text>
                </View>
                <TouchableOpacity
                  onPress={() => removeComponent(i)}
                  hitSlop={8}
                  accessibilityRole="button"
                  accessibilityLabel={`Отстрани ${c.name}`}
                >
                  <X size={18} color={colors.textMuted} />
                </TouchableOpacity>
              </View>
            ))}

            <Input
              placeholder="Пребарај состојка…"
              value={compQuery}
              onChangeText={text => {
                setCompQuery(text);
                setCompPicked(null);
                searchCompFoods(text);
              }}
            />
            {!compPicked && compQuery.trim().length >= 2 && (
              <View style={styles.foodResults}>
                {compFoodsLoading && <Text style={styles.macroHelper}>Пребарување...</Text>}
                {!compFoodsLoading && compResults.length === 0 && (
                  <Text style={styles.macroHelper}>Нема резултати.</Text>
                )}
                {compResults.map(food => (
                  <FoodListCard
                    key={food.id}
                    title={food.name_mk}
                    macros={`${macroLine({
                      calories: food.kcal_per_100,
                      protein_g: food.protein_per_100,
                      carbs_g: food.carbs_per_100,
                      fat_g: food.fat_per_100,
                    })} · на 100 г`}
                    onPress={() => {
                      setCompPicked(food);
                      setCompGrams('100');
                    }}
                    accessibilityLabel={`Избери ${food.name_mk}`}
                    trailing={<Plus size={17} color={colors.primary} />}
                  />
                ))}
              </View>
            )}
            {compPicked && (
              <View style={styles.selectedFoodBox}>
                <View style={styles.selectedFoodHeader}>
                  <Text style={styles.selectedFoodName}>{compPicked.name_mk}</Text>
                  <TouchableOpacity
                    onPress={() => setCompPicked(null)}
                    activeOpacity={0.7}
                    accessibilityRole="button"
                    accessibilityLabel="Промени состојка"
                  >
                    <Text style={styles.changeFoodText}>Промени</Text>
                  </TouchableOpacity>
                </View>
                <Input label="Грами" value={compGrams} onChangeText={setCompGrams} keyboardType="numeric" placeholder="100" />
                <Button title="Додади состојка" onPress={addComponent} variant="secondary" fullWidth style={{ marginTop: SPACING.sm }} />
              </View>
            )}

            <Input
              label="Белешка"
              value={notes}
              onChangeText={setNotes}
              placeholder="незадолжително"
              multiline
              numberOfLines={2}
            />
            <Input
              label="Начин на подготовка"
              value={prepNotes}
              onChangeText={setPrepNotes}
              placeholder="незадолжително · чекори за подготовка на оброкот"
              multiline
              numberOfLines={3}
            />
          </>
        ) : (
          <>
            <Input
              placeholder="Пребарај храна…"
              value={foodQuery}
              onChangeText={text => {
                setFoodQuery(text);
                setSelectedFood(null);
                searchFoods(text);
              }}
            />

            {!selectedFood && foodQuery.trim().length >= 2 && (
              <View style={styles.foodResults}>
                {foodsLoading && <Text style={styles.macroHelper}>Пребарување...</Text>}
                {!foodsLoading && foodResults.length === 0 && (
                  <Text style={styles.macroHelper}>Нема резултати.</Text>
                )}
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
                    onPress={() => {
                      setSelectedFood(food);
                      setGrams('100');
                    }}
                    accessibilityLabel={`Избери ${food.name_mk}`}
                    trailing={<Plus size={17} color={colors.primary} />}
                  />
                ))}
              </View>
            )}

            {selectedFood && (
              <View style={styles.selectedFoodBox}>
                <View style={styles.selectedFoodHeader}>
                  <Text style={styles.selectedFoodName}>{selectedFood.name_mk}</Text>
                  <TouchableOpacity
                    onPress={() => setSelectedFood(null)}
                    activeOpacity={0.7}
                    accessibilityRole="button"
                    accessibilityLabel="Промени храна"
                  >
                    <Text style={styles.changeFoodText}>Промени</Text>
                  </TouchableOpacity>
                </View>
                <Input label="Грами" value={grams} onChangeText={setGrams} keyboardType="numeric" placeholder="100" />
                {computedMacros ? (
                  <Text style={styles.computedLine}>
                    {computedMacros.kcal} кал · П {computedMacros.protein} г · Ј {computedMacros.carbs} г · М{' '}
                    {computedMacros.fat} г
                  </Text>
                ) : (
                  <Text style={styles.macroHelper}>Внесете важечки број на грамови.</Text>
                )}
              </View>
            )}
          </>
        )}

        {formError && <ErrorMessage message={formError} />}

        {!editingItem && addedCount > 0 && (
          <Text style={styles.addedNote}>
            Додадено: {addedCount} {addedCount === 1 ? 'оброк' : 'оброци'}
          </Text>
        )}
      </ScrollView>
      )}

      {addMode !== 'templates' && (
        <View style={styles.footer}>
          <Button
            title="Зачувај"
            onPress={handleSubmitItem}
            variant="primary"
            fullWidth
            loading={saving}
            disabled={addMode === 'search' && (!selectedFood || !computedMacros)}
          />
        </View>
      )}
      </KeyboardAvoidingView>
      </SafeAreaView>
    </View>
  );
};

export default MealPlanItemFormScreen;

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
  segmentRow: {
    flexDirection: 'row',
    marginHorizontal: 20,
    backgroundColor: c.surface,
    borderRadius: BORDER_RADIUS.lg,
    padding: SPACING.xs,
    marginBottom: SPACING.md,
  },
  segmentButton: {
    flex: 1,
    paddingVertical: SPACING.sm,
    borderRadius: BORDER_RADIUS.md,
    alignItems: 'center',
  },
  segmentButtonActive: {
    backgroundColor: c.surfaceHighest,
  },
  segmentText: {
    fontFamily: FONTS.bodyMedium,
    fontSize: FONTS.sizes.sm,
    color: c.textMuted,
  },
  templatesBody: {
    flex: 1,
    paddingHorizontal: 20,
  },
  templatesSearchRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: SPACING.sm,
    marginBottom: SPACING.sm,
  },
  templatesSearchInput: {
    flex: 1,
    marginBottom: 0,
  },
  newTemplateBtn: {
    backgroundColor: c.primary,
    borderRadius: BORDER_RADIUS.full,
  },
  templatesListContent: {
    paddingBottom: 24,
  },
  templatesColumns: {
    gap: SPACING.sm,
  },
  templateCard: {
    flex: 1,
    marginBottom: SPACING.sm,
    backgroundColor: c.surface,
    borderWidth: 1,
    borderColor: c.border,
    borderRadius: BORDER_RADIUS.xl,
    overflow: 'hidden',
    paddingBottom: SPACING.sm,
  },
  templateCardAdded: {
    borderColor: c.success,
  },
  templateCardImageWrap: {
    width: '100%',
    aspectRatio: 4 / 3,
    marginBottom: SPACING.xs,
  },
  templateCardImage: {
    width: '100%',
    height: '100%',
    backgroundColor: c.surfaceHigh,
  },
  templateThumbEmpty: {
    alignItems: 'center',
    justifyContent: 'center',
  },
  templateCardBadge: {
    position: 'absolute',
    top: 8,
    right: 8,
    width: 26,
    height: 26,
    borderRadius: 13,
    backgroundColor: 'rgba(0,0,0,0.55)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  templateEditBadge: {
    position: 'absolute',
    top: 8,
    left: 8,
    width: 24,
    height: 24,
    borderRadius: 12,
    backgroundColor: 'rgba(0,0,0,0.55)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  templateName: {
    fontFamily: FONTS.bodyMedium,
    fontSize: FONTS.sizes.sm,
    color: c.text,
    paddingHorizontal: SPACING.sm,
  },
  templateMeta: {
    fontFamily: FONTS.body,
    fontSize: FONTS.sizes.xxs,
    color: c.textMuted,
    marginTop: 1,
    paddingHorizontal: SPACING.sm,
    fontVariant: ['tabular-nums'],
  },
  segmentTextActive: {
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
    color: c.textMuted,
    marginTop: -SPACING.sm,
    marginBottom: SPACING.md,
  },
  composerLabel: {
    fontFamily: FONTS.bodyBold,
    fontSize: FONTS.sizes.xs,
    letterSpacing: 0.5,
    color: c.textMuted,
    textTransform: 'uppercase',
    marginBottom: SPACING.sm,
  },
  componentRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    backgroundColor: c.surface,
    borderRadius: BORDER_RADIUS.md,
    borderWidth: 1,
    borderColor: c.border,
    paddingVertical: SPACING.sm,
    paddingHorizontal: SPACING.md,
    marginBottom: SPACING.xs,
  },
  componentInfo: {
    flex: 1,
    marginRight: SPACING.sm,
  },
  componentName: {
    fontFamily: FONTS.bodyMedium,
    fontSize: FONTS.sizes.sm,
    color: c.text,
  },
  componentMeta: {
    fontFamily: FONTS.body,
    fontSize: FONTS.sizes.xxs,
    color: c.textMuted,
    marginTop: 1,
    fontVariant: ['tabular-nums'],
  },
  componentGramsWrap: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    marginRight: SPACING.md,
  },
  componentGramsInput: {
    width: 48,
    paddingVertical: 4,
    paddingHorizontal: 6,
    borderRadius: BORDER_RADIUS.sm,
    borderWidth: 1,
    borderColor: c.border,
    backgroundColor: c.surfaceHigh,
    color: c.text,
    fontFamily: FONTS.bodyMedium,
    fontSize: FONTS.sizes.sm,
    textAlign: 'center',
    fontVariant: ['tabular-nums'],
  },
  componentGramsUnit: {
    fontFamily: FONTS.body,
    fontSize: FONTS.sizes.xs,
    color: c.textMuted,
  },
  foodResults: {
    marginBottom: SPACING.md,
    gap: SPACING.sm,
  },
  selectedFoodBox: {
    backgroundColor: c.surface,
    borderRadius: BORDER_RADIUS.lg,
    padding: SPACING.md,
    marginBottom: SPACING.md,
  },
  selectedFoodHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: SPACING.sm,
  },
  selectedFoodName: {
    flex: 1,
    fontFamily: FONTS.bodyMedium,
    fontSize: FONTS.sizes.md,
    color: c.text,
    marginRight: SPACING.sm,
  },
  changeFoodText: {
    fontFamily: FONTS.bodyMedium,
    fontSize: FONTS.sizes.xs,
    color: c.primary,
  },
  computedLine: {
    fontFamily: FONTS.bodyMedium,
    fontSize: FONTS.sizes.sm,
    color: c.text,
    marginTop: SPACING.xs,
  },
  addedNote: {
    fontFamily: FONTS.bodyMedium,
    fontSize: FONTS.sizes.xs,
    color: c.primary,
    textAlign: 'center',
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
