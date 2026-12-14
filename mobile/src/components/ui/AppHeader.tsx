/**
 * AppHeader · the one header used on every tab screen (client + trainer):
 * avatar + greeting on the left, streak chip + chat on the right.
 * Rendered by ScreenContainer (withHeader) so it never scrolls away.
 */

import React from 'react';
import { View, Text, StyleSheet, TouchableOpacity } from 'react-native';
import { useNavigation } from '@react-navigation/native';
import { MessageCircle, Flame } from 'lucide-react-native';
import { BrandEmblem } from './BrandEmblem';
import { useAuthContext } from '../../contexts/AuthContext';
import { useGamification } from '../../hooks/useGamification';
import { useUnreadMessagesTotal } from '../../hooks/useDm';
import { FONTS } from '../../utils/constants';
import { useTheme } from '../../theme/ThemeContext';
import type { AppColors } from '../../theme/palettes';
import { useFocusRefetch } from '../../hooks/useFocusRefetch';
import Avatar from '../common/Avatar';

export const AppHeader: React.FC = () => {
  const { colors } = useTheme();
  const styles = React.useMemo(() => makeStyles(colors), [colors]);
  const navigation = useNavigation<any>();
  const { profile } = useAuthContext();
  const { stats } = useGamification();
  const { total: unreadMessages, refetch: refetchUnread } = useUnreadMessagesTotal();

  // Cheap count query · refetch on every focus (not the usual staleness
  // guard) so the badge clears right after the user reads a thread and
  // navigates back, instead of waiting out a stale window.
  useFocusRefetch(refetchUnread, 0);

  const name = profile?.full_name?.split(' ')[0] || profile?.username || 'Атлет';
  const isTrainer = Boolean(profile?.is_trainer);
  const streak = stats?.current_streak_weeks ?? 0;

  const openChat = () => {
    // trainer's messages live in the inbox tab; clients get the unified hub
    if (isTrainer) {
      navigation.navigate('TrainerInbox');
    } else {
      navigation.navigate('Messages');
    }
  };

  return (
    <View style={styles.row}>
      <BrandEmblem size={44} style={styles.emblem} />
      <View style={styles.greeting}>
        <Text style={styles.greetingLabel}>Добредојде назад,</Text>
        <Text style={styles.greetingName} numberOfLines={1}>
          {name}
        </Text>
      </View>

      <View style={styles.actions}>
        {streak > 0 && (
          <TouchableOpacity
            style={styles.streakChip}
            onPress={() => navigation.navigate('Achievements')}
            activeOpacity={0.8}
            accessibilityLabel="Серија на тренинзи"
          >
            <Flame size={13} color={colors.primary} fill={colors.primary} />
            <Text style={styles.streakChipText}>{streak}</Text>
          </TouchableOpacity>
        )}
        <TouchableOpacity
          activeOpacity={0.8}
          onPress={() => navigation.navigate('Profile')}
          accessibilityLabel="Профил"
        >
          <Avatar imageUrl={profile?.avatar_url} name={name} size={36} showBorder borderColor={colors.primary} />
        </TouchableOpacity>
        <TouchableOpacity
          style={styles.chatButton}
          onPress={openChat}
          activeOpacity={0.7}
          accessibilityLabel="Пораки"
        >
          <MessageCircle size={22} color={colors.primary} />
          {unreadMessages > 0 && (
            <View style={styles.unreadDot}>
              <Text style={styles.unreadDotText}>{unreadMessages > 9 ? '9+' : unreadMessages}</Text>
            </View>
          )}
        </TouchableOpacity>
      </View>
    </View>
  );
};

const makeStyles = (c: AppColors) => StyleSheet.create({
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 20,
    paddingTop: 2,
    paddingBottom: 10,
  },
  avatar: {
    width: 38,
    height: 38,
    borderRadius: 19,
    borderWidth: 1,
    borderColor: c.border,
  },
  avatarFallback: {
    width: 38,
    height: 38,
    borderRadius: 19,
    backgroundColor: c.surfaceHigh,
    borderWidth: 1,
    borderColor: c.border,
    alignItems: 'center',
    justifyContent: 'center',
  },
  avatarInitial: {
    color: c.text,
    fontSize: 15,
    fontFamily: FONTS.heading,
  },
  emblem: {
    marginLeft: -4,
    marginRight: 8,
  },
  greeting: {
    flex: 1,
    minWidth: 0,
  },
  greetingLabel: {
    fontSize: 11,
    fontFamily: FONTS.body,
    color: c.textMuted,
  },
  greetingName: {
    fontSize: FONTS.sizes.lg,
    fontFamily: FONTS.heading,
    color: c.text,
    marginTop: 1,
  },
  actions: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  streakChip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    backgroundColor: c.primaryTint,
    borderWidth: 1,
    borderColor: c.primaryTintBorder,
    borderRadius: 9999,
    paddingHorizontal: 9,
    paddingVertical: 4,
  },
  streakChipText: {
    fontSize: 12,
    fontFamily: FONTS.bodyBold,
    color: c.primaryLight,
  },
  chatButton: {
    padding: 4,
  },
  unreadDot: {
    position: 'absolute',
    top: -1,
    right: -3,
    minWidth: 16,
    height: 16,
    borderRadius: 8,
    backgroundColor: c.primary,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 3,
  },
  unreadDotText: {
    fontFamily: FONTS.bodyBold,
    fontSize: 9.5,
    color: c.onPrimary,
  },
});

export default AppHeader;
