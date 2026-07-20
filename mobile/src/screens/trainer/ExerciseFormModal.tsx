/**
 * ExerciseFormModal
 *
 * Bottom-sheet modal for trainers to create or edit an Exercise.
 * Handles the youtube_url/video_url DB CHECK constraint (at least one
 * of the two must be non-null) client-side before submitting.
 */

import React, { useEffect, useState } from 'react';
import {
  View,
  Text,
  StyleSheet,
  TouchableOpacity,
  Modal,
  KeyboardAvoidingView,
  Platform,
  ScrollView,
  Alert,
} from 'react-native';
import { Check } from 'lucide-react-native';
import { Button, Input, ErrorMessage } from '../../components/common';
import { supabase } from '../../services/supabase';
import { useAuthContext } from '../../contexts/AuthContext';
import { FONTS, SPACING, BORDER_RADIUS, MUSCLE_GROUPS_MK } from '../../utils/constants';
import { useTheme } from '../../theme/ThemeContext';
import type { AppColors } from '../../theme/palettes';
import type { DifficultyLevel, Exercise } from '../../types/database';

const SELECTABLE_MUSCLE_GROUPS = MUSCLE_GROUPS_MK.filter(group => group !== 'Сите');

const DIFFICULTY_OPTIONS: { value: DifficultyLevel; label: string }[] = [
  { value: 'beginner', label: 'Почетник' },
  { value: 'intermediate', label: 'Среден' },
  { value: 'advanced', label: 'Напреден' },
];

interface ExerciseFormModalProps {
  visible: boolean;
  exercise?: Exercise | null;
  onClose: () => void;
  onSaved: () => void;
}

const isVideoUrl = (url: string): boolean => {
  return url.endsWith('.mp4') || url.includes('r2.dev');
};

export const ExerciseFormModal: React.FC<ExerciseFormModalProps> = ({
  visible,
  exercise,
  onClose,
  onSaved,
}) => {
  const { user } = useAuthContext();
  const { colors } = useTheme();
  const styles = React.useMemo(() => makeStyles(colors), [colors]);
  const isEditMode = !!exercise;

  const [nameMk, setNameMk] = useState('');
  const [nameEn, setNameEn] = useState('');
  const [description, setDescription] = useState('');
  const [muscleGroups, setMuscleGroups] = useState<string[]>([]);
  const [difficulty, setDifficulty] = useState<DifficultyLevel>('beginner');
  const [videoUrlInput, setVideoUrlInput] = useState('');
  const [thumbnailUrl, setThumbnailUrl] = useState('');
  const [isStarterExercise, setIsStarterExercise] = useState(false);

  const [formError, setFormError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const [deleting, setDeleting] = useState(false);

  useEffect(() => {
    if (!visible) return;

    if (exercise) {
      setNameMk(exercise.name_mk);
      setNameEn(exercise.name_en);
      setDescription(exercise.description_mk || '');
      setMuscleGroups(exercise.muscle_groups || []);
      setDifficulty(exercise.difficulty);
      setVideoUrlInput(exercise.video_url || exercise.youtube_url || '');
      setThumbnailUrl(exercise.thumbnail_url || '');
      setIsStarterExercise(exercise.is_starter_exercise);
    } else {
      setNameMk('');
      setNameEn('');
      setDescription('');
      setMuscleGroups([]);
      setDifficulty('beginner');
      setVideoUrlInput('');
      setThumbnailUrl('');
      setIsStarterExercise(false);
    }
    setFormError(null);
  }, [visible, exercise]);

  const toggleMuscleGroup = (group: string) => {
    setMuscleGroups(prev =>
      prev.includes(group) ? prev.filter(g => g !== group) : [...prev, group]
    );
  };

  const handleClose = () => {
    if (saving || deleting) return;
    onClose();
  };

  const handleSave = async () => {
    const trimmedNameMk = nameMk.trim();
    const trimmedNameEn = nameEn.trim();
    const trimmedVideoUrl = videoUrlInput.trim();
    const trimmedThumbnail = thumbnailUrl.trim();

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
    if (!trimmedVideoUrl) {
      setFormError('Внесете видео URL (YouTube или директен линк).');
      return;
    }

    const videoUrl = isVideoUrl(trimmedVideoUrl) ? trimmedVideoUrl : null;
    const youtubeUrl = isVideoUrl(trimmedVideoUrl) ? null : trimmedVideoUrl;

    if (!videoUrl && !youtubeUrl) {
      setFormError('Внесете важечки видео URL.');
      return;
    }

    if (!user) {
      setFormError('Не сте најавени.');
      return;
    }

    setFormError(null);
    setSaving(true);

    const payload = {
      name_mk: trimmedNameMk,
      name_en: trimmedNameEn,
      description_mk: description.trim() || null,
      muscle_groups: muscleGroups,
      difficulty,
      video_url: videoUrl,
      youtube_url: youtubeUrl,
      thumbnail_url: trimmedThumbnail || null,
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

      onSaved();
      onClose();
    } catch (err: any) {
      console.error('❌ Error saving exercise:', err);
      setFormError(err.message || 'Неуспешно зачувување на вежбата.');
    } finally {
      setSaving(false);
    }
  };

  const performDelete = async () => {
    if (!exercise) return;

    try {
      setDeleting(true);
      const { error } = await supabase.from('exercises').delete().eq('id', exercise.id);
      if (error) throw error;

      onSaved();
      onClose();
    } catch (err: any) {
      console.error('❌ Error deleting exercise:', err);
      const message = err?.code === '23503'
        ? 'Вежбата се користи во тренинг и не може да се избрише.'
        : err.message || 'Неуспешно бришење на вежбата.';
      setFormError(message);
    } finally {
      setDeleting(false);
    }
  };

  const handleDelete = () => {
    Alert.alert(
      'Избриши вежба?',
      'Оваа акција не може да се врати. Ако вежбата се користи во тренинг, бришењето може да не успее.',
      [
        { text: 'Откажи', style: 'cancel' },
        { text: 'Избриши', style: 'destructive', onPress: performDelete },
      ]
    );
  };

  return (
    <Modal visible={visible} animationType="slide" transparent onRequestClose={handleClose}>
      <KeyboardAvoidingView
        style={styles.modalOverlay}
        behavior={Platform.OS === 'ios' ? 'padding' : undefined}
      >
        <View style={styles.modalContent}>
          <Text style={styles.modalTitle}>{isEditMode ? 'Уреди вежба' : 'Нова вежба'}</Text>
          <ScrollView keyboardShouldPersistTaps="handled" showsVerticalScrollIndicator={false}>
            <Input
              label="Име (мк)"
              required
              value={nameMk}
              onChangeText={setNameMk}
              placeholder="пр. Клек со шипка"
            />
            <Input
              label="Име (англиски)"
              required
              value={nameEn}
              onChangeText={setNameEn}
              placeholder="e.g. Barbell Squat"
            />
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
                    <Text style={[styles.chipText, selected && styles.chipTextSelected]}>
                      {group}
                    </Text>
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
                    <Text style={[styles.chipText, selected && styles.chipTextSelected]}>
                      {option.label}
                    </Text>
                  </TouchableOpacity>
                );
              })}
            </View>

            <Input
              label="Видео URL"
              value={videoUrlInput}
              onChangeText={setVideoUrlInput}
              placeholder="YouTube линк или .mp4 / r2.dev линк"
              autoCapitalize="none"
              autoCorrect={false}
            />
            <Input
              label="Слика URL"
              value={thumbnailUrl}
              onChangeText={setThumbnailUrl}
              placeholder="Незадолжително"
              autoCapitalize="none"
              autoCorrect={false}
            />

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

            <Button
              title="Зачувај"
              onPress={handleSave}
              variant="primary"
              fullWidth
              loading={saving}
              style={styles.saveButton}
            />
            <Button
              title="Откажи"
              onPress={handleClose}
              variant="outline"
              fullWidth
              style={styles.cancelButton}
            />

            {isEditMode && (
              <Button
                title="Избриши вежба"
                onPress={handleDelete}
                variant="danger"
                fullWidth
                loading={deleting}
                style={styles.deleteButton}
              />
            )}
          </ScrollView>
        </View>
      </KeyboardAvoidingView>
    </Modal>
  );
};

export default ExerciseFormModal;

const makeStyles = (c: AppColors) => StyleSheet.create({
  modalOverlay: {
    flex: 1,
    justifyContent: 'flex-end',
    backgroundColor: 'rgba(0,0,0,0.6)',
  },
  modalContent: {
    backgroundColor: c.surfaceOpaque,
    borderTopLeftRadius: BORDER_RADIUS.xxl,
    borderTopRightRadius: BORDER_RADIUS.xxl,
    padding: SPACING.lg,
    maxHeight: '90%',
  },
  modalTitle: {
    fontFamily: FONTS.heading,
    fontSize: FONTS.sizes.lg,
    color: c.text,
    marginBottom: SPACING.md,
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
    backgroundColor: 'rgba(56, 189, 248, 0.15)',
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
  saveButton: {
    marginTop: SPACING.sm,
  },
  cancelButton: {
    marginTop: SPACING.sm,
  },
  deleteButton: {
    marginTop: SPACING.sm,
    marginBottom: SPACING.sm,
  },
});
