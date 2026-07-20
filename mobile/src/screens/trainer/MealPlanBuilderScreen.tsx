/**
 * MealPlanBuilderScreen
 *
 * Trainer-only meal-plan editor: embeddable content for the Library tab's
 * "Исхрана" segment (same pattern as ExerciseEditorScreen / ProgramBuilderScreen).
 * Lists plans, and for the selected plan shows a weekday-chip day picker with
 * the 4 meal slots (MEAL_SLOTS), each holding its items. Adding/editing an
 * item reuses the same Пребарај (food search) / Рачно (manual) sheet as the
 * client-facing NutritionScreen add-meal modal.
 */

import React, { useState } from 'react';
import {
  View,
  Text,
  StyleSheet,
  TouchableOpacity,
  ScrollView,
  Modal,
  KeyboardAvoidingView,
  Platform,
  Alert,
} from 'react-native';
import { Utensils, Plus, Pencil, Trash2, Copy, CopyPlus, Users, CheckSquare, Square } from 'lucide-react-native';
import { Button, Input, LoadingSpinner, EmptyState, ErrorMessage } from '../../components/common';
import { GlassSheet } from '../../components/ui/Glass';
import { useMealPlanBuilder } from '../../hooks/useMealPlanBuilder';
import { useFoods } from '../../hooks/useFoods';
import { supabase } from '../../services/supabase';
import { FONTS, SPACING, BORDER_RADIUS, DAYS_OF_WEEK_MK, DAYS_OF_WEEK_SHORT_MK } from '../../utils/constants';
import { useTheme } from '../../theme/ThemeContext';
import type { AppColors } from '../../theme/palettes';
import { MealPlan, MealPlanItem, MealSlot, MEAL_SLOTS, Food } from '../../types/database';

type ClientRow = { id: string; full_name: string | null; username: string; avatar_url: string | null };

const round1 = (n: number) => Math.round(n * 10) / 10;

const mealCountLabel = (count: number): string => {
  if (count === 0) return 'Нема оброци';
  if (count === 1) return '1 оброк';
  return `${count} оброци`;
};

const MealPlanBuilderScreen: React.FC = () => {
  const { plans, itemsFor, createPlan, deletePlan, addItem, updateItem, deleteItem, copyDay, copyDayToAll, duplicatePlan, assignToClients, loading } =
    useMealPlanBuilder();
  const { colors } = useTheme();
  const styles = React.useMemo(() => makeStyles(colors), [colors]);

  // Plan list / creation
  const [newPlanName, setNewPlanName] = useState('');
  const [creatingPlan, setCreatingPlan] = useState(false);
  const [selectedPlanId, setSelectedPlanId] = useState<string | null>(null);
  const [selectedWeekday, setSelectedWeekday] = useState(0);

  // Copy-day picker
  const [copyPickerVisible, setCopyPickerVisible] = useState(false);

  // Add/edit item sheet
  const [itemModalVisible, setItemModalVisible] = useState(false);
  const [editingItem, setEditingItem] = useState<MealPlanItem | null>(null);
  const [editingSlot, setEditingSlot] = useState<MealSlot | null>(null);
  const [addMode, setAddMode] = useState<'search' | 'manual'>('search');
  const [name, setName] = useState('');
  const [calories, setCalories] = useState('');
  const [protein, setProtein] = useState('');
  const [carbs, setCarbs] = useState('');
  const [fat, setFat] = useState('');
  const [notes, setNotes] = useState('');
  const [formError, setFormError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  // Running count of items added this session (add-another flow) — resets each open.
  const [addedCount, setAddedCount] = useState(0);

  // Assign-to-clients sheet
  const [assignModalVisible, setAssignModalVisible] = useState(false);
  const [clients, setClients] = useState<ClientRow[]>([]);
  const [clientsLoading, setClientsLoading] = useState(false);
  const [selectedClientIds, setSelectedClientIds] = useState<string[]>([]);
  const [assigning, setAssigning] = useState(false);

  const { results: foodResults, search: searchFoods, loading: foodsLoading } = useFoods();
  const [foodQuery, setFoodQuery] = useState('');
  const [selectedFood, setSelectedFood] = useState<Food | null>(null);
  const [grams, setGrams] = useState('100');

  const selectedPlan = plans.find(p => p.id === selectedPlanId) ?? null;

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

  const handleCreatePlan = async () => {
    const trimmed = newPlanName.trim();
    if (!trimmed) return;
    setCreatingPlan(true);
    const result = await createPlan(trimmed);
    setCreatingPlan(false);
    if (result.success) {
      setNewPlanName('');
    } else {
      Alert.alert('Грешка', result.error || 'Не успеа креирањето на планот.');
    }
  };

  const handleSelectPlan = (planId: string) => {
    setSelectedPlanId(prev => (prev === planId ? null : planId));
  };

  const handleDeletePlan = (plan: MealPlan) => {
    Alert.alert(
      'Избриши план?',
      `Планот „${plan.name}“ и сите негови оброци ќе бидат трајно избришани. Ако планот е доделен на клиент, доделувањето исто така ќе биде отстрането.`,
      [
        { text: 'Откажи', style: 'cancel' },
        {
          text: 'Избриши',
          style: 'destructive',
          onPress: async () => {
            const result = await deletePlan(plan.id);
            if (result.success) {
              if (selectedPlanId === plan.id) setSelectedPlanId(null);
            } else {
              Alert.alert('Грешка', 'Не успеа бришењето на планот.');
            }
          },
        },
      ]
    );
  };

  const handleCopyDay = (fromWeekday: number) => {
    if (!selectedPlan) return;
    setCopyPickerVisible(false);
    Alert.alert(
      'Копирај ден?',
      `Ова ќе ги замени сите оброци за ${DAYS_OF_WEEK_MK[selectedWeekday]} со оброците од ${DAYS_OF_WEEK_MK[fromWeekday]}.`,
      [
        { text: 'Откажи', style: 'cancel' },
        {
          text: 'Копирај',
          style: 'destructive',
          onPress: async () => {
            const result = await copyDay(selectedPlan.id, fromWeekday, selectedWeekday);
            if (!result.success) Alert.alert('Грешка', result.error || 'Не успеа копирањето.');
          },
        },
      ]
    );
  };

  // Clears the input fields but keeps addMode + slot context (used for add-another).
  const clearFormFields = () => {
    setName('');
    setCalories('');
    setProtein('');
    setCarbs('');
    setFat('');
    setNotes('');
    setFoodQuery('');
    setSelectedFood(null);
    setGrams('100');
    setFormError(null);
  };

  const handleCopyDayToAll = () => {
    if (!selectedPlan) return;
    Alert.alert(
      'На сите денови?',
      'Оброците од овој ден ќе се применат на сите денови и ќе ги заменат постоечките.',
      [
        { text: 'Откажи', style: 'cancel' },
        {
          text: 'Примени',
          style: 'destructive',
          onPress: async () => {
            const result = await copyDayToAll(selectedPlan.id, selectedWeekday);
            if (!result.success) Alert.alert('Грешка', result.error || 'Не успеа копирањето.');
          },
        },
      ]
    );
  };

  const handleDuplicatePlan = async (plan: MealPlan) => {
    const result = await duplicatePlan(plan.id);
    if (result.success && result.planId) {
      setSelectedPlanId(result.planId);
    } else {
      Alert.alert('Грешка', result.error || 'Не успеа копирањето на планот.');
    }
  };

  const handleOpenAssign = async () => {
    if (!selectedPlan) return;
    setSelectedClientIds([]);
    setAssignModalVisible(true);
    setClientsLoading(true);
    const { data, error } = await supabase
      .from('profiles')
      .select('id, full_name, username, avatar_url')
      .eq('is_trainer', false)
      .order('full_name');
    setClientsLoading(false);
    if (error) {
      Alert.alert('Грешка', 'Не успеа вчитувањето на клиентите.');
      return;
    }
    setClients((data ?? []) as ClientRow[]);
  };

  const toggleClient = (id: string) => {
    setSelectedClientIds(prev =>
      prev.includes(id) ? prev.filter(x => x !== id) : [...prev, id]
    );
  };

  const handleAssignToClients = async () => {
    if (!selectedPlan || selectedClientIds.length === 0) return;
    setAssigning(true);
    const result = await assignToClients(selectedPlan.id, selectedClientIds);
    setAssigning(false);
    if (result.success) {
      setAssignModalVisible(false);
      Alert.alert('Готово', `Планот е доделен на ${result.assigned} клиенти.`);
    } else {
      Alert.alert('Грешка', result.error || 'Не успеа доделувањето.');
    }
  };

  const resetItemForm = () => {
    setAddMode('search');
    clearFormFields();
  };

  const handleOpenAdd = (slot: MealSlot) => {
    resetItemForm();
    setEditingItem(null);
    setEditingSlot(slot);
    setAddedCount(0);
    setItemModalVisible(true);
  };

  const handleOpenEdit = (item: MealPlanItem) => {
    resetItemForm();
    setAddMode('manual');
    setAddedCount(0);
    setEditingItem(item);
    setEditingSlot(item.slot);
    setName(item.name);
    setCalories(String(item.calories));
    setProtein(item.protein_g != null ? String(item.protein_g) : '');
    setCarbs(item.carbs_g != null ? String(item.carbs_g) : '');
    setFat(item.fat_g != null ? String(item.fat_g) : '');
    setNotes(item.notes ?? '');
    setItemModalVisible(true);
  };

  const handleCloseItemModal = () => {
    setItemModalVisible(false);
    setEditingItem(null);
    setEditingSlot(null);
    setAddedCount(0);
    resetItemForm();
  };

  const handleDeleteItem = (item: MealPlanItem) => {
    Alert.alert('Избриши оброк?', undefined, [
      { text: 'Откажи', style: 'cancel' },
      {
        text: 'Избриши',
        style: 'destructive',
        onPress: async () => {
          const result = await deleteItem(item.id);
          if (!result.success) Alert.alert('Грешка', 'Не успеа бришењето.');
        },
      },
    ]);
  };

  const handleSubmitManualItem = async () => {
    if (!selectedPlan || !editingSlot) return;

    const trimmedName = name.trim();
    // users type '350,5' — normalize the decimal comma to a dot before Number()
    const hasCalories = calories.trim() !== '';
    const caloriesNumber = Number(calories.trim().replace(',', '.'));

    // Only Име is required. Калории optional (→ 0). Macros optional.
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

    const caloriesValue = hasCalories ? Math.round(caloriesNumber) : 0;

    const result = editingItem
      ? await updateItem(editingItem.id, {
          name: trimmedName,
          calories: caloriesValue,
          protein_g: proteinValue ?? null,
          carbs_g: carbsValue ?? null,
          fat_g: fatValue ?? null,
          notes: notes.trim() || null,
        })
      : await addItem({
          plan_id: selectedPlan.id,
          weekday: selectedWeekday,
          slot: editingSlot,
          name: trimmedName,
          calories: caloriesValue,
          protein_g: proteinValue ?? null,
          carbs_g: carbsValue ?? null,
          fat_g: fatValue ?? null,
          notes: notes.trim() || undefined,
        });

    setSaving(false);

    if (result.success) {
      if (editingItem) {
        handleCloseItemModal();
      } else {
        // Add-another: keep the sheet + slot context open, clear the fields.
        clearFormFields();
        setAddedCount(c => c + 1);
      }
    } else {
      setFormError((result as { error?: string }).error || 'Неуспешно зачувување.');
    }
  };

  const handleSubmitFoodItem = async () => {
    if (!selectedPlan || !editingSlot || !selectedFood || !computedMacros) {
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
    };

    const result = editingItem
      ? await updateItem(editingItem.id, payload)
      : await addItem({
          plan_id: selectedPlan.id,
          weekday: selectedWeekday,
          slot: editingSlot,
          ...payload,
        });

    setSaving(false);

    if (result.success) {
      if (editingItem) {
        handleCloseItemModal();
      } else {
        clearFormFields();
        setAddedCount(c => c + 1);
      }
    } else {
      setFormError((result as { error?: string }).error || 'Неуспешно зачувување.');
    }
  };

  const handleSubmitItem = () => (addMode === 'search' ? handleSubmitFoodItem() : handleSubmitManualItem());

  const isManualMode = addMode === 'manual';

  return (
    <View style={styles.container}>
      <ScrollView contentContainerStyle={styles.scrollContent} keyboardShouldPersistTaps="handled">
        <Text style={styles.header}>Планови за исхрана</Text>

        <View style={styles.newPlanCard}>
          <Input
            placeholder="Име на нов план"
            value={newPlanName}
            onChangeText={setNewPlanName}
            containerStyle={styles.newPlanInput}
          />
          <Button
            title="Нов план"
            onPress={handleCreatePlan}
            variant="primary"
            loading={creatingPlan}
            disabled={!newPlanName.trim()}
            fullWidth
          />
        </View>

        {loading ? (
          <LoadingSpinner text="Вчитување..." />
        ) : plans.length === 0 ? (
          <EmptyState
            iconElement={<Utensils size={40} color={colors.textMuted} />}
            title="Нема планови за исхрана"
            description="Креирајте го првиот план погоре."
          />
        ) : (
          <View style={styles.planList}>
            {plans.map(plan => {
              const selected = plan.id === selectedPlanId;
              return (
                <TouchableOpacity
                  key={plan.id}
                  style={[styles.planRow, selected && styles.planRowSelected]}
                  onPress={() => handleSelectPlan(plan.id)}
                  activeOpacity={0.7}
                  accessibilityRole="button"
                  accessibilityLabel={`Отвори план ${plan.name}`}
                >
                  <View style={styles.planRowInfo}>
                    <Text style={[styles.planRowName, selected && styles.planRowNameSelected]} numberOfLines={1}>
                      {plan.name}
                    </Text>
                    <Text style={styles.planRowMeta}>{mealCountLabel(itemsFor(plan.id).length)}</Text>
                  </View>
                  <TouchableOpacity
                    onPress={() => handleDuplicatePlan(plan)}
                    style={styles.planDeleteButton}
                    hitSlop={8}
                    accessibilityRole="button"
                    accessibilityLabel={`Копирај план ${plan.name}`}
                  >
                    <CopyPlus size={18} color={colors.textMuted} />
                  </TouchableOpacity>
                  <TouchableOpacity
                    onPress={() => handleDeletePlan(plan)}
                    style={styles.planDeleteButton}
                    hitSlop={8}
                    accessibilityRole="button"
                    accessibilityLabel={`Избриши план ${plan.name}`}
                  >
                    <Trash2 size={18} color={colors.textMuted} />
                  </TouchableOpacity>
                </TouchableOpacity>
              );
            })}
          </View>
        )}

        {selectedPlan && (
          <View style={styles.editorSection}>
            <ScrollView
              horizontal
              showsHorizontalScrollIndicator={false}
              contentContainerStyle={styles.weekdayRow}
            >
              {DAYS_OF_WEEK_SHORT_MK.map((label, idx) => {
                const active = idx === selectedWeekday;
                return (
                  <TouchableOpacity
                    key={idx}
                    style={[styles.weekdayChip, active && styles.weekdayChipActive]}
                    onPress={() => setSelectedWeekday(idx)}
                    activeOpacity={0.7}
                    accessibilityRole="button"
                    accessibilityLabel={DAYS_OF_WEEK_MK[idx]}
                  >
                    <Text style={[styles.weekdayChipText, active && styles.weekdayChipTextActive]}>{label}</Text>
                  </TouchableOpacity>
                );
              })}
            </ScrollView>

            <View style={styles.dayActionsRow}>
              <TouchableOpacity
                style={styles.copyDayButton}
                onPress={() => setCopyPickerVisible(true)}
                activeOpacity={0.7}
                accessibilityRole="button"
                accessibilityLabel="Копирај ден"
              >
                <Copy size={16} color={colors.primary} />
                <Text style={styles.copyDayButtonText}>Копирај ден</Text>
              </TouchableOpacity>
              <TouchableOpacity
                style={styles.copyDayButton}
                onPress={handleCopyDayToAll}
                activeOpacity={0.7}
                accessibilityRole="button"
                accessibilityLabel="На сите денови"
              >
                <CopyPlus size={16} color={colors.primary} />
                <Text style={styles.copyDayButtonText}>На сите денови</Text>
              </TouchableOpacity>
              <TouchableOpacity
                style={styles.copyDayButton}
                onPress={handleOpenAssign}
                activeOpacity={0.7}
                accessibilityRole="button"
                accessibilityLabel="Додели на клиенти"
              >
                <Users size={16} color={colors.primary} />
                <Text style={styles.copyDayButtonText}>Додели на клиенти</Text>
              </TouchableOpacity>
            </View>

            {MEAL_SLOTS.map(slot => {
              const slotItems = itemsFor(selectedPlan.id).filter(
                i => i.weekday === selectedWeekday && i.slot === slot
              );
              return (
                <View key={slot} style={styles.slotSection}>
                  <View style={styles.slotHeaderRow}>
                    <Text style={styles.slotLabel}>{slot.toUpperCase()}</Text>
                    <TouchableOpacity
                      onPress={() => handleOpenAdd(slot)}
                      style={styles.slotAddButton}
                      activeOpacity={0.7}
                      accessibilityRole="button"
                      accessibilityLabel={`Додади оброк во ${slot}`}
                    >
                      <Plus size={14} color={colors.primary} />
                      <Text style={styles.slotAddButtonText}>Додади оброк</Text>
                    </TouchableOpacity>
                  </View>

                  {slotItems.length === 0 ? (
                    <Text style={styles.slotEmpty}>Нема оброци</Text>
                  ) : (
                    slotItems.map(item => (
                      <View key={item.id} style={styles.itemRow}>
                        <Text style={styles.itemName} numberOfLines={1}>
                          {item.name}
                        </Text>
                        <Text style={styles.itemCalories}>{item.calories} кал</Text>
                        <TouchableOpacity
                          onPress={() => handleOpenEdit(item)}
                          style={styles.itemIconButton}
                          hitSlop={8}
                          accessibilityRole="button"
                          accessibilityLabel={`Уреди ${item.name}`}
                        >
                          <Pencil size={16} color={colors.textMuted} />
                        </TouchableOpacity>
                        <TouchableOpacity
                          onPress={() => handleDeleteItem(item)}
                          style={styles.itemIconButton}
                          hitSlop={8}
                          accessibilityRole="button"
                          accessibilityLabel={`Избриши ${item.name}`}
                        >
                          <Trash2 size={16} color={colors.textMuted} />
                        </TouchableOpacity>
                      </View>
                    ))
                  )}
                </View>
              );
            })}
          </View>
        )}
      </ScrollView>

      {/* Copy-day source picker */}
      <Modal
        visible={copyPickerVisible}
        animationType="slide"
        transparent
        onRequestClose={() => setCopyPickerVisible(false)}
      >
        <View style={styles.modalOverlay}>
          <GlassSheet style={styles.modalContent}>
            <Text style={styles.modalTitle}>Копирај во {selectedPlan ? DAYS_OF_WEEK_MK[selectedWeekday] : ''}</Text>
            <Text style={styles.modalSubtitle}>Изберете од кој ден да се копираат оброците.</Text>
            <ScrollView>
              {DAYS_OF_WEEK_MK.map((dayName, idx) => {
                if (idx === selectedWeekday) return null;
                return (
                  <TouchableOpacity
                    key={idx}
                    style={styles.dayPickerRow}
                    onPress={() => handleCopyDay(idx)}
                    activeOpacity={0.7}
                  >
                    <Text style={styles.dayPickerRowText}>{dayName}</Text>
                  </TouchableOpacity>
                );
              })}
            </ScrollView>
            <Button
              title="Откажи"
              onPress={() => setCopyPickerVisible(false)}
              variant="outline"
              fullWidth
              style={styles.cancelButton}
            />
          </GlassSheet>
        </View>
      </Modal>

      {/* Add/edit item */}
      <Modal visible={itemModalVisible} animationType="slide" transparent onRequestClose={handleCloseItemModal}>
        <KeyboardAvoidingView
          style={styles.modalOverlay}
          behavior={Platform.OS === 'ios' ? 'padding' : undefined}
        >
          <GlassSheet style={styles.modalContent}>
            <Text style={styles.modalTitle}>{editingItem ? 'Уреди оброк' : 'Додади оброк'}</Text>

            <View style={styles.segmentRow}>
              <TouchableOpacity
                style={[styles.segmentButton, addMode === 'search' && styles.segmentButtonActive]}
                onPress={() => setAddMode('search')}
                activeOpacity={0.7}
                accessibilityRole="button"
                accessibilityLabel="Пребарај храна"
              >
                <Text style={[styles.segmentText, addMode === 'search' && styles.segmentTextActive]}>
                  Пребарај
                </Text>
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

            <ScrollView keyboardShouldPersistTaps="handled">
              {isManualMode ? (
                <>
                  <Input
                    label="Име"
                    required
                    value={name}
                    onChangeText={setName}
                    placeholder="пр. Овесна каша"
                  />
                  <Input
                    label="Калории"
                    value={calories}
                    onChangeText={setCalories}
                    placeholder="незадолжително"
                    keyboardType="numeric"
                  />
                  <View style={styles.macroRow}>
                    <Input
                      label="П (г)"
                      value={protein}
                      onChangeText={setProtein}
                      keyboardType="numeric"
                      containerStyle={styles.macroInput}
                    />
                    <Input
                      label="Ј (г)"
                      value={carbs}
                      onChangeText={setCarbs}
                      keyboardType="numeric"
                      containerStyle={styles.macroInput}
                    />
                    <Input
                      label="М (г)"
                      value={fat}
                      onChangeText={setFat}
                      keyboardType="numeric"
                      containerStyle={styles.macroInput}
                    />
                  </View>
                  <Input
                    label="Белешка"
                    value={notes}
                    onChangeText={setNotes}
                    placeholder="незадолжително"
                    multiline
                    numberOfLines={2}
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
                        <TouchableOpacity
                          key={food.id}
                          style={styles.foodRow}
                          onPress={() => {
                            setSelectedFood(food);
                            setGrams('100');
                          }}
                          activeOpacity={0.7}
                        >
                          <Text style={styles.foodRowName}>{food.name_mk}</Text>
                          <Text style={styles.foodRowKcal}>{food.kcal_per_100} кал / 100 г</Text>
                        </TouchableOpacity>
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
                      <Input
                        label="Грами"
                        value={grams}
                        onChangeText={setGrams}
                        keyboardType="numeric"
                        placeholder="100"
                      />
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

              <Button
                title="Зачувај"
                onPress={handleSubmitItem}
                variant="primary"
                fullWidth
                loading={saving}
                disabled={addMode === 'search' && (!selectedFood || !computedMacros)}
              />
              <Button
                title={editingItem ? 'Откажи' : 'Готово'}
                onPress={handleCloseItemModal}
                variant="outline"
                fullWidth
                style={styles.cancelButton}
              />
            </ScrollView>
          </GlassSheet>
        </KeyboardAvoidingView>
      </Modal>

      {/* Assign to clients */}
      <Modal
        visible={assignModalVisible}
        animationType="slide"
        transparent
        onRequestClose={() => setAssignModalVisible(false)}
      >
        <View style={styles.modalOverlay}>
          <GlassSheet style={styles.modalContent}>
            <Text style={styles.modalTitle}>Додели на клиенти</Text>
            <Text style={styles.modalSubtitle}>
              {selectedPlan ? `Изберете клиенти за „${selectedPlan.name}“.` : ''}
            </Text>
            {clientsLoading ? (
              <LoadingSpinner text="Вчитување..." />
            ) : clients.length === 0 ? (
              <Text style={styles.macroHelper}>Нема клиенти.</Text>
            ) : (
              <ScrollView style={styles.clientList}>
                {clients.map(client => {
                  const checked = selectedClientIds.includes(client.id);
                  const label = client.full_name?.trim() || `@${client.username}`;
                  return (
                    <TouchableOpacity
                      key={client.id}
                      style={styles.clientRow}
                      onPress={() => toggleClient(client.id)}
                      activeOpacity={0.7}
                      accessibilityRole="checkbox"
                      accessibilityState={{ checked }}
                      accessibilityLabel={label}
                    >
                      {checked ? (
                        <CheckSquare size={20} color={colors.primary} />
                      ) : (
                        <Square size={20} color={colors.textMuted} />
                      )}
                      <Text style={styles.clientRowName} numberOfLines={1}>{label}</Text>
                    </TouchableOpacity>
                  );
                })}
              </ScrollView>
            )}
            <Button
              title={selectedClientIds.length > 0 ? `Додели (${selectedClientIds.length})` : 'Додели'}
              onPress={handleAssignToClients}
              variant="primary"
              fullWidth
              loading={assigning}
              disabled={selectedClientIds.length === 0}
            />
            <Button
              title="Откажи"
              onPress={() => setAssignModalVisible(false)}
              variant="outline"
              fullWidth
              style={styles.cancelButton}
            />
          </GlassSheet>
        </View>
      </Modal>
    </View>
  );
};

export default MealPlanBuilderScreen;

const makeStyles = (c: AppColors) => StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: 'transparent',
  },
  scrollContent: {
    paddingHorizontal: 20,
    paddingBottom: 120,
  },
  header: {
    fontSize: FONTS.sizes.xxl,
    fontFamily: FONTS.heading,
    color: c.text,
    paddingTop: 20,
    marginBottom: SPACING.md,
  },
  newPlanCard: {
    padding: SPACING.md,
    borderRadius: BORDER_RADIUS.lg,
    backgroundColor: c.surface,
    borderWidth: 1,
    borderColor: c.border,
    marginBottom: SPACING.md,
  },
  newPlanInput: {
    marginBottom: 0,
  },
  planList: {
    gap: SPACING.sm,
    marginBottom: SPACING.md,
  },
  planRow: {
    flexDirection: 'row',
    alignItems: 'center',
    padding: SPACING.md,
    borderRadius: BORDER_RADIUS.lg,
    backgroundColor: c.surface,
    borderWidth: 1,
    borderColor: c.border,
  },
  planRowSelected: {
    borderColor: c.primary,
    backgroundColor: 'rgba(56, 189, 248, 0.08)',
  },
  planRowInfo: {
    flex: 1,
    marginRight: SPACING.sm,
  },
  planRowName: {
    fontFamily: FONTS.bodyBold,
    fontSize: FONTS.sizes.md,
    color: c.text,
  },
  planRowNameSelected: {
    color: c.primaryLight,
  },
  planRowMeta: {
    fontFamily: FONTS.body,
    fontSize: FONTS.sizes.xs,
    color: c.textMuted,
    marginTop: 2,
  },
  planDeleteButton: {
    padding: SPACING.xs,
  },
  editorSection: {
    borderTopWidth: 1,
    borderTopColor: c.border,
    paddingTop: SPACING.md,
  },
  weekdayRow: {
    gap: SPACING.sm,
    paddingBottom: SPACING.md,
  },
  weekdayChip: {
    paddingHorizontal: SPACING.md,
    paddingVertical: SPACING.sm,
    borderRadius: BORDER_RADIUS.full,
    backgroundColor: c.surfaceHigh,
    borderWidth: 1,
    borderColor: c.border,
  },
  weekdayChipActive: {
    backgroundColor: 'rgba(56, 189, 248, 0.18)',
    borderColor: c.primary,
  },
  weekdayChipText: {
    fontFamily: FONTS.bodyMedium,
    fontSize: FONTS.sizes.sm,
    color: c.textSecondary,
  },
  weekdayChipTextActive: {
    color: c.primaryLight,
  },
  dayActionsRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    alignItems: 'center',
    gap: SPACING.md,
    marginBottom: SPACING.md,
  },
  copyDayButton: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: SPACING.xs,
  },
  copyDayButtonText: {
    fontFamily: FONTS.bodyMedium,
    fontSize: FONTS.sizes.sm,
    color: c.primary,
  },
  slotSection: {
    marginBottom: SPACING.lg,
  },
  slotHeaderRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: SPACING.sm,
  },
  slotLabel: {
    fontFamily: FONTS.bodyMedium,
    fontSize: FONTS.sizes.xs,
    color: c.textMuted,
    letterSpacing: 1,
  },
  slotAddButton: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
  },
  slotAddButtonText: {
    fontFamily: FONTS.bodyMedium,
    fontSize: FONTS.sizes.xs,
    color: c.primary,
  },
  slotEmpty: {
    fontFamily: FONTS.body,
    fontSize: FONTS.sizes.sm,
    color: c.textMuted,
  },
  itemRow: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingVertical: SPACING.xs,
  },
  itemName: {
    flex: 1,
    fontFamily: FONTS.bodyMedium,
    fontSize: FONTS.sizes.sm,
    color: c.text,
    marginRight: SPACING.sm,
  },
  itemCalories: {
    fontFamily: FONTS.body,
    fontSize: FONTS.sizes.xs,
    color: c.textMuted,
    marginRight: SPACING.sm,
  },
  itemIconButton: {
    padding: SPACING.xs,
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
    marginBottom: SPACING.sm,
  },
  modalSubtitle: {
    fontFamily: FONTS.body,
    fontSize: FONTS.sizes.sm,
    color: c.textMuted,
    marginBottom: SPACING.md,
  },
  dayPickerRow: {
    paddingVertical: SPACING.md,
    borderBottomWidth: 1,
    borderBottomColor: c.border,
  },
  dayPickerRowText: {
    fontFamily: FONTS.bodyMedium,
    fontSize: FONTS.sizes.md,
    color: c.text,
  },
  cancelButton: {
    marginTop: SPACING.sm,
  },
  segmentRow: {
    flexDirection: 'row',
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
  segmentTextActive: {
    color: c.text,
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
  foodResults: {
    marginBottom: SPACING.md,
  },
  foodRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingVertical: SPACING.sm,
    borderBottomWidth: 1,
    borderBottomColor: c.border,
  },
  foodRowName: {
    flex: 1,
    fontFamily: FONTS.bodyMedium,
    fontSize: FONTS.sizes.sm,
    color: c.text,
    marginRight: SPACING.sm,
  },
  foodRowKcal: {
    fontFamily: FONTS.body,
    fontSize: FONTS.sizes.xs,
    color: c.textMuted,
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
  clientList: {
    maxHeight: 320,
    marginBottom: SPACING.md,
  },
  clientRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: SPACING.sm,
    paddingVertical: SPACING.md,
    borderBottomWidth: 1,
    borderBottomColor: c.border,
  },
  clientRowName: {
    flex: 1,
    fontFamily: FONTS.bodyMedium,
    fontSize: FONTS.sizes.md,
    color: c.text,
  },
});
