/**
 * AdhocExercisePickerScreen · full-screen exercise browser for free
 * (ad-hoc) workouts. Browse the full library (with images), filter by
 * muscle group or name, and add one or several exercises to the in-progress
 * session via the onPick callback passed through route params · the picker
 * stays open after each add so several exercises can be added in one go.
 */

import React, { useEffect, useState } from 'react';
import { View, Text, StyleSheet, TouchableOpacity, TextInput, FlatList, Platform } from 'react-native';
import { KeyboardAvoidingView } from '../../components/ui/KeyboardAvoidingView';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useNavigation, useRoute, RouteProp } from '@react-navigation/native';
import { Image } from 'expo-image';
import { ChevronLeft, X, Search, Plus, Minus, CheckCircle, Dumbbell } from 'lucide-react-native';
import { supabase } from '../../services/supabase';
import { Input, SelectChip, IconButton, useToast } from '../../components/common';
import { hapticSelect } from '../../utils/haptics';
import { MUSCLE_GROUPS_MK } from '../../utils/constants';
import { RootStackParamList } from '../../navigation/types';
import { FONTS, SPACING, BORDER_RADIUS } from '../../utils/constants';
import { useTheme } from '../../theme/ThemeContext';
import { AmbientBackground } from '../../components/ui/Glass';
import type { AppColors } from '../../theme/palettes';
import { equipmentLabel } from '../../utils/equipment';

const clampSets = (n: number) => Math.min(50, Math.max(1, n));

const AdhocExercisePickerScreen: React.FC = () => {
  const navigation = useNavigation<any>();
  const route = useRoute<RouteProp<RootStackParamList, 'AdhocExercisePicker'>>();
  const { addedExerciseIds, initialSets, onPick } = route.params;
  const { colors } = useTheme();
  const styles = React.useMemo(() => makeStyles(colors), [colors]);
  const toast = useToast();

  const [query, setQuery] = useState('');
  // Debounced copy of query (~200ms) · the 710-item catalog filter runs
  // against this so typing never re-filters the grid on every keystroke.
  const [queryDebounced, setQueryDebounced] = useState('');
  const [group, setGroup] = useState('Сите');
  const [allExercises, setAllExercises] = useState<any[]>([]);
  const [loading, setLoading] = useState(false);
  const [addedIds, setAddedIds] = useState<Set<string>>(new Set(addedExerciseIds));
  // Sets-per-exercise for newly added adhoc exercises. Kept as text so the
  // value can also be typed; committed via clampSets.
  const [setsText, setSetsText] = useState(String(initialSets));
  const sets = clampSets(parseInt(setsText, 10) || initialSets);

  useEffect(() => {
    const id = setTimeout(() => setQueryDebounced(query), 200);
    return () => clearTimeout(id);
  }, [query]);

  useEffect(() => {
    setLoading(true);
    supabase
      .from('exercises')
      .select('*')
      .order('name_mk')
      .then(({ data, error }) => {
        if (error) toast.error('Неуспешно вчитување на вежбите. Обидете се повторно.');
        setAllExercises(data || []);
        setLoading(false);
      });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const filtered = React.useMemo(() => {
    const q = queryDebounced.trim().toLowerCase();
    return allExercises.filter((ex: any) => {
      const groupOk = group === 'Сите' || (ex.muscle_groups ?? []).includes(group);
      const queryOk = !q || ex.name_mk?.toLowerCase().includes(q) || ex.name_en?.toLowerCase().includes(q);
      return groupOk && queryOk;
    });
  }, [allExercises, queryDebounced, group]);

  const handlePick = (exercise: any) => {
    if (addedIds.has(exercise.id)) return;
    hapticSelect();
    setAddedIds(prev => new Set(prev).add(exercise.id));
    onPick(exercise, sets);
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
        <Text style={styles.heading}>Додади вежба</Text>
        <View style={styles.spacer} />
      </View>

      <View style={styles.body}>
        <Input
          placeholder="Пребарај вежба..."
          value={query}
          onChangeText={setQuery}
          autoCorrect={false}
          returnKeyType="search"
          leftIcon={<Search size={18} color={colors.textMuted} />}
          rightIcon={
            query.length > 0 ? (
              <TouchableOpacity
                onPress={() => {
                  setQuery('');
                  setQueryDebounced('');
                }}
                hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}
                accessibilityRole="button"
                accessibilityLabel="Исчисти пребарување"
              >
                <X size={18} color={colors.textMuted} />
              </TouchableOpacity>
            ) : undefined
          }
        />

        {/* Sets-per-exercise for the next added exercise · stepper plus
            direct typing (1–50). */}
        <View style={styles.setsRow}>
          <Text style={styles.setsLabel}>Серии по вежба</Text>
          <View style={styles.setsStepper}>
            <IconButton
              label="Намали серии"
              onPress={() => {
                hapticSelect();
                setSetsText(String(clampSets(sets - 1)));
              }}
              disabled={sets <= 1}
              size={32}
              style={styles.setCountButton}
            >
              <Minus size={16} color={colors.text} />
            </IconButton>
            <TextInput
              style={styles.setsInput}
              value={setsText}
              onChangeText={t => setSetsText(t.replace(/[^0-9]/g, ''))}
              onEndEditing={() => setSetsText(String(sets))}
              keyboardType="number-pad"
              maxLength={2}
              returnKeyType="done"
              accessibilityLabel="Број на серии"
            />
            <IconButton
              label="Зголеми серии"
              onPress={() => {
                hapticSelect();
                setSetsText(String(clampSets(sets + 1)));
              }}
              disabled={sets >= 50}
              size={32}
              style={styles.setCountButton}
            >
              <Plus size={16} color={colors.text} />
            </IconButton>
          </View>
        </View>

        {/* Muscle-group filter · wrapped chip rows, no horizontal scroller. */}
        <View style={styles.groupsRow}>
          {MUSCLE_GROUPS_MK.map(g => (
            <SelectChip key={g} label={g} selected={group === g} onPress={() => setGroup(g)} />
          ))}
        </View>

        <FlatList
          data={filtered}
          keyExtractor={(ex: any) => ex.id}
          style={styles.list}
          numColumns={2}
          columnWrapperStyle={styles.columns}
          keyboardShouldPersistTaps="handled"
          showsVerticalScrollIndicator={false}
          // 710-item catalog · keep mount cost and memory bounded.
          initialNumToRender={10}
          maxToRenderPerBatch={10}
          windowSize={7}
          removeClippedSubviews
          ListEmptyComponent={<Text style={styles.hint}>{loading ? 'Вчитување…' : 'Нема резултати.'}</Text>}
          renderItem={({ item: ex }) => {
            const added = addedIds.has(ex.id);
            return (
              <TouchableOpacity
                style={[styles.card, added && styles.cardAdded]}
                onPress={() => handlePick(ex)}
                disabled={added}
                activeOpacity={0.7}
                accessibilityRole="button"
                accessibilityLabel={`Додади ${ex.name_mk}`}
              >
                <View style={styles.cardImageWrap}>
                  {ex.thumbnail_url ? (
                    <Image
                      source={{ uri: ex.thumbnail_url }}
                      style={styles.cardImage}
                      contentFit="cover"
                      cachePolicy="memory-disk"
                      recyclingKey={ex.id}
                    />
                  ) : (
                    <View style={[styles.cardImage, styles.thumbEmpty]}>
                      <Dumbbell size={26} color={colors.textMuted} />
                    </View>
                  )}
                  <View style={styles.cardBadge}>
                    {added ? <CheckCircle size={16} color={colors.success} /> : <Plus size={16} color={colors.onPrimary} />}
                  </View>
                </View>
                <Text style={styles.cardName} numberOfLines={2}>{ex.name_mk}</Text>
                <Text style={styles.cardMeta} numberOfLines={1}>
                  {[...(ex.muscle_groups ?? []), equipmentLabel(ex.equipment)].filter(Boolean).join(' · ')}
                </Text>
              </TouchableOpacity>
            );
          }}
        />
      </View>
      </KeyboardAvoidingView>
      </SafeAreaView>
    </View>
  );
};

export default AdhocExercisePickerScreen;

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
  body: {
    flex: 1,
    paddingHorizontal: 20,
  },
  setsRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginTop: SPACING.md,
    marginBottom: SPACING.sm,
  },
  setsLabel: {
    fontFamily: FONTS.bodyMedium,
    fontSize: FONTS.sizes.sm,
    color: c.textSecondary,
  },
  setsStepper: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: SPACING.sm,
  },
  setCountButton: {
    backgroundColor: c.surface,
    borderWidth: 1,
    borderColor: c.border,
  },
  setsInput: {
    minWidth: 32,
    textAlign: 'center',
    fontFamily: FONTS.bodyBold,
    fontSize: FONTS.sizes.md,
    color: c.text,
  },
  groupsRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: SPACING.sm,
    marginBottom: SPACING.md,
  },
  list: {
    flex: 1,
  },
  columns: {
    gap: SPACING.sm,
  },
  hint: {
    fontFamily: FONTS.body,
    fontSize: FONTS.sizes.sm,
    color: c.textMuted,
    textAlign: 'center',
    marginTop: SPACING.xl,
  },
  card: {
    flex: 1,
    marginBottom: SPACING.sm,
    backgroundColor: c.surface,
    borderWidth: 1,
    borderColor: c.border,
    borderRadius: BORDER_RADIUS.xl,
    overflow: 'hidden',
    paddingBottom: SPACING.sm,
  },
  cardAdded: {
    borderColor: c.success,
  },
  cardImageWrap: {
    width: '100%',
    aspectRatio: 4 / 3,
    marginBottom: SPACING.xs,
  },
  cardImage: {
    width: '100%',
    height: '100%',
    backgroundColor: c.surfaceHigh,
  },
  thumbEmpty: {
    alignItems: 'center',
    justifyContent: 'center',
  },
  cardBadge: {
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
  cardName: {
    fontFamily: FONTS.bodyMedium,
    fontSize: FONTS.sizes.sm,
    color: c.text,
    paddingHorizontal: SPACING.sm,
  },
  cardMeta: {
    fontFamily: FONTS.body,
    fontSize: FONTS.sizes.xxs,
    color: c.textMuted,
    marginTop: 1,
    paddingHorizontal: SPACING.sm,
  },
});
