/**
 * PersonalDataScreen · full-screen editor for personal data: avatar, full
 * name, height, gender and birth date.
 */

import React, { useState } from 'react';
import { View, Text, StyleSheet, ScrollView, TouchableOpacity, Image, KeyboardAvoidingView, Platform } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useNavigation } from '@react-navigation/native';
import * as ImagePicker from 'expo-image-picker';
import { ChevronLeft, Camera } from 'lucide-react-native';
import { useAuthContext } from '../../contexts/AuthContext';
import { supabase } from '../../services/supabase';
import { Button, Input, ErrorMessage, SelectChip, useToast } from '../../components/common';
import { FONTS, SPACING } from '../../utils/constants';
import { useTheme } from '../../theme/ThemeContext';
import { AmbientBackground } from '../../components/ui/Glass';
import type { AppColors } from '../../theme/palettes';
import { buildBirthDate } from '../../components/onboarding/OnboardingGate';
import { toUserMessage } from '../../utils/errors';

const AVATARS_BUCKET = 'avatars';

const parseHeight = (value: string): number | null | undefined => {
  if (!value.trim()) return undefined;
  const n = Number(value.replace(',', '.'));
  return Number.isFinite(n) && n > 0 ? n : null;
};

const GENDER_OPTIONS: { value: 'male' | 'female'; label: string }[] = [
  { value: 'male', label: 'Маж' },
  { value: 'female', label: 'Жена' },
];

/** Splits YYYY-MM-DD into editable day/month/year strings. */
const splitBirthDate = (value: string | null | undefined): { day: string; month: string; year: string } => {
  const match = /^(\d{4})-(\d{2})-(\d{2})/.exec(value || '');
  if (!match) return { day: '', month: '', year: '' };
  return { day: match[3], month: match[2], year: match[1] };
};

const PersonalDataScreen: React.FC = () => {
  const navigation = useNavigation<any>();
  const { user, profile, refreshProfile } = useAuthContext();
  const { colors } = useTheme();
  const toast = useToast();
  const styles = React.useMemo(() => makeStyles(colors), [colors]);

  const initialBirth = splitBirthDate(profile?.birth_date);
  const [fullName, setFullName] = useState(profile?.full_name || '');
  const [height, setHeight] = useState(
    profile?.height_cm != null ? String(profile.height_cm) : ''
  );
  const [gender, setGender] = useState<'male' | 'female' | null>(profile?.gender ?? null);
  const [birthDay, setBirthDay] = useState(initialBirth.day);
  const [birthMonth, setBirthMonth] = useState(initialBirth.month);
  const [birthYear, setBirthYear] = useState(initialBirth.year);
  const [avatarUrl, setAvatarUrl] = useState(profile?.avatar_url || null);
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const [uploadingAvatar, setUploadingAvatar] = useState(false);

  const initial = (fullName || profile?.username || '?').charAt(0).toUpperCase();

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
      setError(toUserMessage(err, 'Неуспешно поставување на профилна слика.'));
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

    // Empty date fields clear the birth date; anything else must be valid.
    const birthEmpty = !birthDay.trim() && !birthMonth.trim() && !birthYear.trim();
    const birthDate = birthEmpty ? null : buildBirthDate(birthDay, birthMonth, birthYear);
    if (!birthEmpty && !birthDate) {
      setError('Внесете важечки датум на раѓање.');
      return;
    }

    const updates: Record<string, any> = {};
    if (trimmedName !== (profile?.full_name || '')) {
      updates.full_name = trimmedName || null;
    }
    if (heightValue !== undefined && heightValue !== profile?.height_cm) {
      updates.height_cm = heightValue;
    }
    if (gender !== (profile?.gender ?? null)) {
      updates.gender = gender;
    }
    if (birthDate !== (profile?.birth_date ?? null)) {
      updates.birth_date = birthDate;
    }

    if (Object.keys(updates).length === 0) {
      navigation.goBack();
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
      toast.success('Податоците се зачувани.');
      navigation.goBack();
    } catch (err: any) {
      setError(toUserMessage(err, 'Неуспешно зачувување.'));
      toast.error('Неуспешно зачувување. Обиди се повторно.');
    } finally {
      setSaving(false);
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
        <Text style={styles.heading}>Лични податоци</Text>
        <View style={styles.spacer} />
      </View>

      <ScrollView style={styles.scroll} contentContainerStyle={styles.scrollContent} keyboardShouldPersistTaps="handled">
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

        <Input label="Име и презиме" value={fullName} onChangeText={setFullName} placeholder="пр. Марко Марковски" />
        <Input label="Висина (см)" value={height} onChangeText={setHeight} placeholder="пр. 180" keyboardType="numeric" />

        <Text style={styles.fieldLabel}>Пол</Text>
        <View style={styles.genderRow}>
          {GENDER_OPTIONS.map(option => (
            <SelectChip
              key={option.value}
              label={option.label}
              selected={gender === option.value}
              onPress={() => setGender(option.value)}
              style={styles.genderChip}
            />
          ))}
        </View>

        <Text style={styles.fieldLabel}>Датум на раѓање</Text>
        <View style={styles.dateRow}>
          <Input
            label="Ден"
            value={birthDay}
            onChangeText={setBirthDay}
            placeholder="ДД"
            keyboardType="number-pad"
            maxLength={2}
            containerStyle={styles.dateField}
          />
          <Input
            label="Месец"
            value={birthMonth}
            onChangeText={setBirthMonth}
            placeholder="ММ"
            keyboardType="number-pad"
            maxLength={2}
            containerStyle={styles.dateField}
          />
          <Input
            label="Година"
            value={birthYear}
            onChangeText={setBirthYear}
            placeholder="ГГГГ"
            keyboardType="number-pad"
            maxLength={4}
            containerStyle={styles.dateFieldWide}
          />
        </View>

        {error && <ErrorMessage message={error} />}
      </ScrollView>

      <View style={styles.footer}>
        <Button title="Зачувај" onPress={handleSave} variant="primary" fullWidth loading={saving} />
      </View>
      </KeyboardAvoidingView>
      </SafeAreaView>
    </View>
  );
};

export default PersonalDataScreen;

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
  fieldLabel: {
    fontFamily: FONTS.bodyMedium,
    fontSize: FONTS.sizes.sm,
    color: c.textSecondary,
    marginBottom: SPACING.sm,
  },
  genderRow: {
    flexDirection: 'row',
    gap: SPACING.sm,
    marginBottom: SPACING.md,
  },
  genderChip: {
    flex: 1,
  },
  dateRow: {
    flexDirection: 'row',
    gap: SPACING.sm,
  },
  dateField: {
    flex: 1,
  },
  dateFieldWide: {
    flex: 1.4,
  },
  footer: {
    paddingHorizontal: 20,
    paddingTop: 10,
    paddingBottom: 30,
    borderTopWidth: 1,
    borderTopColor: c.border,
  },
});
