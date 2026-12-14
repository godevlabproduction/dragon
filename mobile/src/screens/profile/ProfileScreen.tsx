/**
 * ProfileScreen
 *
 * Stitch-styled profile hub: centered avatar with gold ring,
 * real quick-stats row, account settings menu and sign-out.
 */

import React, { useRef, useState } from 'react';
import { View, Text, StyleSheet, TouchableOpacity, Alert, Image, Switch, Linking } from 'react-native';
import {
  UserCog,
  CalendarClock,
  LogOut,
  ChevronRight,
  Zap,
  Users,
  UserPlus,
  Eye,
  Award,
  ShieldCheck,
  Trash2,
} from 'lucide-react-native';
import { useNavigation } from '@react-navigation/native';
import Constants from 'expo-constants';
import { useAuthContext } from '../../contexts/AuthContext';
import { supabase } from '../../services/supabase';
import { useWorkoutStats } from '../../hooks/useWorkoutStats';
import { useProgress } from '../../hooks/useProgress';
import { ScreenContainer, ScreenErrorBoundary } from '../../components/ui';
import { Skeleton, useToast } from '../../components/common';
import { APP_CONFIG, FONTS, SPACING } from '../../utils/constants';
import { useTheme, ThemeMode } from '../../theme/ThemeContext';
import type { AppColors } from '../../theme/palettes';
import { GymPhoto, GYM_PHOTOS } from '../../components/ui/GymPhoto';

const THEME_OPTIONS: { mode: ThemeMode; label: string }[] = [
  { mode: 'system', label: 'Систем' },
  { mode: 'light', label: 'Светла' },
  { mode: 'dark', label: 'Темна' },
];

// NOTE: no "дневна цел %" concept exists anywhere in the codebase (no daily-goal
// field/table). Substituted with real data: current weight (useProgress) and
// total workout sessions (useWorkoutStats).

const ProfileContent: React.FC = () => {
  const navigation = useNavigation();
  const { profile, signOut, refreshProfile } = useAuthContext();
  const { colors, mode, setMode } = useTheme();
  const styles = React.useMemo(() => makeStyles(colors), [colors]);
  const toast = useToast();
  const [shareProgress, setShareProgress] = useState(profile?.share_progress ?? true);

  const toggleShareProgress = async (value: boolean) => {
    setShareProgress(value);
    const { error } = await supabase
      .from('profiles')
      .update({ share_progress: value })
      .eq('id', profile?.id);
    if (error) {
      console.error('❌ Error updating share_progress:', error);
      setShareProgress(!value);
      toast.error('Промената не е зачувана. Обидете се повторно.');
    } else {
      refreshProfile();
    }
  };
  const { stats } = useWorkoutStats();
  const { latestEntry } = useProgress();
  const [deleting, setDeleting] = useState(false);
  const deletingRef = useRef(false);

  // No profile yet (initial auth load) · skeleton mirrors the real layout.
  if (!profile) {
    return (
      <ScreenContainer withHeader hasDock={false}>
        <View style={styles.header}>
          <Skeleton circle width={96} />
          <Skeleton width={150} height={20} style={{ marginTop: SPACING.md }} />
          <Skeleton width={190} height={12} style={{ marginTop: SPACING.sm }} />
        </View>
        <View style={styles.statsRow}>
          <Skeleton height={92} radius={20} style={{ flex: 1 }} />
          <Skeleton height={92} radius={20} style={{ flex: 1 }} />
        </View>
        <Skeleton height={230} radius={20} style={{ marginTop: SPACING.lg }} />
      </ScreenContainer>
    );
  }

  const handleSignOut = () => {
    Alert.alert('Одјава', 'Дали сте сигурни дека сакате да се одјавите?', [
      { text: 'Откажи', style: 'cancel' },
      {
        text: 'Одјави се',
        style: 'destructive',
        onPress: () => signOut(),
      },
    ]);
  };

  // App Store Guideline 5.1.1(v): account creation requires an in-app path
  // to account deletion, completed natively here (not a website redirect —
  // draganjovanov.com/delete-account still exists as the Google Play
  // "Delete account URL" and as a fallback, but calls the same
  // delete-own-account Edge Function this does). Two-step destructive
  // confirmation, then the function verifies the caller's own session,
  // cleans up their storage objects, and deletes the account via the Auth
  // Admin API (a plain SQL delete against auth.users isn't permitted in
  // this project — see supabase/migrations/025).
  const performDelete = async () => {
    if (deletingRef.current) return;
    deletingRef.current = true;
    setDeleting(true);
    try {
      const { data: { session } } = await supabase.auth.getSession();
      if (!session?.access_token) {
        toast.error('Сесијата истече. Најави се повторно.');
        return;
      }
      const { error } = await supabase.functions.invoke('delete-own-account', {
        method: 'POST',
        headers: { Authorization: `Bearer ${session.access_token}` },
      });
      if (error) {
        console.error('❌ delete-own-account:', error);
        toast.error('Бришењето не успеа. Обиди се повторно.');
        return;
      }
      await signOut();
    } catch (err: any) {
      console.error('❌ delete-own-account:', err);
      toast.error('Бришењето не успеа. Обиди се повторно.');
    } finally {
      deletingRef.current = false;
      setDeleting(false);
    }
  };

  const handleDeleteAccount = () => {
    Alert.alert(
      'Бришење сметка',
      'Ова трајно ќе ги избрише твојот профил и сите поврзани податоци (тренинзи, исхрана, фотографии, пораки). Ова не може да се врати.',
      [
        { text: 'Откажи', style: 'cancel' },
        {
          text: 'Продолжи',
          style: 'destructive',
          onPress: () => {
            Alert.alert(
              'Дали си сигурен/на?',
              'Ова е последен чекор. Профилот и сите податоци ќе бидат трајно избришани.',
              [
                { text: 'Откажи', style: 'cancel' },
                { text: 'Избриши трајно', style: 'destructive', onPress: () => void performDelete() },
              ]
            );
          },
        },
      ]
    );
  };

  const openPrivacyPolicy = () => {
    Linking.openURL(APP_CONFIG.PRIVACY_URL).catch(err => {
      console.error('❌ open privacy policy:', err);
      toast.error('Страницата не се отвори. Обиди се повторно.');
    });
  };

  const initial = (profile.full_name || profile.username || '?').charAt(0).toUpperCase();
  const weightValue = latestEntry?.weight_kg != null ? String(Math.round(latestEntry.weight_kg * 10) / 10) : '-';
  const appVersion = Constants.expoConfig?.version || '1.0.0';

  return (
    <ScreenContainer withHeader hasDock={false}>
      {/* Header */}
      <GymPhoto source={GYM_PHOTOS.reception} height={140} style={styles.cover} />
      <View style={styles.header}>
        <View style={styles.avatarRing}>
          {profile.avatar_url ? (
            <Image source={{ uri: profile.avatar_url }} style={styles.avatarImage} />
          ) : (
            <View style={styles.avatar}>
              <Text style={styles.avatarText}>{initial}</Text>
            </View>
          )}
        </View>
        <Text style={styles.name}>{profile.full_name || profile.username}</Text>
        <Text style={styles.email}>{profile.email}</Text>
      </View>

      {/* Quick stats */}
      <View style={styles.statsRow}>
        <View style={styles.statCard}>
          <Text style={styles.statLabel}>ТЕКОВНА ТЕЖИНА</Text>
          <View style={styles.statValueRow}>
            <Text style={styles.statValue}>{weightValue}</Text>
            {weightValue !== '-' && <Text style={styles.statUnit}>кг</Text>}
          </View>
        </View>
        <View style={styles.statCard}>
          <Text style={styles.statLabel}>ТРЕНИНЗИ</Text>
          <View style={styles.statValueRow}>
            <Text style={styles.statValue}>{stats?.sessions ?? 0}</Text>
            <Zap size={18} color={colors.primary} fill={colors.primary} />
          </View>
        </View>
      </View>

      {/* Menu */}
      <Text style={styles.sectionLabel}>ПОСТАВКИ НА СМЕТКА</Text>
      <View style={styles.menuCard}>
        {profile?.is_trainer && (
          <>
            <MenuRow
              icon={Users}
              label="Мои клиенти"
              onPress={() => navigation.navigate('TrainerClients' as never)}
            />
            <View style={styles.divider} />
          </>
        )}
        <MenuRow icon={UserCog} label="Лични податоци" onPress={() => navigation.navigate('PersonalData' as never)} />
        <View style={styles.divider} />
        <MenuRow icon={Award} label="За тренерот" onPress={() => navigation.navigate('CoachStory' as never)} />
        <View style={styles.divider} />
        <MenuRow
          icon={UserPlus}
          label="Пријатели"
          onPress={() => navigation.navigate('Friends' as never)}
        />
        <View style={styles.divider} />
        <MenuRow
          icon={CalendarClock}
          label="Историја на тренинзи"
          onPress={() => navigation.navigate('WorkoutHistory' as never)}
        />
        <View style={styles.divider} />
        <View style={styles.menuRow}>
          <View style={styles.menuRowLeft}>
            <View style={styles.menuIconCircle}>
              <Eye size={20} color={colors.primary} />
            </View>
            <Text style={styles.menuLabel}>Јавен напредок</Text>
          </View>
          <Switch
            value={shareProgress}
            onValueChange={toggleShareProgress}
            trackColor={{ false: colors.surfaceHighest, true: colors.primaryTintBorder }}
            thumbColor={shareProgress ? colors.primary : colors.lightGray}
          />
        </View>
        <View style={styles.divider} />
        <MenuRow icon={ShieldCheck} label="Политика за приватност" onPress={openPrivacyPolicy} />
      </View>

      {/* Appearance */}
      <Text style={styles.sectionLabel}>ИЗГЛЕД</Text>
      <View style={styles.themeRow}>
        {THEME_OPTIONS.map(opt => {
          const active = mode === opt.mode;
          return (
            <TouchableOpacity
              key={opt.mode}
              style={[styles.themeChip, active && styles.themeChipActive]}
              onPress={() => setMode(opt.mode)}
              activeOpacity={0.8}
            >
              <Text style={[styles.themeChipText, active && styles.themeChipTextActive]}>
                {opt.label}
              </Text>
            </TouchableOpacity>
          );
        })}
      </View>

      {/* Sign out */}
      <TouchableOpacity style={styles.signOutButton} onPress={handleSignOut} activeOpacity={0.8}>
        <LogOut size={20} color={colors.error} />
        <Text style={styles.signOutText}>Одјави се</Text>
      </TouchableOpacity>

      <TouchableOpacity
        style={styles.deleteAccountButton}
        onPress={handleDeleteAccount}
        activeOpacity={0.7}
        disabled={deleting}
        accessibilityRole="button"
        accessibilityLabel="Избриши сметка"
      >
        <Trash2 size={15} color={colors.textMuted} />
        <Text style={styles.deleteAccountText}>{deleting ? 'Се брише...' : 'Избриши сметка'}</Text>
      </TouchableOpacity>

      <Text style={styles.versionCaption}>
        Верзија {appVersion} • Dragon
      </Text>

    </ScreenContainer>
  );
};

const MenuRow: React.FC<{
  icon: React.ComponentType<any>;
  label: string;
  onPress?: () => void;
}> = ({ icon: Icon, label, onPress }) => {
  const { colors } = useTheme();
  const styles = React.useMemo(() => makeStyles(colors), [colors]);
  return (
    <TouchableOpacity style={styles.menuRow} onPress={onPress} activeOpacity={onPress ? 0.7 : 1}>
      <View style={styles.menuRowLeft}>
        <View style={styles.menuIconCircle}>
          <Icon size={20} color={colors.primary} />
        </View>
        <Text style={styles.menuLabel}>{label}</Text>
      </View>
      <ChevronRight size={20} color={colors.textMuted} />
    </TouchableOpacity>
  );
};

const ProfileScreen: React.FC = () => (
  <ScreenErrorBoundary>
    <ProfileContent />
  </ScreenErrorBoundary>
);

export default ProfileScreen;

const makeStyles = (c: AppColors) => StyleSheet.create({
  header: {
    alignItems: 'center',
    marginBottom: SPACING.lg,
  },
  cover: {
    marginBottom: -56,
  },
  avatarRing: {
    width: 112,
    height: 112,
    borderRadius: 56,
    borderWidth: 4,
    borderColor: c.primary,
    padding: SPACING.xs,
    backgroundColor: c.surfaceOpaque,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 12,
  },
  avatar: {
    width: '100%',
    height: '100%',
    borderRadius: 999,
    backgroundColor: c.surfaceHigh,
    alignItems: 'center',
    justifyContent: 'center',
  },
  avatarImage: {
    width: '100%',
    height: '100%',
    borderRadius: 999,
  },
  avatarText: {
    color: c.text,
    fontSize: 36,
    fontFamily: FONTS.heading,
  },
  name: {
    color: c.text,
    fontSize: FONTS.sizes.xxl,
    fontFamily: FONTS.heading,
    marginBottom: SPACING.xs,
  },
  email: {
    color: c.textMuted,
    fontSize: FONTS.sizes.sm,
    fontFamily: FONTS.body,
    marginBottom: 12,
  },
  statsRow: {
    flexDirection: 'row',
    gap: 12,
    marginBottom: SPACING.lg,
  },
  statCard: {
    flex: 1,
    height: 96,
    backgroundColor: c.surfaceHigh,
    borderWidth: 1,
    borderColor: c.border,
    borderRadius: 12,
    padding: SPACING.md,
    justifyContent: 'space-between',
  },
  statLabel: {
    color: c.textMuted,
    fontSize: FONTS.sizes.xs,
    fontFamily: FONTS.bodyBold,
    letterSpacing: 0.5,
  },
  statValueRow: {
    flexDirection: 'row',
    alignItems: 'baseline',
    gap: 6,
  },
  statValue: {
    color: c.primary,
    fontSize: FONTS.sizes.xxl,
    fontFamily: FONTS.headingBold,
    letterSpacing: -0.5,
  },
  statUnit: {
    color: c.textMuted,
    fontSize: FONTS.sizes.sm,
    fontFamily: FONTS.body,
  },
  themeRow: {
    flexDirection: 'row',
    gap: SPACING.sm,
    marginBottom: SPACING.sm,
  },
  themeChip: {
    flex: 1,
    alignItems: 'center',
    paddingVertical: 12,
    borderRadius: 14,
    backgroundColor: c.surface,
    borderWidth: 1,
    borderColor: c.border,
  },
  themeChipActive: {
    backgroundColor: c.primaryTint,
    borderColor: c.primaryTintBorder,
  },
  themeChipText: {
    fontFamily: FONTS.bodySemiBold,
    fontSize: 14,
    color: c.textMuted,
  },
  themeChipTextActive: {
    color: c.primaryLight,
  },
  sectionLabel: {
    color: c.textMuted,
    fontSize: FONTS.sizes.xs,
    fontFamily: FONTS.bodyBold,
    letterSpacing: 0.5,
    marginBottom: SPACING.sm,
    paddingHorizontal: SPACING.xs,
  },
  menuCard: {
    backgroundColor: c.surface,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: c.border,
    marginBottom: SPACING.lg,
    overflow: 'hidden',
  },
  menuRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    padding: SPACING.md,
  },
  menuRowLeft: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: SPACING.md,
  },
  menuIconCircle: {
    width: 40,
    height: 40,
    borderRadius: 12,
    backgroundColor: c.surfaceHighest,
    alignItems: 'center',
    justifyContent: 'center',
  },
  menuLabel: {
    color: c.text,
    fontSize: FONTS.sizes.md,
    fontFamily: FONTS.body,
  },
  divider: {
    height: 1,
    backgroundColor: c.border,
    marginLeft: SPACING.md,
  },
  signOutButton: {
    height: 56,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: SPACING.sm,
    backgroundColor: c.surfaceHigh,
    borderWidth: 1,
    borderColor: c.error,
    borderRadius: 12,
  },
  signOutText: {
    color: c.error,
    fontSize: FONTS.sizes.md,
    fontFamily: FONTS.headingMedium,
  },
  deleteAccountButton: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: SPACING.xs,
    paddingVertical: SPACING.sm,
    marginTop: SPACING.xs,
  },
  deleteAccountText: {
    color: c.textMuted,
    fontSize: FONTS.sizes.sm,
    fontFamily: FONTS.body,
  },
  versionCaption: {
    textAlign: 'center',
    color: c.textMuted,
    fontSize: FONTS.sizes.xs,
    fontFamily: FONTS.body,
    marginTop: SPACING.md,
  },
});
