/**
 * PostComposer — bottom-sheet modal for writing a post (text + optional photo).
 */

import React, { useState } from 'react';
import {
  Modal,
  View,
  Text,
  TextInput,
  StyleSheet,
  TouchableOpacity,
  KeyboardAvoidingView,
  Platform,
  ActivityIndicator,
} from 'react-native';
import { Image } from 'expo-image';
import * as ImagePicker from 'expo-image-picker';
import { ImagePlus, X } from 'lucide-react-native';
import { GlassSheet } from '../ui/Glass';
import { FONTS } from '../../utils/constants';
import { useTheme } from '../../theme/ThemeContext';
import type { AppColors } from '../../theme/palettes';

interface PostComposerProps {
  visible: boolean;
  title: string;
  onClose: () => void;
  onSubmit: (opts: { content: string; imageUri?: string; imageMimeType?: string }) => Promise<{ success: boolean; error?: string }>;
}

export const PostComposer: React.FC<PostComposerProps> = ({ visible, title, onClose, onSubmit }) => {
  const { colors } = useTheme();
  const styles = React.useMemo(() => makeStyles(colors), [colors]);
  const [content, setContent] = useState('');
  const [imageUri, setImageUri] = useState<string | null>(null);
  const [imageMime, setImageMime] = useState<string | undefined>();
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const pickImage = async () => {
    const permission = await ImagePicker.requestMediaLibraryPermissionsAsync();
    if (!permission.granted) {
      setError('Немате дозвола за пристап до фотографии');
      return;
    }
    const result = await ImagePicker.launchImageLibraryAsync({
      mediaTypes: ImagePicker.MediaTypeOptions.Images,
      quality: 0.75,
    });
    if (!result.canceled && result.assets?.length) {
      setImageUri(result.assets[0].uri);
      setImageMime(result.assets[0].mimeType);
      setError(null);
    }
  };

  const reset = () => {
    setContent('');
    setImageUri(null);
    setImageMime(undefined);
    setError(null);
  };

  const handleSubmit = async () => {
    if (!content.trim() && !imageUri) return;
    setSubmitting(true);
    setError(null);
    const result = await onSubmit({
      content,
      imageUri: imageUri || undefined,
      imageMimeType: imageMime,
    });
    setSubmitting(false);
    if (result.success) {
      reset();
      onClose();
    } else {
      setError(result.error || 'Објавата не успеа.');
    }
  };

  const canPost = Boolean(content.trim() || imageUri) && !submitting;

  return (
    <Modal visible={visible} animationType="slide" transparent onRequestClose={onClose}>
      <KeyboardAvoidingView
        style={styles.overlay}
        behavior={Platform.OS === 'ios' ? 'padding' : undefined}
      >
        <GlassSheet style={styles.sheet}>
          <View style={styles.headerRow}>
            <Text style={styles.title}>{title}</Text>
            <TouchableOpacity onPress={onClose} hitSlop={10}>
              <X size={22} color={colors.textMuted} />
            </TouchableOpacity>
          </View>

          <TextInput
            style={styles.input}
            placeholder="Напишете нешто..."
            placeholderTextColor={colors.textMuted}
            multiline
            value={content}
            onChangeText={setContent}
            maxLength={2000}
          />

          {imageUri && (
            <View style={styles.previewWrap}>
              <Image source={{ uri: imageUri }} style={styles.preview} contentFit="cover" />
              <TouchableOpacity
                style={styles.removeImage}
                onPress={() => setImageUri(null)}
                hitSlop={8}
              >
                <X size={16} color={colors.text} />
              </TouchableOpacity>
            </View>
          )}

          {error && <Text style={styles.error}>{error}</Text>}

          <View style={styles.actionsRow}>
            <TouchableOpacity style={styles.photoButton} onPress={pickImage} activeOpacity={0.8}>
              <ImagePlus size={20} color={colors.primary} />
              <Text style={styles.photoButtonText}>Фотографија</Text>
            </TouchableOpacity>
            <TouchableOpacity
              style={[styles.postButton, !canPost && styles.postButtonDisabled]}
              onPress={handleSubmit}
              disabled={!canPost}
              activeOpacity={0.85}
            >
              {submitting ? (
                <ActivityIndicator size="small" color={colors.onPrimary} />
              ) : (
                <Text style={styles.postButtonText}>Објави</Text>
              )}
            </TouchableOpacity>
          </View>
        </GlassSheet>
      </KeyboardAvoidingView>
    </Modal>
  );
};

const makeStyles = (c: AppColors) => StyleSheet.create({
  overlay: {
    flex: 1,
    backgroundColor: 'rgba(0,0,0,0.6)',
    justifyContent: 'flex-end',
  },
  sheet: {
    padding: 20,
    paddingBottom: 34,
  },
  headerRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 14,
  },
  title: {
    fontFamily: FONTS.heading,
    fontSize: FONTS.sizes.lg,
    color: c.text,
  },
  input: {
    minHeight: 90,
    maxHeight: 180,
    backgroundColor: c.surface,
    borderWidth: 1,
    borderColor: c.border,
    borderRadius: 16,
    padding: 14,
    color: c.text,
    fontFamily: FONTS.body,
    fontSize: FONTS.sizes.md,
    textAlignVertical: 'top',
  },
  previewWrap: {
    marginTop: 12,
  },
  preview: {
    width: '100%',
    aspectRatio: 4 / 3,
    borderRadius: 16,
    backgroundColor: c.surfaceHigh,
  },
  removeImage: {
    position: 'absolute',
    top: 10,
    right: 10,
    width: 28,
    height: 28,
    borderRadius: 14,
    backgroundColor: 'rgba(0,0,0,0.65)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  error: {
    marginTop: 10,
    color: c.error,
    fontFamily: FONTS.body,
    fontSize: FONTS.sizes.sm,
  },
  actionsRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginTop: 16,
  },
  photoButton: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    paddingVertical: 10,
    paddingHorizontal: 14,
    borderRadius: 999,
    backgroundColor: 'rgba(56,189,248,0.12)',
    borderWidth: 1,
    borderColor: 'rgba(56,189,248,0.30)',
  },
  photoButtonText: {
    fontFamily: FONTS.bodyMedium,
    fontSize: FONTS.sizes.sm,
    color: c.primaryLight,
  },
  postButton: {
    paddingVertical: 12,
    paddingHorizontal: 28,
    borderRadius: 999,
    backgroundColor: c.primary,
    minWidth: 110,
    alignItems: 'center',
  },
  postButtonDisabled: {
    opacity: 0.45,
  },
  postButtonText: {
    fontFamily: FONTS.bodySemiBold,
    fontSize: FONTS.sizes.md,
    color: c.onPrimary,
  },
});
