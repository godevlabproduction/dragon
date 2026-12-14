/**
 * ComposePostScreen · full-screen post composer (native-stack push · back
 * arrow + native swipe-back gesture from the navigator).
 *
 * Flow: pick a photo first (original, uncropped), then choose how to frame
 * it · Квадрат/Портрет/Пејзаж open an interactive crop screen (pinch to
 * zoom, drag to reposition · ImageCropSheet) so the user decides exactly
 * where the frame sits, baked via expo-image-manipulator. Цела слика keeps
 * it fully uncropped and displays/uploads it letterboxed (contentFit="contain").
 *
 * `onSubmit` travels in via route params (a plain in-memory callback, not
 * a serialized value — fine for same-app stack navigation) so this screen
 * doesn't need to know whether it's posting to the main feed or a group.
 */

import React, { useState } from 'react';
import {
  View,
  Text,
  TextInput,
  ScrollView,
  StyleSheet,
  TouchableOpacity,
  Platform,
  ActivityIndicator,
} from 'react-native';
import { KeyboardAvoidingView } from '../../components/ui/KeyboardAvoidingView';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useNavigation, useRoute, RouteProp } from '@react-navigation/native';
import { Image } from 'expo-image';
import * as ImagePicker from 'expo-image-picker';
import { ChevronLeft, ImagePlus, X, Square, RectangleVertical, RectangleHorizontal, Maximize } from 'lucide-react-native';
import { ImageCropSheet } from '../../components/social/ImageCropSheet';
import { FONTS, SPACING } from '../../utils/constants';
import { useTheme } from '../../theme/ThemeContext';
import type { AppColors } from '../../theme/palettes';
import type { RootStackParamList } from '../../navigation/types';
import { AmbientBackground } from '../../components/ui/Glass';

/** Framing choices applied AFTER picking · square/portrait/landscape crop the
 * real pixels (centered) via expo-image-manipulator, fit keeps every pixel
 * and just displays/uploads the original, letterboxed. */
const FRAME_OPTIONS = [
  { key: 'square', label: 'Квадрат', ratio: 1, Icon: Square },
  { key: 'portrait', label: 'Портрет', ratio: 4 / 5, Icon: RectangleVertical },
  { key: 'landscape', label: 'Пејзаж', ratio: 16 / 9, Icon: RectangleHorizontal },
  { key: 'fit', label: 'Цела слика', ratio: null, Icon: Maximize },
] as const;
type FrameKey = (typeof FRAME_OPTIONS)[number]['key'];

interface PickedImage {
  /** Original, never-recompressed picked file · frame switches always
   * re-crop from this so choices are reversible without quality loss. */
  originalUri: string;
  originalWidth: number;
  originalHeight: number;
  mime?: string;
}

type ComposePostRouteProp = RouteProp<RootStackParamList, 'ComposePost'>;

const ComposePostScreen: React.FC = () => {
  const navigation = useNavigation();
  const route = useRoute<ComposePostRouteProp>();
  const { title, onSubmit } = route.params;
  const { colors } = useTheme();
  const styles = React.useMemo(() => makeStyles(colors), [colors]);
  const [content, setContent] = useState('');
  const [picked, setPicked] = useState<PickedImage | null>(null);
  const [displayUri, setDisplayUri] = useState<string | null>(null);
  const [frameKey, setFrameKey] = useState<FrameKey>('fit');
  const [displayRatio, setDisplayRatio] = useState(1);
  const [cropTarget, setCropTarget] = useState<(typeof FRAME_OPTIONS)[number] | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [uploadPct, setUploadPct] = useState<number | null>(null);
  const [error, setError] = useState<string | null>(null);

  const pickImage = async () => {
    const permission = await ImagePicker.requestMediaLibraryPermissionsAsync();
    if (!permission.granted) {
      setError('Немате дозвола за пристап до фотографии');
      return;
    }
    const result = await ImagePicker.launchImageLibraryAsync({
      mediaTypes: ImagePicker.MediaTypeOptions.Images,
      quality: 0.9,
    });
    if (result.canceled || !result.assets?.length) return;
    const asset = result.assets[0];
    setPicked({
      originalUri: asset.uri,
      originalWidth: asset.width,
      originalHeight: asset.height,
      mime: asset.mimeType,
    });
    setDisplayUri(asset.uri);
    setDisplayRatio(asset.width / asset.height);
    setFrameKey('fit');
    setError(null);
  };

  /** Square/portrait/landscape open the interactive crop screen (the user
   * positions it); fit just reverts to the untouched original. Re-cropping
   * always starts from the original, never a previous crop. */
  const applyFrame = (option: (typeof FRAME_OPTIONS)[number]) => {
    if (!picked) return;
    if (option.ratio === null) {
      setFrameKey('fit');
      setDisplayUri(picked.originalUri);
      setDisplayRatio(picked.originalWidth / picked.originalHeight);
      return;
    }
    setCropTarget(option);
  };

  const handleCropConfirm = (croppedUri: string) => {
    if (!cropTarget) return;
    setFrameKey(cropTarget.key);
    setDisplayUri(croppedUri);
    setDisplayRatio(cropTarget.ratio!);
    setCropTarget(null);
  };

  const handleSubmit = async () => {
    if (!content.trim() && !displayUri) return;
    setSubmitting(true);
    setUploadPct(displayUri ? 0 : null);
    setError(null);
    const result = await onSubmit({
      content,
      imageUri: displayUri || undefined,
      imageMimeType: frameKey === 'fit' ? picked?.mime : 'image/jpeg',
      onImageProgress: displayUri ? setUploadPct : undefined,
    });
    setSubmitting(false);
    setUploadPct(null);
    if (result.success) {
      navigation.goBack();
    } else {
      setError(result.error || 'Објавата не успеа.');
    }
  };

  const canPost = Boolean(content.trim() || displayUri) && !submitting;

  return (
    <View style={styles.root}>
      <AmbientBackground />
      <SafeAreaView style={styles.safe}>
        <KeyboardAvoidingView style={styles.flex} behavior={Platform.OS === 'ios' ? 'padding' : 'height'}>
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
            <Text style={styles.heading} numberOfLines={1}>
              {title}
            </Text>
            <View style={styles.backButton} />
          </View>

          <ScrollView style={styles.body} keyboardShouldPersistTaps="handled">
            <TextInput
              style={styles.input}
              placeholder="Напишете нешто..."
              placeholderTextColor={colors.textMuted}
              multiline
              value={content}
              onChangeText={setContent}
              maxLength={2000}
            />

            {displayUri ? (
              <>
                <View style={styles.previewWrap}>
                  <Image
                    source={{ uri: displayUri }}
                    style={[styles.preview, { aspectRatio: displayRatio }]}
                    contentFit={frameKey === 'fit' ? 'contain' : 'cover'}
                  />
                  {uploadPct !== null && (
                    <View style={styles.uploadOverlay} pointerEvents="none">
                      <ActivityIndicator size="small" color="#fff" />
                      {uploadPct !== null && <Text style={styles.uploadOverlayText}>{uploadPct}%</Text>}
                    </View>
                  )}
                  <TouchableOpacity
                    style={styles.removeImage}
                    onPress={() => {
                      setPicked(null);
                      setDisplayUri(null);
                    }}
                    hitSlop={8}
                  >
                    <X size={16} color="#FFFFFF" />
                  </TouchableOpacity>
                </View>

                <View style={styles.aspectRow}>
                  {FRAME_OPTIONS.map(option => {
                    const selected = option.key === frameKey;
                    return (
                      <TouchableOpacity
                        key={option.key}
                        style={[styles.aspectOption, selected && styles.aspectOptionSelected]}
                        onPress={() => applyFrame(option)}
                        activeOpacity={0.8}
                      >
                        <option.Icon size={18} color={selected ? colors.primary : colors.textMuted} />
                        <Text style={[styles.aspectOptionText, selected && styles.aspectOptionTextSelected]}>
                          {option.label}
                        </Text>
                      </TouchableOpacity>
                    );
                  })}
                </View>
              </>
            ) : (
              <TouchableOpacity style={styles.uploadButton} onPress={pickImage} activeOpacity={0.8}>
                <ImagePlus size={22} color={colors.primary} />
                <Text style={styles.uploadButtonText}>Прикачи слика</Text>
              </TouchableOpacity>
            )}

            {error && <Text style={styles.error}>{error}</Text>}
          </ScrollView>

          <View style={styles.footer}>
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
        </KeyboardAvoidingView>
      </SafeAreaView>

      {picked && cropTarget && (
        <ImageCropSheet
          visible
          uri={picked.originalUri}
          imageWidth={picked.originalWidth}
          imageHeight={picked.originalHeight}
          ratio={cropTarget.ratio!}
          onCancel={() => setCropTarget(null)}
          onConfirm={handleCropConfirm}
        />
      )}
    </View>
  );
};

const makeStyles = (c: AppColors) => StyleSheet.create({
  root: { flex: 1, backgroundColor: c.background },
  safe: { flex: 1, backgroundColor: 'transparent' },
  flex: { flex: 1 },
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
  body: {
    flex: 1,
    paddingHorizontal: SPACING.lg,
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
  uploadButton: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    marginTop: 12,
    paddingVertical: 16,
    borderRadius: 16,
    backgroundColor: c.surface,
    borderWidth: 1,
    borderStyle: 'dashed',
    borderColor: c.border,
  },
  uploadButtonText: {
    fontFamily: FONTS.bodyMedium,
    fontSize: FONTS.sizes.sm,
    color: c.primary,
  },
  aspectRow: {
    flexDirection: 'row',
    gap: SPACING.sm,
    marginTop: 10,
  },
  aspectOption: {
    flex: 1,
    alignItems: 'center',
    gap: 6,
    paddingVertical: 12,
    borderRadius: 16,
    backgroundColor: c.surface,
    borderWidth: 1,
    borderColor: c.border,
  },
  aspectOptionSelected: {
    backgroundColor: c.primaryTint,
    borderColor: c.primaryTintBorder,
  },
  aspectOptionText: {
    fontFamily: FONTS.bodyMedium,
    fontSize: FONTS.sizes.xs,
    color: c.textMuted,
  },
  aspectOptionTextSelected: {
    color: c.primaryLight,
  },
  previewWrap: {
    marginTop: 12,
  },
  preview: {
    width: '100%',
    maxHeight: 420,
    borderRadius: 16,
    backgroundColor: c.surfaceHigh,
  },
  uploadOverlay: {
    ...StyleSheet.absoluteFillObject,
    borderRadius: 16,
    backgroundColor: 'rgba(0,0,0,0.45)',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
  },
  uploadOverlayText: {
    fontFamily: FONTS.bodySemiBold,
    fontSize: FONTS.sizes.sm,
    color: '#fff',
  },
  removeImage: {
    position: 'absolute',
    top: 10,
    right: 10,
    width: 28,
    height: 28,
    borderRadius: 14,
    backgroundColor: c.scrim,
    alignItems: 'center',
    justifyContent: 'center',
  },
  error: {
    marginTop: 10,
    color: c.error,
    fontFamily: FONTS.body,
    fontSize: FONTS.sizes.sm,
  },
  footer: {
    paddingHorizontal: SPACING.lg,
    paddingTop: SPACING.sm,
    paddingBottom: SPACING.lg,
    borderTopWidth: 1,
    borderTopColor: c.border,
  },
  postButton: {
    paddingVertical: 14,
    borderRadius: 999,
    backgroundColor: c.primary,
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

export default ComposePostScreen;
