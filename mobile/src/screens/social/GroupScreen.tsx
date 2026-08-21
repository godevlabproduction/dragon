/**
 * GroupScreen · one group's feed with composer (members + trainer can post).
 */

import React, { useEffect, useState } from 'react';
import { View, Text, StyleSheet, FlatList, TouchableOpacity } from 'react-native';
import { useNavigation, useRoute, RouteProp } from '@react-navigation/native';
import { ArrowLeft, PenSquare, Settings2, Users } from 'lucide-react-native';
import { ScreenContainer, ScreenErrorBoundary, SkeletonCards } from '../../components/ui';
import { PostCard } from '../../components/social/PostCard';
import Avatar from '../../components/common/Avatar';
import EmptyState from '../../components/common/EmptyState';
import { useFeed, useGroups } from '../../hooks/useFeed';
import { useAuthContext } from '../../contexts/AuthContext';
import { useToast } from '../../components/common/Toast';
import { PublicProfile } from '../../types/social';
import { RootStackParamList } from '../../navigation/types';
import { FONTS } from '../../utils/constants';
import { useTheme } from '../../theme/ThemeContext';
import type { AppColors } from '../../theme/palettes';

const GroupContent: React.FC = () => {
  const navigation = useNavigation<any>();
  const route = useRoute<RouteProp<RootStackParamList, 'Group'>>();
  const { groupId, groupName } = route.params;
  const { user, profile } = useAuthContext();
  const { posts, loading, error, refetch, createPost, toggleLike, deletePost } = useFeed(groupId);
  const { fetchMembers } = useGroups();
  const [members, setMembers] = useState<PublicProfile[]>([]);
  const { colors } = useTheme();
  const styles = React.useMemo(() => makeStyles(colors), [colors]);
  const toast = useToast();

  const isTrainer = Boolean(profile?.is_trainer);

  useEffect(() => {
    fetchMembers(groupId).then(setMembers).catch(() => setMembers([]));
  }, [groupId]);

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
    <ScreenContainer error={error} onRetry={refetch} scrollable={false} hasDock={false}>
      <View style={styles.headerRow}>
        <TouchableOpacity onPress={() => navigation.goBack()} hitSlop={8} style={styles.backButton}>
          <ArrowLeft size={22} color={colors.text} />
        </TouchableOpacity>
        <View style={styles.headerText}>
          <Text style={styles.header} numberOfLines={1}>
            {groupName}
          </Text>
          <Text style={styles.memberCount}>
            {members.length} {members.length === 1 ? 'член' : 'члена'}
          </Text>
        </View>
        {isTrainer && (
          <TouchableOpacity
            onPress={() => navigation.navigate('GroupManage', { groupId, groupName })}
            hitSlop={8}
            style={styles.manageButton}
          >
            <Settings2 size={20} color={colors.textSecondary} />
          </TouchableOpacity>
        )}
      </View>

      <FlatList
        data={posts}
        keyExtractor={item => item.id}
        showsVerticalScrollIndicator={false}
        contentContainerStyle={styles.listContent}
        ListHeaderComponent={
          members.length > 0 ? (
            <View style={styles.membersRow}>
              {members.slice(0, 8).map(m => (
                <TouchableOpacity
                  key={m.id}
                  onPress={() => navigation.navigate('MiniProfile', { userId: m.id })}
                  activeOpacity={0.7}
                  style={styles.memberAvatar}
                >
                  <Avatar
                    imageUrl={m.avatar_url}
                    initials={(m.full_name || m.username)[0]?.toUpperCase() || '?'}
                    size={40}
                  />
                </TouchableOpacity>
              ))}
              {members.length > 8 && (
                <View style={styles.moreMembers}>
                  <Text style={styles.moreMembersText}>+{members.length - 8}</Text>
                </View>
              )}
            </View>
          ) : null
        }
        ListEmptyComponent={
          loading ? (
            <SkeletonCards count={3} />
          ) : (
            <EmptyState
              iconElement={<Users size={30} color={colors.textMuted} />}
              title="Нема објави во групата"
              description="Биди прв · сподели го твојот напредок."
            />
          )
        }
        renderItem={renderPost}
      />

      <TouchableOpacity
        style={styles.fab}
        onPress={() =>
          navigation.navigate('ComposePost', {
            title: `Објава во ${groupName}`,
            onSubmit: async (opts: any) => {
              const res = await createPost({ ...opts, groupId });
              // Client posts go into the trainer's approval queue.
              if (res.success && !isTrainer) {
                toast.success('Објавата е испратена на одобрување кај тренерот');
              }
              return res;
            },
          })
        }
        activeOpacity={0.85}
        accessibilityLabel="Нова објава"
      >
        <PenSquare size={22} color={colors.onPrimary} />
      </TouchableOpacity>
    </ScreenContainer>
  );
};

const GroupScreen: React.FC = () => (
  <ScreenErrorBoundary>
    <GroupContent />
  </ScreenErrorBoundary>
);

export default GroupScreen;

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
  headerText: {
    flex: 1,
    minWidth: 0,
  },
  header: {
    fontFamily: FONTS.heading,
    fontSize: FONTS.sizes.xl,
    color: c.text,
  },
  memberCount: {
    fontFamily: FONTS.body,
    fontSize: FONTS.sizes.xs,
    color: c.textMuted,
    marginTop: 1,
  },
  manageButton: {
    padding: 4,
  },
  listContent: {
    paddingHorizontal: 20,
    paddingBottom: 110,
  },
  membersRow: {
    flexDirection: 'row',
    alignItems: 'center',
    marginBottom: 16,
  },
  memberAvatar: {
    marginRight: -8,
  },
  moreMembers: {
    width: 40,
    height: 40,
    borderRadius: 20,
    backgroundColor: c.surfaceHigh,
    alignItems: 'center',
    justifyContent: 'center',
    marginLeft: 14,
  },
  moreMembersText: {
    fontFamily: FONTS.bodyMedium,
    fontSize: FONTS.sizes.xs,
    color: c.textSecondary,
  },
  empty: {
    alignItems: 'center',
    paddingVertical: 60,
  },
  emptyTitle: {
    fontFamily: FONTS.heading,
    fontSize: FONTS.sizes.lg,
    color: c.text,
  },
  emptySubtitle: {
    fontFamily: FONTS.body,
    fontSize: FONTS.sizes.sm,
    color: c.textMuted,
    marginTop: 6,
  },
  fab: {
    position: 'absolute',
    right: 20,
    bottom: 30,
    width: 56,
    height: 56,
    borderRadius: 28,
    backgroundColor: c.primary,
    alignItems: 'center',
    justifyContent: 'center',
  },
});
