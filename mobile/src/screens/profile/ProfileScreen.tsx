/**
 * ProfileScreen
 *
 * Stitch-styled profile hub: centered avatar with gold ring + verified/premium
 * badge, real quick-stats row, account settings menu and sign-out.
 */

import React, { useState } from 'react';
import { View, Text, StyleSheet, TouchableOpacity, Alert, Image, Switch } from 'react-native';
import {
  BadgeCheck,
  Star,
  CreditCard,
  UserCog,
  History,
  LogOut,
  ChevronRight,
  Zap,
  Users,
  UserPlus,
  Eye,
} from 'lucide-react-native';
import { useNavigation } from '@react-navigation/native';
import Constants from 'expo-constants';
import { useAuthContext } from '../../contexts/AuthContext';
import { supabase } from '../../services/supabase';
import { useSubscriptionContext } from '../../contexts/SubscriptionContext';
import { useWorkoutStats } from '../../hooks/useWorkoutStats';
import { useProgress } from '../../hooks/useProgress';
import { ScreenContainer, ScreenErrorBoundary } from '../../components/ui';
import { FONTS, SPACING } from '../../utils/constants';
import { useTheme, ThemeMode } from '../../theme/ThemeContext';
import type { AppColors } from '../../theme/palettes';
import PersonalDataModal from './PersonalDataModal';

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
  const { profile, signOut, loading, refreshProfile } = useAuthContext();
  const { colors, mode, setMode } = useTheme();
  const styles = React.useMemo(() => makeStyles(colors), [colors]);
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
    } else {
      refreshProfile();
    }
  };
  const { isPremium, restorePurchases } = useSubscriptionContext();
  const { stats } = useWorkoutStats();
  const { latestEntry } = useProgress();
  const [personalDataVisible, setPersonalDataVisible] = useState(false);

  if (!profile) {
    return (
      <ScreenContainer loading withHeader>
        <View />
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

  const handleRestorePurchases = async () => {
    const result = await restorePurchases();
    Alert.alert(
      result.success ? 'Успех' : 'Инфо',
      result.success ? 'Вашите купувања се вратени.' : 'Не се пронајдени активни претплати.'
    );
  };

  const initial = (profile.full_name || profile.username || '?').charAt(0).toUpperCase();
  const weightValue = latestEntry?.weight_kg != null ? String(Math.round(latestEntry.weight_kg * 10) / 10) : '—';
  const appVersion = Constants.expoConfig?.version || '1.0.0';

  return (
    <ScreenContainer loading={loading} withHeader>
      {/* Header */}
      <View style={styles.header}>
        <View style={styles.avatarRing}>
          {profile.avatar_url ? (
            <Image source={{ uri: profile.avatar_url }} style={styles.avatarImage} />
          ) : (
            <View style={styles.avatar}>
              <Text style={styles.avatarText}>{initial}</Text>
            </View>
          )}
          {isPremium && (
            <View style={styles.verifiedBadge}>
              <BadgeCheck size={16} color={colors.onPrimary} fill={colors.primary} />
            </View>
          )}
        </View>
        <Text style={styles.name}>{profile.full_name || profile.username}</Text>
        <Text style={styles.email}>{profile.email}</Text>
        {isPremium && (
          <View style={styles.premiumPill}>
            <Star size={14} color={colors.primaryLight} fill={colors.primaryLight} />
            <Text style={styles.premiumPillText}>ПРЕМИУМ ЧЛЕН</Text>
          </View>
        )}
      </View>

      {/* Quick stats */}
      <View style={styles.statsRow}>
        <View style={styles.statCard}>
          <Text style={styles.statLabel}>ТЕКОВНА ТЕЖИНА</Text>
          <View style={styles.statValueRow}>
            <Text style={styles.statValue}>{weightValue}</Text>
            {weightValue !== '—' && <Text style={styles.statUnit}>кг</Text>}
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
        <MenuRow
          icon={CreditCard}
          label="Претплата"
          onPress={() => navigation.navigate('Upgrade' as never)}
        />
        <View style={styles.divider} />
        <MenuRow icon={UserCog} label="Лични податоци" onPress={() => setPersonalDataVisible(true)} />
        <View style={styles.divider} />
        <MenuRow
          icon={UserPlus}
          label="Пријатели"
          onPress={() => navigation.navigate('Friends' as never)}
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
            trackColor={{ false: colors.surfaceHighest, true: 'rgba(56,189,248,0.45)' }}
            thumbColor={shareProgress ? colors.primary : colors.lightGray}
          />
        </View>
        <View style={styles.divider} />
        <MenuRow icon={History} label="Обнови купувања" onPress={handleRestorePurchases} />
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

      <Text style={styles.versionCaption}>
        Верзија {appVersion} • Dragon
      </Text>

      <PersonalDataModal
        visible={personalDataVisible}
        onClose={() => setPersonalDataVisible(false)}
      />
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
  avatarRing: {
    width: 112,
    height: 112,
    borderRadius: 56,
    borderWidth: 4,
    borderColor: c.primary,
    padding: SPACING.xs,
    backgroundColor: c.surface,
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
  verifiedBadge: {
    position: 'absolute',
    bottom: 2,
    right: 2,
    width: 28,
    height: 28,
    borderRadius: 14,
    backgroundColor: c.primary,
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 3,
    borderColor: c.background,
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
  premiumPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    borderRadius: 9999,
    paddingHorizontal: SPACING.md,
    paddingVertical: 6,
    backgroundColor: 'rgba(56,189,248,0.14)',
    borderWidth: 1,
    borderColor: 'rgba(56,189,248,0.38)',
  },
  premiumPillText: {
    color: c.primaryLight,
    fontSize: FONTS.sizes.xs,
    fontFamily: FONTS.bodyBold,
    letterSpacing: 0.5,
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
    backgroundColor: 'rgba(56,189,248,0.16)',
    borderColor: 'rgba(56,189,248,0.4)',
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
  versionCaption: {
    textAlign: 'center',
    color: c.textMuted,
    opacity: 0.4,
    fontSize: FONTS.sizes.xs,
    fontFamily: FONTS.body,
    marginTop: SPACING.md,
  },
});
