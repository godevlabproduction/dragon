/**
 * ExerciseFilterSheet · full-screen filter modal for the exercise library
 * (client ExercisesScreen + trainer ExerciseEditorScreen).
 *
 * Opens as its own full-screen Modal (not a bottom sheet) so there's real
 * room for the muscle-group grid and the "Фокус" sub-target chips: header
 * with a back arrow, a spacious scrollable body, and a sticky footer with a
 * live result count. Selection applies immediately to the list underneath ·
 * the footer just dismisses.
 *
 * Also owns the EN target → MK label map (shared by both screens).
 */

import React from 'react';
import { Modal, View, Text, StyleSheet, ScrollView } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { AmbientBackground } from '../ui/Glass';
import { BackButton, Button, SelectChip } from '../common';
import { FONTS, SPACING, MUSCLE_GROUPS_MK } from '../../utils/constants';
import { useTheme } from '../../theme/ThemeContext';
import type { AppColors } from '../../theme/palettes';

const ALL_GROUP = MUSCLE_GROUPS_MK[0]; // 'Сите'

/** EN `target` (sub-muscle) values → Macedonian chip labels. */
export const TARGET_LABELS_MK: Record<string, string> = {
  lats: 'Латисимуси',
  traps: 'Трапез',
  'lower back': 'Долен грб',
  rhomboids: 'Ромбоиди',
  biceps: 'Бицепс',
  triceps: 'Трицепс',
  forearms: 'Подлактици',
  quads: 'Квадрицепс',
  hamstrings: 'Задна ложа',
  glutes: 'Глутеус',
  calves: 'Листови',
  adductors: 'Аддуктори',
  abductors: 'Абдуктори',
  abs: 'Стомачни',
  obliques: 'Коси стомачни',
  pectorals: 'Гради',
  chest: 'Гради',
  delts: 'Рамена',
  deltoids: 'Рамена',
  shoulders: 'Рамена',
  cardio: 'Кардио',
  'cardiovascular system': 'Кардио',
  back: 'Грб',
  neck: 'Врат',
  'lower arms': 'Подлактици',
  'upper legs': 'Нозе',
  'hip flexors': 'Флексори на колк',
  'hip abductors': 'Абдуктори на колк',
  'hip adductors': 'Аддуктори на колк',
};

/** MK label for a raw target value · unknown values are capitalized as-is. */
export const targetLabel = (target: string): string =>
  TARGET_LABELS_MK[target.toLowerCase()] ??
  target.charAt(0).toUpperCase() + target.slice(1);

/** How many filters are active · drives the badge on the trigger button. */
export const activeFilterCount = (muscleGroup: string, target: string | null): number =>
  (muscleGroup !== ALL_GROUP ? 1 : 0) + (target ? 1 : 0);

interface ExerciseFilterSheetProps {
  visible: boolean;
  onClose: () => void;
  selectedMuscleGroup: string;
  onSelectMuscleGroup: (group: string) => void;
  /** Distinct raw `target` values available in the selected group. */
  targets: string[];
  selectedTarget: string | null;
  onSelectTarget: (target: string | null) => void;
  /** Live filtered result count shown in the footer CTA. */
  resultCount: number;
  onClear: () => void;
}

export const ExerciseFilterSheet: React.FC<ExerciseFilterSheetProps> = ({
  visible,
  onClose,
  selectedMuscleGroup,
  onSelectMuscleGroup,
  targets,
  selectedTarget,
  onSelectTarget,
  resultCount,
  onClear,
}) => {
  const { colors } = useTheme();
  const styles = React.useMemo(() => makeStyles(colors), [colors]);

  const showTargets = selectedMuscleGroup !== ALL_GROUP && targets.length > 0;

  return (
    <Modal visible={visible} animationType="slide" onRequestClose={onClose}>
      <View style={styles.root}>
        <AmbientBackground />
        <SafeAreaView style={styles.safe} edges={['top', 'bottom']}>
          <View style={styles.header}>
            <BackButton onPress={onClose} />
            <Text style={styles.title}>Филтри</Text>
            <View style={styles.headerSpacer} />
          </View>

          <ScrollView
            style={styles.body}
            contentContainerStyle={styles.bodyContent}
            showsVerticalScrollIndicator={false}
          >
            <Text style={styles.section}>Мускулна група</Text>
            <View style={styles.chipWrap}>
              {MUSCLE_GROUPS_MK.map(group => (
                <SelectChip
                  key={group}
                  label={group}
                  selected={group === selectedMuscleGroup}
                  onPress={() => onSelectMuscleGroup(group)}
                />
              ))}
            </View>

            {showTargets && (
              <>
                <Text style={styles.section}>Фокус</Text>
                <View style={styles.chipWrap}>
                  <SelectChip
                    label="Сите"
                    selected={selectedTarget === null}
                    onPress={() => onSelectTarget(null)}
                  />
                  {targets.map(t => (
                    <SelectChip
                      key={t}
                      label={targetLabel(t)}
                      selected={t === selectedTarget}
                      onPress={() => onSelectTarget(t === selectedTarget ? null : t)}
                    />
                  ))}
                </View>
              </>
            )}
          </ScrollView>

          {/* Sticky footer · always visible under the scrollable body. */}
          <View style={styles.footer}>
            <Button
              title="Исчисти"
              onPress={onClear}
              variant="secondary"
              style={styles.clearBtn}
            />
            <Button
              title={`Прикажи (${resultCount})`}
              onPress={onClose}
              style={styles.showBtn}
            />
          </View>
        </SafeAreaView>
      </View>
    </Modal>
  );
};

const makeStyles = (c: AppColors) =>
  StyleSheet.create({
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
      paddingVertical: SPACING.sm,
    },
    title: {
      fontFamily: FONTS.heading,
      fontSize: FONTS.sizes.lg,
      color: c.text,
    },
    // Balances the BackButton's width so the title stays visually centered.
    headerSpacer: {
      width: 44,
    },
    body: {
      flex: 1,
    },
    bodyContent: {
      paddingHorizontal: SPACING.lg,
      paddingTop: SPACING.md,
      paddingBottom: SPACING.xl,
    },
    section: {
      fontFamily: FONTS.bodyMedium,
      fontSize: FONTS.sizes.xs,
      color: c.textMuted,
      textTransform: 'uppercase',
      letterSpacing: 0.5,
      marginBottom: SPACING.md,
    },
    chipWrap: {
      flexDirection: 'row',
      flexWrap: 'wrap',
      gap: SPACING.sm,
      marginBottom: SPACING.xl,
    },
    footer: {
      flexDirection: 'row',
      gap: SPACING.sm,
      paddingHorizontal: SPACING.lg,
      paddingTop: SPACING.sm,
      paddingBottom: SPACING.sm,
      borderTopWidth: 1,
      borderTopColor: c.border,
    },
    clearBtn: {
      flexShrink: 0,
    },
    showBtn: {
      flex: 1,
    },
  });

export default ExerciseFilterSheet;
