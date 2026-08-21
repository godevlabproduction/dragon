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

import React, { useCallback, useState } from 'react';
import {
  View,
  Text,
  StyleSheet,
  TouchableOpacity,
  ScrollView,
  Modal,
  Alert,
  Pressable,
} from 'react-native';
import { useNavigation, useFocusEffect } from '@react-navigation/native';
import { Utensils, Plus, Trash2, Copy, CopyPlus, Users, X, ImageOff } from 'lucide-react-native';
import { Image as ExpoImage } from 'expo-image';
import { Button, Input, LoadingSpinner, EmptyState } from '../../components/common';
import { macroLine } from '../../components/nutrition/FoodListCard';
import { GlassSheet } from '../../components/ui/Glass';
import { useMealPlanBuilder } from '../../hooks/useMealPlanBuilder';
import { FONTS, SPACING, BORDER_RADIUS, DAYS_OF_WEEK_MK, DAYS_OF_WEEK_SHORT_MK } from '../../utils/constants';
import { useTheme } from '../../theme/ThemeContext';
import type { AppColors } from '../../theme/palettes';
import { MealPlan, MealPlanItem, MealSlot, MEAL_SLOTS } from '../../types/database';

const mealCountLabel = (count: number): string => {
  if (count === 0) return 'Нема оброци';
  if (count === 1) return '1 оброк';
  return `${count} оброци`;
};

const MealPlanBuilderScreen: React.FC = () => {
  const navigation = useNavigation<any>();
  const { plans, itemsFor, createPlan, deletePlan, deleteItem, copyDay, copyDayToAll, duplicatePlan, loading, refetch } =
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

  const selectedPlan = plans.find(p => p.id === selectedPlanId) ?? null;

  // MealPlanItemForm/AssignMealPlan mutate items/assignments directly ·
  // refetch whenever this screen regains focus so those show up here.
  useFocusEffect(
    useCallback(() => {
      refetch();
    }, [refetch])
  );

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

  const handleOpenAssign = () => {
    if (!selectedPlan) return;
    navigation.navigate('AssignMealPlan', { planId: selectedPlan.id, planName: selectedPlan.name });
  };

  const handleOpenAdd = (slot: MealSlot) => {
    if (!selectedPlan) return;
    navigation.navigate('MealPlanItemForm', { planId: selectedPlan.id, weekday: selectedWeekday, slot });
  };

  const handleOpenEdit = (item: MealPlanItem) => {
    if (!selectedPlan) return;
    navigation.navigate('MealPlanItemForm', {
      planId: selectedPlan.id,
      weekday: selectedWeekday,
      slot: item.slot,
      item,
    });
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
                    <View style={styles.itemGrid}>
                      {slotItems.map(item => (
                        <TouchableOpacity
                          key={item.id}
                          style={styles.mealCard}
                          onPress={() => handleOpenEdit(item)}
                          activeOpacity={0.85}
                          accessibilityRole="button"
                          accessibilityLabel={`Уреди ${item.name}`}
                        >
                          <View style={styles.mealCardImageWrap}>
                            {item.image_url ? (
                              <ExpoImage
                                source={{ uri: item.image_url }}
                                style={styles.mealCardImage}
                                contentFit="cover"
                                cachePolicy="memory-disk"
                                recyclingKey={item.id}
                              />
                            ) : (
                              <View style={[styles.mealCardImage, styles.mealCardImageEmpty]}>
                                <ImageOff size={22} color={colors.textMuted} />
                                <Text style={styles.mealCardImageEmptyText}>Нема слика</Text>
                              </View>
                            )}
                            <TouchableOpacity
                              onPress={() => handleDeleteItem(item)}
                              style={styles.mealCardDeleteBadge}
                              hitSlop={8}
                              accessibilityRole="button"
                              accessibilityLabel={`Избриши ${item.name}`}
                            >
                              <Trash2 size={14} color="#fff" />
                            </TouchableOpacity>
                          </View>
                          <Text style={styles.mealCardName} numberOfLines={2}>
                            {item.name}
                          </Text>
                          <Text style={styles.mealCardMacros} numberOfLines={1}>
                            {macroLine(item)}
                          </Text>
                        </TouchableOpacity>
                      ))}
                    </View>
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
          <Pressable style={StyleSheet.absoluteFill} onPress={() => setCopyPickerVisible(false)} accessibilityLabel="Затвори" />
          <GlassSheet style={styles.modalContent}>
            <View style={styles.sheetHandle} />
            <View style={styles.sheetHeader}>
              <Text style={styles.modalTitle}>Копирај во {selectedPlan ? DAYS_OF_WEEK_MK[selectedWeekday] : ''}</Text>
              <TouchableOpacity
                onPress={() => setCopyPickerVisible(false)}
                hitSlop={{ top: 10, bottom: 10, left: 10, right: 10 }}
                accessibilityRole="button"
                accessibilityLabel="Затвори"
              >
                <X size={22} color={colors.textMuted} />
              </TouchableOpacity>
            </View>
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
    // Breathing room between the plan-name input and the "Нов план" button.
    marginBottom: SPACING.sm,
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
    backgroundColor: c.primaryTint,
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
    backgroundColor: c.primaryTint,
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
  itemGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: SPACING.sm,
  },
  mealCard: {
    width: '47%',
    backgroundColor: c.surface,
    borderWidth: 1,
    borderColor: c.border,
    borderRadius: BORDER_RADIUS.xl,
    overflow: 'hidden',
    paddingBottom: SPACING.sm,
  },
  mealCardImageWrap: {
    width: '100%',
    aspectRatio: 4 / 3,
    marginBottom: SPACING.xs,
  },
  mealCardImage: {
    width: '100%',
    height: '100%',
    backgroundColor: c.surfaceHigh,
  },
  mealCardImageEmpty: {
    alignItems: 'center',
    justifyContent: 'center',
    gap: 4,
  },
  mealCardImageEmptyText: {
    fontFamily: FONTS.body,
    fontSize: FONTS.sizes.xxs,
    color: c.textMuted,
  },
  mealCardDeleteBadge: {
    position: 'absolute',
    top: 8,
    right: 8,
    width: 28,
    height: 28,
    borderRadius: 14,
    backgroundColor: 'rgba(0,0,0,0.55)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  mealCardName: {
    fontFamily: FONTS.bodyMedium,
    fontSize: FONTS.sizes.sm,
    color: c.text,
    paddingHorizontal: SPACING.sm,
  },
  mealCardMacros: {
    fontFamily: FONTS.body,
    fontSize: FONTS.sizes.xxs,
    color: c.textMuted,
    marginTop: 1,
    paddingHorizontal: SPACING.sm,
    fontVariant: ['tabular-nums'],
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
  modalOverlay: {
    flex: 1,
    justifyContent: 'flex-end',
    backgroundColor: c.scrim,
  },
  modalContent: {
    paddingHorizontal: SPACING.lg,
    paddingTop: SPACING.sm,
    paddingBottom: SPACING.lg,
    maxHeight: '88%',
  },
  sheetHandle: {
    alignSelf: 'center',
    width: 40,
    height: 4,
    borderRadius: 2,
    backgroundColor: c.surfaceHighest,
    marginBottom: SPACING.sm,
  },
  sheetHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: SPACING.md,
  },
  sheetBody: {
    flexGrow: 0,
  },
  sheetBodyContent: {
    paddingBottom: SPACING.md,
  },
  sheetFooter: {
    paddingTop: SPACING.sm,
    borderTopWidth: 1,
    borderTopColor: c.border,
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
