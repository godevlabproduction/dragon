/**
 * ExercisePickerScreen · full-screen exercise picker for adding exercises to
 * a workout (native-stack push · back arrow + native swipe-back gesture come
 * from the stack navigator itself). Same search/filter/grid as before, now
 * a real screen instead of a bottom sheet. Tapping a card inserts it and
 * stays open (✓ + disabled) so several exercises can be added in one visit;
 * ProgramDetailScreen refetches on focus when the trainer backs out.
 */

import React, { useEffect, useMemo, useState, useRef } from 'react';
import { View, Text, StyleSheet, TouchableOpacity, FlatList } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useNavigation, useRoute, RouteProp } from '@react-navigation/native';
import { Image } from 'expo-image';
import { ChevronLeft, Search, X, Plus, CheckCircle, Dumbbell } from 'lucide-react-native';
import { Input, SelectChip, useToast } from '../../components/common';
import { supabase } from '../../services/supabase';
import { FONTS, SPACING, BORDER_RADIUS, MUSCLE_GROUPS_MK } from '../../utils/constants';
import { useTheme } from '../../theme/ThemeContext';
import type { AppColors } from '../../theme/palettes';
import type { Exercise } from '../../types/database';
import type { RootStackParamList } from '../../navigation/types';
import { AmbientBackground } from '../../components/ui/Glass';
import { toUserMessage } from '../../utils/errors';
import { equipmentLabel } from '../../utils/equipment';

const DEFAULT_SETS = 4;
const DEFAULT_REPS = '8-10';
const DEFAULT_REST_SECONDS = 90;

type ExercisePickerRouteProp = RouteProp<RootStackParamList, 'ExercisePicker'>;

const ExercisePickerScreen: React.FC = () => {
  const navigation = useNavigation();
  const route = useRoute<ExercisePickerRouteProp>();
  const { workoutId } = route.params;
  const { colors } = useTheme();
  const styles = useMemo(() => makeStyles(colors), [colors]);
  const toast = useToast();

  const [query, setQuery] = useState('');
  const [queryDebounced, setQueryDebounced] = useState('');
  const [group, setGroup] = useState('Сите');
  const [allExercises, setAllExercises] = useState<Exercise[]>([]);
  const [loading, setLoading] = useState(true);
  // Last used position · a ref, so quick taps each get their own number.
  const lastOrderRef = useRef(0);
  const [addedIds, setAddedIds] = useState<string[]>([]);
  const [addingIds, setAddingIds] = useState<string[]>([]);

  useEffect(() => {
    const id = setTimeout(() => setQueryDebounced(query), 200);
    return () => clearTimeout(id);
  }, [query]);

  useEffect(() => {
    setLoading(true);
    Promise.all([
      supabase.from('exercises').select('*').order('name_mk'),
      supabase.from('workout_exercises').select('exercise_id, order_index').eq('workout_id', workoutId),
    ]).then(([exRes, weRes]) => {
      if (exRes.error) {
        toast.error('Неуспешно вчитување на вежбите. Обидете се повторно.');
      }
      setAllExercises((exRes.data as Exercise[]) || []);
      const existing = (weRes.data || []).map((r: any) => r.exercise_id as string);
      setAddedIds(existing);
      lastOrderRef.current = Math.max(0, ...(weRes.data || []).map((r: any) => r.order_index ?? 0));
      setLoading(false);
    });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [workoutId]);

  const filtered = useMemo(() => {
    const q = queryDebounced.trim().toLowerCase();
    return allExercises.filter(ex => {
      const groupOk = group === 'Сите' || (ex.muscle_groups ?? []).includes(group);
      const queryOk =
        !q || ex.name_mk?.toLowerCase().includes(q) || ex.name_en?.toLowerCase().includes(q);
      return groupOk && queryOk;
    });
  }, [allExercises, queryDebounced, group]);

  const handlePickExercise = async (exercise: Exercise) => {
    if (addingIds.includes(exercise.id) || addedIds.includes(exercise.id)) return;
    setAddingIds(prev => [...prev, exercise.id]);
    try {
      const { error: insertError } = await supabase.from('workout_exercises').insert({
        workout_id: workoutId,
        exercise_id: exercise.id,
        order_index: ++lastOrderRef.current,
        sets: DEFAULT_SETS,
        reps: DEFAULT_REPS,
        rest_seconds: DEFAULT_REST_SECONDS,
      });
      if (insertError) throw insertError;
      setAddedIds(prev => [...prev, exercise.id]);
    } catch (err: any) {
      console.error('❌ Error adding workout exercise:', err);
      toast.error(toUserMessage(err, 'Не успеа додавањето на вежбата.'));
    } finally {
      setAddingIds(prev => prev.filter(id => id !== exercise.id));
    }
  };

  return (
    <View style={styles.root}>
      <AmbientBackground />
      <SafeAreaView style={styles.safe}>
        <View style={styles.header}>
          <TouchableOpacity
            onPress={() => navigation.goBack()}
            style={styles.backButton}
            activeOpacity={0.7}
            hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}
            accessibilityRole="button"
            accessibilityLabel="Назад"
          >
            <ChevronLeft size={24} color={colors.text} />
          </TouchableOpacity>
          <Text style={styles.heading}>Додади вежба</Text>
          <View style={styles.backButton} />
        </View>

        <View style={styles.searchWrap}>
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
        </View>

        <View style={styles.groups}>
          {MUSCLE_GROUPS_MK.map(g => (
            <SelectChip key={g} label={g} selected={group === g} onPress={() => setGroup(g)} />
          ))}
        </View>

        <FlatList
          data={filtered}
          keyExtractor={(ex: Exercise) => ex.id}
          numColumns={2}
          columnWrapperStyle={styles.columns}
          contentContainerStyle={styles.listContent}
          keyboardShouldPersistTaps="handled"
          showsVerticalScrollIndicator={false}
          initialNumToRender={10}
          maxToRenderPerBatch={10}
          windowSize={7}
          removeClippedSubviews
          ListEmptyComponent={
            <Text style={styles.hint}>{loading ? 'Вчитување…' : 'Нема резултати.'}</Text>
          }
          renderItem={({ item: ex }) => {
            const added = addedIds.includes(ex.id);
            return (
              <TouchableOpacity
                style={[styles.card, added && styles.cardAdded]}
                onPress={() => handlePickExercise(ex)}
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
                    {added ? (
                      <CheckCircle size={16} color={colors.success} />
                    ) : (
                      <Plus size={16} color={colors.onPrimary} />
                    )}
                  </View>
                </View>
                <Text style={styles.name} numberOfLines={2}>
                  {ex.name_mk}
                </Text>
                <Text style={styles.meta} numberOfLines={1}>
                  {[...(ex.muscle_groups ?? []), equipmentLabel(ex.equipment)].filter(Boolean).join(' · ')}
                </Text>
              </TouchableOpacity>
            );
          }}
        />
      </SafeAreaView>
    </View>
  );
};

const makeStyles = (c: AppColors) => StyleSheet.create({
  root: { flex: 1, backgroundColor: c.background },
  safe: { flex: 1, backgroundColor: 'transparent' },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: SPACING.md,
    paddingTop: SPACING.xs,
    paddingBottom: SPACING.sm,
  },
  backButton: { width: 32, padding: 2 },
  heading: {
    flex: 1,
    textAlign: 'center',
    fontFamily: FONTS.headingBold,
    fontSize: FONTS.sizes.lg,
    color: c.text,
  },
  searchWrap: {
    paddingHorizontal: SPACING.md,
  },
  groups: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: SPACING.xs,
    paddingHorizontal: SPACING.md,
    marginTop: SPACING.sm,
  },
  listContent: {
    paddingHorizontal: SPACING.md,
    paddingTop: SPACING.sm,
    paddingBottom: 40,
  },
  columns: {
    gap: SPACING.sm,
  },
  hint: {
    fontFamily: FONTS.body,
    fontSize: FONTS.sizes.sm,
    color: c.textMuted,
    textAlign: 'center',
    paddingVertical: SPACING.md,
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
    opacity: 0.55,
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
    width: 28,
    height: 28,
    borderRadius: 14,
    backgroundColor: c.primary,
    alignItems: 'center',
    justifyContent: 'center',
  },
  name: {
    fontFamily: FONTS.bodyMedium,
    fontSize: FONTS.sizes.sm,
    color: c.text,
    paddingHorizontal: SPACING.sm,
  },
  meta: {
    fontFamily: FONTS.body,
    fontSize: FONTS.sizes.xxs,
    color: c.textMuted,
    marginTop: 1,
    paddingHorizontal: SPACING.sm,
  },
});

export default ExercisePickerScreen;
