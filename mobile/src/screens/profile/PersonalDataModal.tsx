/**
 * PersonalDataModal
 *
 * Bottom-sheet modal for editing personal data: avatar, full name and height.
 */

import React, { useState } from 'react';
import {
  View,
  Text,
  StyleSheet,
  Modal,
  KeyboardAvoidingView,
  Platform,
  ScrollView,
  TouchableOpacity,
  Image,
} from 'react-native';
import * as ImagePicker from 'expo-image-picker';
import { Camera } from 'lucide-react-native';
import { useAuthContext } from '../../contexts/AuthContext';
import { supabase } from '../../services/supabase';
import { Button, Input, ErrorMessage } from '../../components/common';
import { FONTS, SPACING, BORDER_RADIUS } from '../../utils/constants';
import { useTheme } from '../../theme/ThemeContext';
import type { AppColors } from '../../theme/palettes';

const AVATARS_BUCKET = 'avatars';

interface PersonalDataModalProps {
  visible: boolean;
  onClose: () => void;
}

const parseHeight = (value: string): number | null | undefined => {
  if (!value.trim()) return undefined;
  const n = Number(value.replace(',', '.'));
  return Number.isFinite(n) && n > 0 ? n : null;
};

const PersonalDataModal: React.FC<PersonalDataModalProps> = ({ visible, onClose }) => {
  const { user, profile, refreshProfile } = useAuthContext();
  const { colors } = useTheme();
  const styles = React.useMemo(() => makeStyles(colors), [colors]);

  const [fullName, setFullName] = useState(profile?.full_name || '');
  const [height, setHeight] = useState(
    profile?.height_cm != null ? String(profile.height_cm) : ''
  );
  const [avatarUrl, setAvatarUrl] = useState(profile?.avatar_url || null);
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const [uploadingAvatar, setUploadingAvatar] = useState(false);

  const initial = (fullName || profile?.username || '?').charAt(0).toUpperCase();

  const resetAndClose = () => {
    setError(null);
    onClose();
  };

  const handlePickAvatar = async () => {
    if (!user) return;

    const permission = await ImagePicker.requestMediaLibraryPermissionsAsync();
    if (!permission.granted) {
      setError('Немате дозвола за пристап до фотографии');
      return;
    }

    const result = await ImagePicker.launchImageLibraryAsync({
      mediaTypes: ImagePicker.MediaTypeOptions.Images,
      quality: 0.7,
      allowsEditing: true,
      aspect: [1, 1],
    });

    if (result.canceled || !result.assets?.length) return;

    try {
      setUploadingAvatar(true);
      setError(null);

      const asset = result.assets[0];
      const storagePath = `${user.id}/avatar.jpg`;

      const response = await fetch(asset.uri);
      const blob = await response.blob();

      const { error: uploadError } = await supabase.storage
        .from(AVATARS_BUCKET)
        .upload(storagePath, blob, {
          contentType: asset.mimeType || 'image/jpeg',
          upsert: true,
        });

      if (uploadError) throw uploadError;

      const { data: publicUrlData } = supabase.storage
        .from(AVATARS_BUCKET)
        .getPublicUrl(storagePath);

      // Bust CDN/client caching so the new avatar shows immediately.
      const freshUrl = `${publicUrlData.publicUrl}?t=${Date.now()}`;

      const { error: updateError } = await supabase
        .from('profiles')
        .update({ avatar_url: freshUrl })
        .eq('id', user.id);

      if (updateError) throw updateError;

      setAvatarUrl(freshUrl);
      await refreshProfile();
    } catch (err: any) {
      setError(err.message || 'Неуспешно поставување на профилна слика.');
    } finally {
      setUploadingAvatar(false);
    }
  };

  const handleSave = async () => {
    if (!user) return;

    const trimmedName = fullName.trim();
    const heightValue = parseHeight(height);

    if (heightValue === null) {
      setError('Внесете важечка висина.');
      return;
    }

    const updates: Record<string, any> = {};
    if (trimmedName !== (profile?.full_name || '')) {
      updates.full_name = trimmedName || null;
    }
    if (heightValue !== undefined && heightValue !== profile?.height_cm) {
      updates.height_cm = heightValue;
    }

    if (Object.keys(updates).length === 0) {
      resetAndClose();
      return;
    }

    try {
      setSaving(true);
      setError(null);

      const { error: updateError } = await supabase
        .from('profiles')
        .update(updates)
        .eq('id', user.id);

      if (updateError) throw updateError;

      await refreshProfile();
      resetAndClose();
    } catch (err: any) {
      setError(err.message || 'Неуспешно зачувување.');
    } finally {
      setSaving(false);
    }
  };

  return (
    <Modal visible={visible} animationType="slide" transparent onRequestClose={resetAndClose}>
      <KeyboardAvoidingView
        style={styles.overlay}
        behavior={Platform.OS === 'ios' ? 'padding' : undefined}
      >
        <View style={styles.sheet}>
          <Text style={styles.title}>Лични податоци</Text>
          <ScrollView keyboardShouldPersistTaps="handled">
            <View style={styles.avatarSection}>
              <TouchableOpacity
                style={styles.avatarTouchable}
                onPress={handlePickAvatar}
                activeOpacity={0.8}
                disabled={uploadingAvatar}
              >
                {avatarUrl ? (
                  <Image source={{ uri: avatarUrl }} style={styles.avatarImage} />
                ) : (
                  <View style={styles.avatarPlaceholder}>
                    <Text style={styles.avatarInitial}>{initial}</Text>
                  </View>
                )}
                <View style={styles.avatarCameraBadge}>
                  <Camera size={16} color={colors.onPrimary} />
                </View>
              </TouchableOpacity>
              <Text style={styles.avatarHint}>
                {uploadingAvatar ? 'Се вчитува...' : 'Допри за промена на сликата'}
              </Text>
            </View>

            <Input
              label="Име и презиме"
              value={fullName}
              onChangeText={setFullName}
              placeholder="пр. Марко Марковски"
            />
            <Input
              label="Висина (см)"
              value={height}
              onChangeText={setHeight}
              placeholder="пр. 180"
              keyboardType="numeric"
            />

            {error && <ErrorMessage message={error} />}

            <Button title="Зачувај" onPress={handleSave} variant="primary" fullWidth loading={saving} />
            <Button
              title="Откажи"
              onPress={resetAndClose}
              variant="outline"
              fullWidth
              style={styles.cancelButton}
            />
          </ScrollView>
        </View>
      </KeyboardAvoidingView>
    </Modal>
  );
};

const makeStyles = (c: AppColors) => StyleSheet.create({
  overlay: {
    flex: 1,
    justifyContent: 'flex-end',
    backgroundColor: 'rgba(0,0,0,0.6)',
  },
  sheet: {
    backgroundColor: c.surfaceOpaque,
    borderTopLeftRadius: BORDER_RADIUS.xxl,
    borderTopRightRadius: BORDER_RADIUS.xxl,
    padding: SPACING.lg,
    maxHeight: '85%',
  },
  title: {
    fontFamily: FONTS.heading,
    fontSize: FONTS.sizes.lg,
    color: c.text,
    marginBottom: SPACING.md,
  },
  avatarSection: {
    alignItems: 'center',
    marginBottom: SPACING.lg,
  },
  avatarTouchable: {
    width: 96,
    height: 96,
    borderRadius: 48,
  },
  avatarImage: {
    width: 96,
    height: 96,
    borderRadius: 48,
  },
  avatarPlaceholder: {
    width: 96,
    height: 96,
    borderRadius: 48,
    backgroundColor: c.surfaceHigh,
    alignItems: 'center',
    justifyContent: 'center',
  },
  avatarInitial: {
    color: c.text,
    fontSize: 32,
    fontFamily: FONTS.heading,
  },
  avatarCameraBadge: {
    position: 'absolute',
    bottom: 0,
    right: 0,
    width: 28,
    height: 28,
    borderRadius: 14,
    backgroundColor: c.primary,
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 2,
    borderColor: c.surface,
  },
  avatarHint: {
    color: c.textMuted,
    fontSize: FONTS.sizes.xs,
    fontFamily: FONTS.body,
    marginTop: SPACING.sm,
  },
  cancelButton: {
    marginTop: SPACING.sm,
  },
});

export default PersonalDataModal;
