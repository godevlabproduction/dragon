/**
 * NotificationsScreen — activity feed; opening it marks everything read.
 */

import React, { useEffect } from 'react';
import { View, Text, StyleSheet, FlatList, TouchableOpacity } from 'react-native';
import { useNavigation } from '@react-navigation/native';
import {
  ArrowLeft,
  Bell,
  Heart,
  MessageCircle,
  UserPlus,
  UserCheck,
  Megaphone,
  Users,
} from 'lucide-react-native';
import { ScreenContainer, ScreenErrorBoundary } from '../../components/ui';
import Avatar from '../../components/common/Avatar';
import { timeAgoMk } from '../../components/social/PostCard';
import { useNotifications } from '../../hooks/useNotifications';
import { AppNotification } from '../../types/social';
import { FONTS } from '../../utils/constants';
import { useTheme } from '../../theme/ThemeContext';
import type { AppColors } from '../../theme/palettes';

const TYPE_META: Record<
  AppNotification['type'],
  { icon: React.ComponentType<any>; text: (actor: string) => string }
> = {
  friend_request: { icon: UserPlus, text: a => `${a} ви испрати барање за пријателство` },
  friend_accept: { icon: UserCheck, text: a => `${a} го прифати вашето барање` },
  post_like: { icon: Heart, text: a => `${a} ја лајкна вашата објава` },
  post_comment: { icon: MessageCircle, text: a => `${a} коментираше на вашата објава` },
  coach_post: { icon: Megaphone, text: a => `${a} сподели нова објава` },
  group_post: { icon: Users, text: a => `${a} објави во групата` },
};

const NotificationsContent: React.FC = () => {
  const navigation = useNavigation<any>();
  const { notifications, loading, markAllRead } = useNotifications();
  const { colors } = useTheme();
  const styles = React.useMemo(() => makeStyles(colors), [colors]);

  useEffect(() => {
    // opening the screen clears the badge
    markAllRead();
  }, []);

  const handleOpen = (n: AppNotification) => {
    if (n.type === 'friend_request' || n.type === 'friend_accept') {
      navigation.navigate('Friends');
    } else if (n.post_id) {
      navigation.navigate('Comments', { postId: n.post_id });
    }
  };

  return (
    <ScreenContainer loading={loading} scrollable={false} hasDock={false}>
      <View style={styles.headerRow}>
        <TouchableOpacity onPress={() => navigation.goBack()} hitSlop={8} style={styles.backButton}>
          <ArrowLeft size={22} color={colors.text} />
        </TouchableOpacity>
        <Text style={styles.header}>Известувања</Text>
      </View>

      <FlatList
        data={notifications}
        keyExtractor={item => item.id}
        showsVerticalScrollIndicator={false}
        contentContainerStyle={styles.listContent}
        ListEmptyComponent={
          <View style={styles.empty}>
            <Bell size={28} color={colors.textMuted} />
            <Text style={styles.emptyTitle}>Нема известувања</Text>
            <Text style={styles.emptySubtitle}>
              Активноста од пријателите и групите ќе се појави тука.
            </Text>
          </View>
        }
        renderItem={({ item }) => {
          const meta = TYPE_META[item.type];
          const Icon = meta.icon;
          const actorName = item.actor?.full_name || item.actor?.username || 'Некој';
          return (
            <TouchableOpacity
              style={[styles.row, !item.read && styles.rowUnread]}
              activeOpacity={0.75}
              onPress={() => handleOpen(item)}
            >
              <View style={styles.avatarWrap}>
                <Avatar
                  imageUrl={item.actor?.avatar_url}
                  initials={actorName[0]?.toUpperCase() || '?'}
                  size={44}
                />
                <View style={styles.typeIcon}>
                  <Icon size={11} color={colors.onPrimary} />
                </View>
              </View>
              <View style={styles.rowText}>
                <Text style={styles.rowMessage}>{meta.text(actorName)}</Text>
                <Text style={styles.rowTime}>{timeAgoMk(item.created_at)}</Text>
              </View>
            </TouchableOpacity>
          );
        }}
      />
    </ScreenContainer>
  );
};

const NotificationsScreen: React.FC = () => (
  <ScreenErrorBoundary>
    <NotificationsContent />
  </ScreenErrorBoundary>
);

export default NotificationsScreen;

const makeStyles = (c: AppColors) => StyleSheet.create({
  headerRow: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 20,
    paddingTop: 16,
    paddingBottom: 12,
  },
  backButton: {
    marginRight: 12,
    padding: 2,
  },
  header: {
    fontFamily: FONTS.heading,
    fontSize: FONTS.sizes.xl,
    color: c.text,
  },
  listContent: {
    paddingHorizontal: 20,
    paddingBottom: 40,
    flexGrow: 1,
  },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingVertical: 10,
    paddingHorizontal: 10,
    marginHorizontal: -10,
    borderRadius: 16,
  },
  rowUnread: {
    backgroundColor: 'rgba(56,189,248,0.07)',
  },
  avatarWrap: {
    position: 'relative',
  },
  typeIcon: {
    position: 'absolute',
    bottom: -2,
    right: -2,
    width: 19,
    height: 19,
    borderRadius: 10,
    backgroundColor: c.primary,
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 2,
    borderColor: c.background,
  },
  rowText: {
    flex: 1,
    minWidth: 0,
    marginLeft: 12,
  },
  rowMessage: {
    fontFamily: FONTS.body,
    fontSize: FONTS.sizes.sm,
    lineHeight: 19,
    color: c.textSecondary,
  },
  rowTime: {
    fontFamily: FONTS.body,
    fontSize: FONTS.sizes.xs,
    color: c.textMuted,
    marginTop: 2,
  },
  empty: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: 60,
    paddingHorizontal: 30,
  },
  emptyTitle: {
    fontFamily: FONTS.heading,
    fontSize: FONTS.sizes.lg,
    color: c.text,
    marginTop: 12,
  },
  emptySubtitle: {
    fontFamily: FONTS.body,
    fontSize: FONTS.sizes.sm,
    color: c.textMuted,
    textAlign: 'center',
    marginTop: 6,
    lineHeight: 20,
  },
});
