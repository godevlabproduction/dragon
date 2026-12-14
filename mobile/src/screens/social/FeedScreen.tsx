/**
 * FeedScreen · the Заедница tab (client).
 * Coach posts + posts from the user's groups, groups shortcut row,
 * notifications bell with live badge, friends entry.
 */

import React, { useState } from 'react';
import { View, Text, StyleSheet, TouchableOpacity, RefreshControl } from 'react-native';
import { FlashList } from '@shopify/flash-list';
import { useNavigation } from '@react-navigation/native';
import { Bell, UserPlus, Users, Sparkles } from 'lucide-react-native';
import { ScreenContainer, ScreenErrorBoundary, SkeletonCards } from '../../components/ui';
import EmptyState from '../../components/common/EmptyState';
import { PostCard } from '../../components/social/PostCard';
import { useFeed, useGroups } from '../../hooks/useFeed';
import { useNotifications } from '../../hooks/useNotifications';
import { useAuthContext } from '../../contexts/AuthContext';
import { FONTS } from '../../utils/constants';
import { useTheme } from '../../theme/ThemeContext';
import type { AppColors } from '../../theme/palettes';
import { GymPhoto, GYM_PHOTOS } from '../../components/ui/GymPhoto';
import { useFocusRefetch } from '../../hooks/useFocusRefetch';

const FeedContent: React.FC = () => {
  const navigation = useNavigation<any>();
  const { user, profile } = useAuthContext();
  const { posts, loading, error, refetch, toggleLike, deletePost } = useFeed();
  const { groups } = useGroups();
  const { unreadCount, refetch: refetchNotifications } = useNotifications();
  const [refreshing, setRefreshing] = useState(false);
  const { colors } = useTheme();
  const styles = React.useMemo(() => makeStyles(colors), [colors]);

  useFocusRefetch(refetch);
  // Coming back from the notifications screen must clear the badge.
  useFocusRefetch(refetchNotifications, 0);

  const onRefresh = async () => {
    setRefreshing(true);
    await refetch();
    setRefreshing(false);
  };

  const isTrainer = Boolean(profile?.is_trainer);

  // Stable handlers so React.memo(PostCard) actually skips re-renders (P18).
  const openComments = React.useCallback(
    (post: any) => navigation.navigate('Comments', { postId: post.id }),
    [navigation]
  );
  const openProfile = React.useCallback(
    (post: any) => navigation.navigate('MiniProfile', { userId: post.author_id }),
    [navigation]
  );
  const onDeletePost = React.useCallback((post: any) => deletePost(post.id), [deletePost]);
  const renderPost = React.useCallback(
    ({ item }: { item: any }) => (
      <PostCard
        post={item}
        canDelete={item.author_id === user?.id || isTrainer}
        onToggleLike={toggleLike}
        onOpenComments={openComments}
        onOpenProfile={openProfile}
        onDelete={onDeletePost}
      />
    ),
    [user?.id, isTrainer, toggleLike, openComments, openProfile, onDeletePost]
  );

  return (
    <ScreenContainer error={error} onRetry={refetch} scrollable={false} withHeader>
      {({ headerInset, onScroll, scrollEventThrottle }) => (
        <FlashList
          data={posts}
          keyExtractor={item => item.id}
          showsVerticalScrollIndicator={false}
          onScroll={onScroll}
          scrollEventThrottle={scrollEventThrottle}
          contentContainerStyle={[styles.listContent, { paddingTop: headerInset }]}
          refreshControl={
            <RefreshControl refreshing={refreshing} onRefresh={onRefresh} tintColor={colors.primary} />
          }
          ListHeaderComponent={
            <>
              <View style={styles.headerRow}>
                <Text style={styles.header}>Заедница</Text>
                <View style={styles.headerActions}>
                  <TouchableOpacity
                    style={styles.iconButton}
                    onPress={() => navigation.navigate('Friends')}
                    hitSlop={6}
                    accessibilityLabel="Пријатели"
                  >
                    <UserPlus size={21} color={colors.textSecondary} />
                  </TouchableOpacity>
                  <TouchableOpacity
                    style={styles.iconButton}
                    onPress={() => navigation.navigate('Notifications')}
                    hitSlop={6}
                    accessibilityLabel="Известувања"
                  >
                    <Bell size={21} color={colors.textSecondary} />
                    {unreadCount > 0 && (
                      <View style={styles.badge}>
                        <Text style={styles.badgeText}>{unreadCount > 9 ? '9+' : unreadCount}</Text>
                      </View>
                    )}
                  </TouchableOpacity>
                </View>
              </View>
              <GymPhoto source={GYM_PHOTOS.wall} height={160} style={{ marginBottom: 16 }} />

              {groups.length > 0 && (
                <View style={styles.groupsRow}>
                  {groups.map(g => (
                    <TouchableOpacity
                      key={g.id}
                      style={styles.groupChip}
                      onPress={() => navigation.navigate('Group', { groupId: g.id, groupName: g.name })}
                      activeOpacity={0.8}
                    >
                      <Users size={14} color={colors.primaryLight} />
                      <Text style={styles.groupChipText} numberOfLines={1}>
                        {g.name}
                      </Text>
                    </TouchableOpacity>
                  ))}
                </View>
              )}
            </>
          }
          ListEmptyComponent={
            loading ? (
              <SkeletonCards count={3} />
            ) : (
              <EmptyState
                iconElement={<Sparkles size={30} color={colors.textMuted} />}
                title="Сè уште нема објави"
                description="Објавите од тренерот и вашите групи ќе се појават тука."
              />
            )
          }
          renderItem={renderPost}
        />
      )}
    </ScreenContainer>
  );
};

const FeedScreen: React.FC = () => (
  <ScreenErrorBoundary>
    <FeedContent />
  </ScreenErrorBoundary>
);

export default FeedScreen;

const makeStyles = (c: AppColors) => StyleSheet.create({
  headerRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingTop: 4,
    paddingBottom: 12,
  },
  header: {
    fontFamily: FONTS.headingBold,
    fontSize: FONTS.sizes.display,
    letterSpacing: -0.5,
    color: c.text,
  },
  headerActions: {
    flexDirection: 'row',
    gap: 14,
  },
  iconButton: {
    padding: 4,
  },
  badge: {
    position: 'absolute',
    top: -2,
    right: -4,
    minWidth: 17,
    height: 17,
    borderRadius: 9,
    backgroundColor: c.primary,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 4,
  },
  badgeText: {
    fontFamily: FONTS.bodyBold,
    fontSize: 11,
    color: c.onPrimary,
  },
  listContent: {
    paddingHorizontal: 20,
    paddingBottom: 120,
  },
  groupsRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
    marginBottom: 14,
  },
  groupChip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingHorizontal: 12,
    paddingVertical: 7,
    borderRadius: 999,
    backgroundColor: c.primaryTint,
    borderWidth: 1,
    borderColor: c.primaryTintBorder,
    maxWidth: '100%',
  },
  groupChipText: {
    fontFamily: FONTS.bodyMedium,
    fontSize: FONTS.sizes.sm,
    color: c.primaryLight,
  },
});
