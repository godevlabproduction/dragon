/**
 * MiniProfileScreen · public profile card for any user:
 * avatar, name, member-since, stats (if shared), friendship actions.
 */

import React, { useCallback, useEffect, useState } from 'react';
import { View, Text, StyleSheet, TouchableOpacity, ActivityIndicator } from 'react-native';
import { useNavigation, useRoute, RouteProp } from '@react-navigation/native';
import {
  ArrowLeft,
  UserPlus,
  UserCheck,
  Clock,
  MessageCircle,
  Dumbbell,
  TrendingDown,
  TrendingUp,
  Users,
  BadgeCheck,
  Trophy,
  Flame,
  ChevronRight,
} from 'lucide-react-native';
import { ScreenContainer, ScreenErrorBoundary } from '../../components/ui';
import Avatar from '../../components/common/Avatar';
import { Skeleton, useToast } from '../../components/common';
import { supabase } from '../../services/supabase';
import { useGamification } from '../../hooks/useGamification';
import { levelForXp } from '../../utils/gamification';
import { useFriends } from '../../hooks/useFriends';
import { useAuthContext } from '../../contexts/AuthContext';
import { MiniProfile } from '../../types/social';
import { RootStackParamList } from '../../navigation/types';
import { FONTS, SPACING } from '../../utils/constants';
import { useTheme } from '../../theme/ThemeContext';
import type { AppColors } from '../../theme/palettes';
import { toUserMessage } from '../../utils/errors';

const MONTHS_MK = ['јануари', 'февруари', 'март', 'април', 'мај', 'јуни', 'јули', 'август', 'септември', 'октомври', 'ноември', 'декември'];

const MiniProfileContent: React.FC = () => {
  const navigation = useNavigation<any>();
  const route = useRoute<RouteProp<RootStackParamList, 'MiniProfile'>>();
  const { userId } = route.params;
  const { user } = useAuthContext();
  const { sendRequest, acceptRequest } = useFriends();
  const { stats: gamification } = useGamification(userId);
  const [data, setData] = useState<MiniProfile | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [acting, setActing] = useState(false);
  const { colors } = useTheme();
  const styles = React.useMemo(() => makeStyles(colors), [colors]);
  const toast = useToast();

  const fetchProfile = useCallback(async () => {
    try {
      setError(null);
      const { data: result, error: rpcError } = await supabase.rpc('get_mini_profile', {
        target: userId,
      });
      if (rpcError) throw rpcError;
      setData(result as MiniProfile);
      console.log('👤 Mini profile loaded:', (result as MiniProfile)?.username);
    } catch (err: any) {
      console.error('❌ Error loading mini profile:', err);
      setError(toUserMessage(err));
    } finally {
      setLoading(false);
    }
  }, [userId]);

  useEffect(() => {
    fetchProfile();
  }, [fetchProfile]);

  const handleAddFriend = async () => {
    setActing(true);
    const result = await sendRequest(userId);
    if (!result.success) {
      toast.error(result.error || 'Барањето не е испратено.');
    }
    await fetchProfile();
    setActing(false);
  };

  const handleAccept = async () => {
    if (!data) return;
    setActing(true);
    // find the pending friendship id
    const { data: fr, error: frError } = await supabase
      .from('friendships')
      .select('id')
      .eq('requester_id', userId)
      .eq('addressee_id', user?.id)
      .eq('status', 'pending')
      .maybeSingle();
    if (frError) {
      toast.error('Прифаќањето не успеа. Обидете се повторно.');
    } else if (fr) {
      const result = await acceptRequest(fr.id);
      if (!result.success) toast.error(result.error || 'Прифаќањето не успеа.');
    }
    await fetchProfile();
    setActing(false);
  };

  const name = data?.full_name || data?.username || 'Корисник';
  const isSelf = userId === user?.id;

  const renderFriendshipButton = () => {
    if (isSelf || !data) return null;
    if (acting) {
      return (
        <View style={styles.primaryAction}>
          <ActivityIndicator size="small" color={colors.onPrimary} />
        </View>
      );
    }
    if (data.friendship_status === 'accepted') {
      return (
        <View style={styles.friendChip}>
          <UserCheck size={16} color={colors.primaryLight} />
          <Text style={styles.friendChipText}>Пријатели</Text>
        </View>
      );
    }
    if (data.friendship_status === 'pending') {
      return data.friendship_direction === 'incoming' ? (
        <TouchableOpacity style={styles.primaryAction} onPress={handleAccept} activeOpacity={0.85}>
          <UserCheck size={16} color={colors.onPrimary} />
          <Text style={styles.primaryActionText}>Прифати барање</Text>
        </TouchableOpacity>
      ) : (
        <View style={styles.friendChip}>
          <Clock size={15} color={colors.textMuted} />
          <Text style={[styles.friendChipText, { color: colors.textMuted }]}>Барањето е испратено</Text>
        </View>
      );
    }
    return (
      <TouchableOpacity style={styles.primaryAction} onPress={handleAddFriend} activeOpacity={0.85}>
        <UserPlus size={16} color={colors.onPrimary} />
        <Text style={styles.primaryActionText}>Додади пријател</Text>
      </TouchableOpacity>
    );
  };

  // Initial load holds the profile layout with skeletons instead of a spinner.
  if (loading && !error) {
    return (
      <ScreenContainer hasDock={false}>
        <View style={styles.headerRow}>
          <TouchableOpacity onPress={() => navigation.goBack()} hitSlop={8}>
            <ArrowLeft size={22} color={colors.text} />
          </TouchableOpacity>
        </View>
        <View style={styles.profileHeader}>
          <Skeleton circle width={92} />
          <Skeleton width={170} height={22} style={{ marginTop: SPACING.md }} />
          <Skeleton width={110} height={12} style={{ marginTop: SPACING.sm }} />
          <Skeleton width={150} height={40} radius={999} style={{ marginTop: SPACING.lg }} />
        </View>
        <View style={styles.statsRow}>
          <Skeleton height={104} radius={20} style={{ flex: 1 }} />
          <Skeleton height={104} radius={20} style={{ flex: 1 }} />
        </View>
      </ScreenContainer>
    );
  }

  return (
    <ScreenContainer error={error} onRetry={fetchProfile} hasDock={false}>
      <View style={styles.headerRow}>
        <TouchableOpacity onPress={() => navigation.goBack()} hitSlop={8}>
          <ArrowLeft size={22} color={colors.text} />
        </TouchableOpacity>
      </View>

      {data && (
        <>
          <View style={styles.profileHeader}>
            <Avatar
              imageUrl={data.avatar_url}
              initials={name[0]?.toUpperCase() || '?'}
              size={92}
              showBorder
              borderColor={colors.primary}
            />
            <View style={styles.nameRow}>
              <Text style={styles.name} numberOfLines={1}>{name}</Text>
              {data.is_trainer && <BadgeCheck size={18} color={colors.primary} style={{ marginLeft: 6 }} />}
            </View>
            <Text style={styles.username}>@{data.username}</Text>
            <Text style={styles.memberSince}>
              Член од {MONTHS_MK[new Date(data.member_since).getMonth()]}{' '}
              {new Date(data.member_since).getFullYear()}
            </Text>

            <View style={styles.actionsRow}>
              {renderFriendshipButton()}
              {!isSelf && data.friendship_status === 'accepted' && (
                <TouchableOpacity
                  style={styles.messageAction}
                  onPress={() =>
                    navigation.navigate('DmChat', { otherUserId: userId, otherName: name })
                  }
                  activeOpacity={0.85}
                >
                  <MessageCircle size={16} color={colors.primaryLight} />
                  <Text style={styles.messageActionText}>Порака</Text>
                </TouchableOpacity>
              )}
            </View>
          </View>

          <View style={styles.statsRow}>
            <View style={styles.statCard}>
              <Users size={18} color={colors.primary} />
              <Text style={styles.statValue}>{data.friends_count}</Text>
              <Text style={styles.statLabel}>Пријатели</Text>
            </View>
            {data.share_progress && data.workouts_count != null && (
              <View style={styles.statCard}>
                <Dumbbell size={18} color={colors.primary} />
                <Text style={styles.statValue}>{data.workouts_count}</Text>
                <Text style={styles.statLabel}>Тренинзи</Text>
              </View>
            )}
            {data.share_progress && data.weight_delta_kg != null && (
              <View style={styles.statCard}>
                {data.weight_delta_kg <= 0 ? (
                  <TrendingDown size={18} color={colors.success} />
                ) : (
                  <TrendingUp size={18} color={colors.warning} />
                )}
                <Text style={styles.statValue}>
                  {data.weight_delta_kg > 0 ? '+' : ''}
                  {String(data.weight_delta_kg).replace('.', ',')}
                </Text>
                <Text style={styles.statLabel}>кг промена</Text>
              </View>
            )}
          </View>

          {gamification && (
            <TouchableOpacity
              style={styles.levelRow}
              activeOpacity={0.85}
              onPress={() => navigation.navigate('Achievements', { userId })}
            >
              <View style={styles.levelIcon}>
                <Trophy size={17} color={colors.primaryLight} />
              </View>
              <Text style={styles.levelRowText}>
                Ниво {levelForXp(gamification.xp).level} · {levelForXp(gamification.xp).title}
              </Text>
              {gamification.current_streak_weeks > 0 && (
                <View style={styles.levelStreak}>
                  <Flame size={13} color={colors.primary} fill={colors.primary} />
                  <Text style={styles.levelStreakText}>{gamification.current_streak_weeks}</Text>
                </View>
              )}
              <ChevronRight size={17} color={colors.textMuted} />
            </TouchableOpacity>
          )}

          {!data.share_progress && (
            <Text style={styles.privateNote}>Овој корисник не го споделува напредокот.</Text>
          )}
        </>
      )}
    </ScreenContainer>
  );
};

const MiniProfileScreen: React.FC = () => (
  <ScreenErrorBoundary>
    <MiniProfileContent />
  </ScreenErrorBoundary>
);

export default MiniProfileScreen;

const makeStyles = (c: AppColors) => StyleSheet.create({
  headerRow: {
    marginBottom: 8,
  },
  profileHeader: {
    alignItems: 'center',
    marginTop: 12,
  },
  nameRow: {
    flexDirection: 'row',
    alignItems: 'center',
    marginTop: 14,
  },
  name: {
    flexShrink: 1,
    fontFamily: FONTS.headingBold,
    fontSize: FONTS.sizes.xxl,
    color: c.text,
  },
  username: {
    fontFamily: FONTS.body,
    fontSize: FONTS.sizes.sm,
    color: c.textMuted,
    marginTop: 3,
  },
  memberSince: {
    fontFamily: FONTS.body,
    fontSize: FONTS.sizes.xs,
    color: c.textSecondary,
    marginTop: 2,
  },
  actionsRow: {
    flexDirection: 'row',
    gap: 10,
    marginTop: 18,
  },
  primaryAction: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    backgroundColor: c.primary,
    paddingHorizontal: 18,
    paddingVertical: 11,
    borderRadius: 999,
    minWidth: 140,
    justifyContent: 'center',
  },
  primaryActionText: {
    fontFamily: FONTS.bodySemiBold,
    fontSize: FONTS.sizes.sm,
    color: c.onPrimary,
  },
  friendChip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 7,
    paddingHorizontal: 16,
    paddingVertical: 11,
    borderRadius: 999,
    backgroundColor: c.primaryTint,
    borderWidth: 1,
    borderColor: c.primaryTintBorder,
  },
  friendChipText: {
    fontFamily: FONTS.bodyMedium,
    fontSize: FONTS.sizes.sm,
    color: c.primaryLight,
  },
  messageAction: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 7,
    paddingHorizontal: 16,
    paddingVertical: 11,
    borderRadius: 999,
    backgroundColor: c.surface,
    borderWidth: 1,
    borderColor: c.border,
  },
  messageActionText: {
    fontFamily: FONTS.bodyMedium,
    fontSize: FONTS.sizes.sm,
    color: c.primaryLight,
  },
  statsRow: {
    flexDirection: 'row',
    gap: 12,
    marginTop: 28,
  },
  statCard: {
    flex: 1,
    backgroundColor: c.surface,
    borderWidth: 1,
    borderColor: c.border,
    borderRadius: 20,
    padding: 16,
    alignItems: 'center',
  },
  statValue: {
    fontFamily: FONTS.headingBold,
    fontSize: FONTS.sizes.xl,
    color: c.text,
    marginTop: 8,
    letterSpacing: -0.5,
  },
  statLabel: {
    fontFamily: FONTS.body,
    fontSize: FONTS.sizes.xs,
    color: c.textMuted,
    marginTop: 3,
  },
  levelRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    backgroundColor: c.primaryTint,
    borderWidth: 1,
    borderColor: c.primaryTintBorder,
    borderRadius: 18,
    padding: 13,
    marginTop: 12,
  },
  levelIcon: {
    width: 34,
    height: 34,
    borderRadius: 17,
    backgroundColor: c.primaryTint,
    alignItems: 'center',
    justifyContent: 'center',
  },
  levelRowText: {
    flex: 1,
    fontFamily: FONTS.bodySemiBold,
    fontSize: FONTS.sizes.sm,
    color: c.text,
  },
  levelStreak: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 3,
  },
  levelStreakText: {
    fontFamily: FONTS.bodyBold,
    fontSize: FONTS.sizes.sm,
    color: c.primaryLight,
  },
  privateNote: {
    fontFamily: FONTS.body,
    fontSize: FONTS.sizes.sm,
    color: c.textMuted,
    textAlign: 'center',
    marginTop: 20,
  },
});
