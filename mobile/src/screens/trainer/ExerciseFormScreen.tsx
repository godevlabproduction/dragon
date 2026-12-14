/**
 * ExerciseFormScreen · full-screen create/edit for a trainer Exercise.
 * Handles the youtube_url/video_url DB CHECK constraint (at least one
 * of the two must be non-null) client-side before submitting.
 */

import React, { useState } from 'react';
import { View, Text, StyleSheet, TouchableOpacity, ScrollView, Alert, Platform } from 'react-native';
import { KeyboardAvoidingView } from '../../components/ui/KeyboardAvoidingView';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useNavigation, useRoute, RouteProp } from '@react-navigation/native';
import { ChevronLeft, Check, Upload, X, Film } from 'lucide-react-native';
import { Image } from 'expo-image';
import * as ImagePicker from 'expo-image-picker';
import { Button, Input, ErrorMessage, ConfirmSheet } from '../../components/common';
import { supabase } from '../../services/supabase';
import { useAuthContext } from '../../contexts/AuthContext';
import { RootStackParamList } from '../../navigation/types';
import { FONTS, SPACING, BORDER_RADIUS, MUSCLE_GROUPS_MK } from '../../utils/constants';
import { useTheme } from '../../theme/ThemeContext';
import { AmbientBackground } from '../../components/ui/Glass';
import type { AppColors } from '../../theme/palettes';
import type { DifficultyLevel } from '../../types/database';
import { uploadExerciseMedia } from '../../services/r2Upload';
import { toUserMessage } from '../../utils/errors';

const SELECTABLE_MUSCLE_GROUPS = MUSCLE_GROUPS_MK.filter(group => group !== 'Сите');

const DIFFICULTY_OPTIONS: { value: DifficultyLevel; label: string }[] = [
  { value: 'beginner', label: 'Почетник' },
  { value: 'intermediate', label: 'Среден' },
  { value: 'advanced', label: 'Напреден' },
];

const ExerciseFormScreen: React.FC = () => {
  const navigation = useNavigation<any>();
  const route = useRoute<RouteProp<RootStackParamList, 'ExerciseForm'>>();
  const exercise = route.params?.exercise ?? null;
  const { user } = useAuthContext();
  const { colors } = useTheme();
  const styles = React.useMemo(() => makeStyles(colors), [colors]);
  const isEditMode = !!exercise;

  const [nameMk, setNameMk] = useState(exercise?.name_mk ?? '');
  const [nameEn, setNameEn] = useState(exercise?.name_en ?? '');
  const [description, setDescription] = useState(exercise?.description_mk ?? '');
  const [muscleGroups, setMuscleGroups] = useState<string[]>(exercise?.muscle_groups ?? []);
  const [difficulty, setDifficulty] = useState<DifficultyLevel>(exercise?.difficulty ?? 'beginner');
  const [videoUrl, setVideoUrl] = useState(exercise?.video_url ?? '');
  const [thumbnailUrl, setThumbnailUrl] = useState(exercise?.thumbnail_url ?? '');
  const [isStarterExercise, setIsStarterExercise] = useState(exercise?.is_starter_exercise ?? false);
  const [uploadingVideo, setUploadingVideo] = useState(false);
  const [uploadingThumb, setUploadingThumb] = useState(false);
  const [uploadPct, setUploadPct] = useState(0);

  const [formError, setFormError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const [deleting, setDeleting] = useState(false);
  const [confirmDeleteVisible, setConfirmDeleteVisible] = useState(false);
  const [usedInWorkouts, setUsedInWorkouts] = useState(0);

  const toggleMuscleGroup = (group: string) => {
    setMuscleGroups(prev =>
      prev.includes(group) ? prev.filter(g => g !== group) : [...prev, group]
    );
  };

  const pickAndUpload = async (kind: 'video' | 'thumbnail') => {
    const perm = await ImagePicker.requestMediaLibraryPermissionsAsync();
    if (!perm.granted) {
      Alert.alert('Дозвола', 'Дозволете пристап до галеријата за да прикачите медиум.');
      return;
    }
    const result = await ImagePicker.launchImageLibraryAsync({
      mediaTypes: kind === 'video' ? ['videos'] : ['images'],
      quality: kind === 'video' ? 1 : 0.8,
      videoMaxDuration: 120,
    });
    if (result.canceled || !result.assets?.length) return;
    const a = result.assets[0];
    const setUploading = kind === 'video' ? setUploadingVideo : setUploadingThumb;
    setUploading(true);
    setUploadPct(0);
    const up = await uploadExerciseMedia(a.uri, kind, {
      filename: a.fileName ?? undefined,
      contentType: a.mimeType ?? undefined,
      onProgress: kind === 'video' ? setUploadPct : undefined,
    });
    setUploading(false);
    if (up.success && up.url) {
      if (kind === 'video') setVideoUrl(up.url);
      else setThumbnailUrl(up.url);
    } else {
      Alert.alert('Грешка', up.error ?? 'Прикачувањето не успеа.');
    }
  };

  const handleSave = async () => {
    const trimmedNameMk = nameMk.trim();
    const trimmedNameEn = nameEn.trim();

    if (!trimmedNameMk) {
      setFormError('Внесете име на вежбата на македонски.');
      return;
    }
    if (!trimmedNameEn) {
      setFormError('Внесете име на вежбата на англиски.');
      return;
    }
    if (muscleGroups.length === 0) {
      setFormError('Изберете барем една мускулна група.');
      return;
    }
    if (!user) {
      setFormError('Не сте најавени.');
      return;
    }

    setFormError(null);
    setSaving(true);

    // The app plays the male/female clip before video_url · a new or removed
    // video has to take their place, or clients keep seeing the old one.
    const videoChanged = videoUrl.trim() !== (exercise?.video_url ?? '');

    const payload = {
      ...(videoChanged ? { video_url_male: null, video_url_female: null } : {}),
      name_mk: trimmedNameMk,
      name_en: trimmedNameEn,
      description_mk: description.trim() || null,
      muscle_groups: muscleGroups,
      difficulty,
      video_url: videoUrl.trim() || null,
      youtube_url: null,
      thumbnail_url: thumbnailUrl.trim() || null,
      is_starter_exercise: isStarterExercise,
    };

    try {
      if (isEditMode && exercise) {
        const { error } = await supabase.from('exercises').update(payload).eq('id', exercise.id);
        if (error) throw error;
      } else {
        const { error } = await supabase
          .from('exercises')
          .insert({ ...payload, created_by: user.id });
        if (error) throw error;
      }

      navigation.goBack();
    } catch (err: any) {
      console.error('❌ Error saving exercise:', err);
      setFormError(toUserMessage(err, 'Неуспешно зачувување на вежбата.'));
    } finally {
      setSaving(false);
    }
  };

  // Deleting an exercise also removes it from every workout that uses it, so
  // the trainer has to see how many before confirming.
  const requestDelete = async () => {
    if (!exercise) return;
    setDeleting(true);
    const { data, error } = await supabase
      .from('workout_exercises')
      .select('workout_id')
      .eq('exercise_id', exercise.id);
    setDeleting(false);
    if (error) {
      setFormError(toUserMessage(error));
      return;
    }
    setUsedInWorkouts(new Set((data ?? []).map((row) => row.workout_id)).size);
    setConfirmDeleteVisible(true);
  };

  const performDelete = async () => {
    if (!exercise) return;

    try {
      setDeleting(true);
      const { error } = await supabase.from('exercises').delete().eq('id', exercise.id);
      if (error) throw error;

      navigation.goBack();
    } catch (err: any) {
      console.error('❌ Error deleting exercise:', err);
      const message = err?.code === '23503'
        ? 'Клиент веќе ја има завршено оваа вежба, па не може да се избрише.'
        : toUserMessage(err, 'Неуспешно бришење на вежбата.');
      setFormError(message);
    } finally {
      setDeleting(false);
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
        <Text style={styles.heading}>{isEditMode ? 'Уреди вежба' : 'Нова вежба'}</Text>
        <View style={styles.spacer} />
      </View>

      <ScrollView style={styles.scroll} contentContainerStyle={styles.scrollContent} keyboardShouldPersistTaps="handled">
        <Input label="Име (мк)" required value={nameMk} onChangeText={setNameMk} placeholder="пр. Клек со шипка" />
        <Input label="Име (англиски)" required value={nameEn} onChangeText={setNameEn} placeholder="e.g. Barbell Squat" />
        <Input
          label="Опис"
          value={description}
          onChangeText={setDescription}
          placeholder="Опишете ја вежбата..."
          multiline
          numberOfLines={4}
          containerStyle={styles.descriptionInput}
        />
        <Text style={styles.hint}>Секоја реченица = чекор во инструкциите</Text>

        <Text style={styles.sectionLabel}>
          Мускулни групи<Text style={styles.required}> *</Text>
        </Text>
        <View style={styles.chipRow}>
          {SELECTABLE_MUSCLE_GROUPS.map(group => {
            const selected = muscleGroups.includes(group);
            return (
              <TouchableOpacity
                key={group}
                style={[styles.chip, selected && styles.chipSelected]}
                onPress={() => toggleMuscleGroup(group)}
                activeOpacity={0.7}
              >
                <Text style={[styles.chipText, selected && styles.chipTextSelected]}>{group}</Text>
              </TouchableOpacity>
            );
          })}
        </View>

        <Text style={styles.sectionLabel}>Тежина</Text>
        <View style={styles.chipRow}>
          {DIFFICULTY_OPTIONS.map(option => {
            const selected = difficulty === option.value;
            return (
              <TouchableOpacity
                key={option.value}
                style={[styles.chip, selected && styles.chipSelected]}
                onPress={() => setDifficulty(option.value)}
                activeOpacity={0.7}
              >
                <Text style={[styles.chipText, selected && styles.chipTextSelected]}>{option.label}</Text>
              </TouchableOpacity>
            );
          })}
        </View>

        <View style={styles.uploadField}>
          <Text style={styles.uploadLabel}>Демо видео</Text>
          {videoUrl ? (
            <View style={styles.uploadedRow}>
              <Film size={18} color={colors.primary} />
              <Text style={styles.uploadedText}>Видео прикачено</Text>
              <TouchableOpacity onPress={() => setVideoUrl('')} hitSlop={8}>
                <X size={18} color={colors.textMuted} />
              </TouchableOpacity>
            </View>
          ) : null}
          <TouchableOpacity
            style={styles.uploadBtn}
            onPress={() => pickAndUpload('video')}
            disabled={uploadingVideo}
            activeOpacity={0.7}
          >
            <Upload size={16} color={colors.primary} />
            <Text style={styles.uploadBtnText}>
              {uploadingVideo ? `Прикачување… ${uploadPct}%` : videoUrl ? 'Замени видео' : 'Прикачи видео'}
            </Text>
          </TouchableOpacity>
          {uploadingVideo ? (
            <View style={styles.progressTrack}>
              <View style={[styles.progressFill, { width: `${uploadPct}%` }]} />
            </View>
          ) : null}
        </View>

        <View style={styles.uploadField}>
          <Text style={styles.uploadLabel}>Слика (незадолжително)</Text>
          {thumbnailUrl ? (
            <Image source={{ uri: thumbnailUrl }} style={styles.thumbPreview} contentFit="cover" />
          ) : null}
          <View style={styles.uploadBtnRow}>
            <TouchableOpacity
              style={styles.uploadBtn}
              onPress={() => pickAndUpload('thumbnail')}
              disabled={uploadingThumb}
              activeOpacity={0.7}
            >
              <Upload size={16} color={colors.primary} />
              <Text style={styles.uploadBtnText}>
                {uploadingThumb ? 'Прикачување…' : thumbnailUrl ? 'Замени слика' : 'Прикачи слика'}
              </Text>
            </TouchableOpacity>
            {thumbnailUrl ? (
              <TouchableOpacity onPress={() => setThumbnailUrl('')} hitSlop={8}>
                <X size={18} color={colors.textMuted} />
              </TouchableOpacity>
            ) : null}
          </View>
        </View>

        <TouchableOpacity
          style={styles.toggleRow}
          onPress={() => setIsStarterExercise(prev => !prev)}
          activeOpacity={0.7}
        >
          <Text style={styles.toggleLabel}>Достапна за бесплатни корисници</Text>
          <View style={[styles.toggleTrack, isStarterExercise && styles.toggleTrackActive]}>
            {isStarterExercise && <Check size={14} color={colors.onPrimary} />}
          </View>
        </TouchableOpacity>

        {formError && <ErrorMessage message={formError} />}

        {isEditMode && (
          <Button
            title="Избриши вежба"
            onPress={requestDelete}
            variant="danger"
            fullWidth
            loading={deleting}
            style={styles.deleteButton}
          />
        )}
      </ScrollView>

      <View style={styles.footer}>
        <Button title="Зачувај" onPress={handleSave} variant="primary" fullWidth loading={saving} disabled={uploadingVideo || uploadingThumb} />
      </View>

      <ConfirmSheet
        visible={confirmDeleteVisible}
        title="Избриши вежба?"
        message={
          usedInWorkouts > 0
            ? `Вежбата е дел од ${usedInWorkouts} ${usedInWorkouts === 1 ? 'тренинг' : 'тренинзи'} и ќе се избрише и од таму. Оваа акција не може да се врати.`
            : 'Оваа акција не може да се врати.'
        }
        busy={deleting}
        onCancel={() => setConfirmDeleteVisible(false)}
        onConfirm={() => {
          setConfirmDeleteVisible(false);
          void performDelete();
        }}
      />
      </KeyboardAvoidingView>
      </SafeAreaView>
    </View>
  );
};

export default ExerciseFormScreen;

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
  descriptionInput: {
    marginBottom: SPACING.xs,
  },
  hint: {
    fontFamily: FONTS.body,
    fontSize: FONTS.sizes.xs,
    color: c.textMuted,
    marginTop: -SPACING.sm,
    marginBottom: SPACING.md,
  },
  sectionLabel: {
    fontSize: FONTS.sizes.sm,
    fontFamily: FONTS.bodyMedium,
    color: c.text,
    marginBottom: SPACING.sm,
  },
  required: {
    color: c.error,
  },
  chipRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: SPACING.sm,
    marginBottom: SPACING.md,
  },
  chip: {
    paddingHorizontal: SPACING.md,
    paddingVertical: SPACING.sm,
    borderRadius: BORDER_RADIUS.full,
    backgroundColor: c.surfaceHigh,
    borderWidth: 1,
    borderColor: c.border,
  },
  chipSelected: {
    backgroundColor: c.primaryTint,
    borderColor: c.primary,
  },
  chipText: {
    fontFamily: FONTS.bodyMedium,
    fontSize: FONTS.sizes.sm,
    color: c.textMuted,
  },
  chipTextSelected: {
    color: c.primaryLight,
  },
  uploadField: {
    marginBottom: SPACING.md,
  },
  uploadLabel: {
    fontFamily: FONTS.bodyMedium,
    fontSize: FONTS.sizes.sm,
    color: c.textMuted,
    marginBottom: SPACING.xs,
  },
  uploadBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: SPACING.sm,
    alignSelf: 'flex-start',
    paddingVertical: SPACING.sm,
    paddingHorizontal: SPACING.md,
    borderRadius: BORDER_RADIUS.md,
    borderWidth: 1,
    borderColor: c.border,
    backgroundColor: c.surface,
  },
  uploadBtnRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: SPACING.md,
  },
  uploadBtnText: {
    fontFamily: FONTS.bodyMedium,
    fontSize: FONTS.sizes.sm,
    color: c.primary,
  },
  progressTrack: {
    height: 6,
    borderRadius: 3,
    backgroundColor: c.border,
    overflow: 'hidden',
    marginTop: SPACING.sm,
  },
  progressFill: {
    height: '100%',
    borderRadius: 3,
    backgroundColor: c.primary,
  },
  uploadedRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: SPACING.sm,
    marginBottom: SPACING.sm,
  },
  uploadedText: {
    flex: 1,
    fontFamily: FONTS.body,
    fontSize: FONTS.sizes.sm,
    color: c.text,
  },
  thumbPreview: {
    width: 120,
    height: 90,
    borderRadius: BORDER_RADIUS.md,
    marginBottom: SPACING.sm,
    backgroundColor: c.surface,
  },
  toggleRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingVertical: SPACING.md,
    marginBottom: SPACING.md,
  },
  toggleLabel: {
    flex: 1,
    fontFamily: FONTS.bodyMedium,
    fontSize: FONTS.sizes.sm,
    color: c.text,
    marginRight: SPACING.md,
  },
  toggleTrack: {
    width: 28,
    height: 28,
    borderRadius: BORDER_RADIUS.full,
    backgroundColor: c.surfaceHigh,
    borderWidth: 1,
    borderColor: c.border,
    alignItems: 'center',
    justifyContent: 'center',
  },
  toggleTrackActive: {
    backgroundColor: c.primary,
    borderColor: c.primary,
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
