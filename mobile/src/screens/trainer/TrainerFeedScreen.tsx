/**
 * TrainerFeedScreen · the trainer's Феед tab.
 *   Феед  · influencer-style public posts (composer + everything visible)
 *   Групи · create groups, open them, manage members
 */

import React, { useCallback, useState } from 'react';
import {
  View,
  Text,
  StyleSheet,
  FlatList,
  TouchableOpacity,
  TextInput,
  Modal,
  Alert,
} from 'react-native';
import { useNavigation } from '@react-navigation/native';
import { Image as ExpoImage } from 'expo-image';
import { PenSquare, Plus, Users, ChevronRight, X, Megaphone, Check, Trash2 } from 'lucide-react-native';
import { ScreenContainer, ScreenErrorBoundary, ChipTabs, SkeletonCards } from '../../components/ui';
import type { HeaderScroll } from '../../components/ui';
import EmptyState from '../../components/common/EmptyState';
import { ConfirmSheet } from '../../components/common/ConfirmSheet';
import { useToast } from '../../components/common/Toast';
import { PostCard, timeAgoMk } from '../../components/social/PostCard';
import { ImageViewerModal } from '../../components/chat/ImageViewerModal';
import { GlassSheet } from '../../components/ui/Glass';
import { useFeed, useGroups, usePendingPosts } from '../../hooks/useFeed';
import type { Post } from '../../types/social';
import { FONTS, SPACING } from '../../utils/constants';
import { useTheme } from '../../theme/ThemeContext';
import type { AppColors } from '../../theme/palettes';
import { useFocusRefetch } from '../../hooks/useFocusRefetch';

// Same clamp as PostCard's feed images, so pending-post previews match what
// the post will actually look like once approved.
const MIN_IMAGE_RATIO = 4 / 5;
const MAX_IMAGE_RATIO = 16 / 9;

const SEGMENTS = ['Феед', 'Групи'];

const TrainerFeedContent: React.FC = () => {
  const navigation = useNavigation<any>();
  const { colors } = useTheme();
  const styles = React.useMemo(() => makeStyles(colors), [colors]);
  const [segment, setSegment] = useState('Феед');
  const { posts, loading, error, refetch, createPost, toggleLike, deletePost } = useFeed();
  const { groups, refetch: refetchGroups, createGroup, deleteGroup } = useGroups();
  const {
    posts: pendingPosts,
    refetch: refetchPending,
    approvePost,
    rejectPost,
  } = usePendingPosts();
  const [groupModalOpen, setGroupModalOpen] = useState(false);
  const [groupName, setGroupName] = useState('');
  const [groupDescription, setGroupDescription] = useState('');
  const [creating, setCreating] = useState(false);
  const [rejecting, setRejecting] = useState<Post | null>(null);
  const [rejectBusy, setRejectBusy] = useState(false);
  const [viewerImage, setViewerImage] = useState<string | null>(null);
  const [imageRatios, setImageRatios] = useState<Record<string, number>>({});
  const toast = useToast();

  const refreshFeed = useCallback(() => {
    refetch();
    refetchGroups();
    refetchPending();
  }, [refetch, refetchGroups, refetchPending]);
  useFocusRefetch(refreshFeed);

  const handleApprove = useCallback(
    async (post: Post) => {
      const res = await approvePost(post.id);
      if (res.success) {
        toast.success('Објавата е одобрена.');
        refetch();
      } else {
        toast.error('Објавата не е одобрена. Обидете се повторно.');
      }
    },
    [approvePost, refetch, toast]
  );

  const handleReject = useCallback(async () => {
    if (!rejecting || rejectBusy) return;
    setRejectBusy(true);
    const res = await rejectPost(rejecting.id);
    setRejectBusy(false);
    setRejecting(null);
    if (res.success) toast.success('Објавата е избришана.');
    else toast.error('Објавата не е избришана. Обидете се повторно.');
  }, [rejecting, rejectBusy, rejectPost, toast]);

  const handleCreateGroup = async () => {
    if (!groupName.trim() || creating) return;
    setCreating(true);
    const result = await createGroup(groupName, groupDescription);
    setCreating(false);
    if (result.success) {
      setGroupName('');
      setGroupDescription('');
      setGroupModalOpen(false);
      if (result.group) {
        navigation.navigate('GroupManage', {
          groupId: result.group.id,
          groupName: result.group.name,
        });
      }
    }
  };

  const confirmDeleteGroup = useCallback(
    (groupId: string, name: string) => {
      Alert.alert('Избриши група', `Групата „${name}“ и сите нејзини објави ќе бидат избришани.`, [
        { text: 'Откажи', style: 'cancel' },
        { text: 'Избриши', style: 'destructive', onPress: () => deleteGroup(groupId) },
      ]);
    },
    [deleteGroup]
  );

  const renderPostItem = useCallback(
    ({ item }: { item: (typeof posts)[number] }) => (
      <PostCard
        post={item}
        canDelete
        onToggleLike={toggleLike}
        onOpenComments={p => navigation.navigate('Comments', { postId: p.id })}
        onOpenProfile={p => navigation.navigate('MiniProfile', { userId: p.author_id })}
        onDelete={p => deletePost(p.id)}
      />
    ),
    [toggleLike, navigation, deletePost]
  );

  const renderGroupItem = useCallback(
    ({ item }: { item: (typeof groups)[number] }) => (
      <TouchableOpacity
        style={styles.groupRow}
        activeOpacity={0.75}
        onPress={() => navigation.navigate('Group', { groupId: item.id, groupName: item.name })}
      >
        <View style={styles.groupIcon}>
          <Users size={20} color={colors.primaryLight} />
        </View>
        <View style={styles.groupText}>
          <Text style={styles.groupName} numberOfLines={1}>
            {item.name}
          </Text>
          <Text style={styles.groupMeta}>
            {item.member_count || 0} {item.member_count === 1 ? 'член' : 'члена'}
          </Text>
        </View>
        <TouchableOpacity
          onPress={() => confirmDeleteGroup(item.id, item.name)}
          hitSlop={10}
          style={styles.groupDeleteButton}
          accessibilityRole="button"
          accessibilityLabel={`Избриши група ${item.name}`}
        >
          <Trash2 size={16} color={colors.textMuted} />
        </TouchableOpacity>
        <ChevronRight size={18} color={colors.textMuted} />
      </TouchableOpacity>
    ),
    [styles, colors, navigation, confirmDeleteGroup]
  );

  const listHeader = (
    <>
      <View style={styles.headerRow}>
        <Text style={styles.header}>Феед</Text>
      </View>
      <View style={styles.segmentWrap}>
        <ChipTabs options={SEGMENTS} active={segment} onChange={setSegment} />
      </View>
    </>
  );

  const pendingSection =
    pendingPosts.length > 0 ? (
      <View style={styles.pendingSection}>
        <Text style={styles.pendingTitle}>За одобрување</Text>
        {pendingPosts.map(p => {
          const authorName = p.author?.full_name || p.author?.username || 'Корисник';
          return (
            <View key={p.id} style={styles.pendingCard}>
              <View style={styles.pendingMetaRow}>
                <Text style={styles.pendingAuthor} numberOfLines={1}>
                  {authorName}
                </Text>
                <Text style={styles.pendingTime}>
                  {timeAgoMk(p.created_at)}
                  {p.group_name ? ` · ${p.group_name}` : ''}
                </Text>
              </View>
              {p.content ? (
                <Text style={styles.pendingContent} numberOfLines={4}>
                  {p.content}
                </Text>
              ) : null}
              {p.image_url ? (
                <TouchableOpacity
                  style={[styles.pendingImageFrame, { aspectRatio: imageRatios[p.id] ?? 4 / 3 }]}
                  activeOpacity={0.9}
                  onPress={() => setViewerImage(p.image_url)}
                  accessibilityRole="imagebutton"
                  accessibilityLabel="Отвори слика на цел екран"
                >
                  <ExpoImage
                    source={{ uri: p.image_url }}
                    style={styles.pendingImage}
                    contentFit={imageRatios[p.id] ? 'cover' : 'contain'}
                    cachePolicy="memory-disk"
                    recyclingKey={p.id}
                    onLoad={e => {
                      const { width, height } = e.source;
                      if (width > 0 && height > 0) {
                        const clamped = Math.min(Math.max(width / height, MIN_IMAGE_RATIO), MAX_IMAGE_RATIO);
                        setImageRatios(prev => (prev[p.id] === clamped ? prev : { ...prev, [p.id]: clamped }));
                      }
                    }}
                  />
                </TouchableOpacity>
              ) : null}
              <View style={styles.pendingActions}>
                <TouchableOpacity
                  style={styles.approveButton}
                  onPress={() => handleApprove(p)}
                  activeOpacity={0.85}
                  accessibilityRole="button"
                  accessibilityLabel="Одобри објава"
                >
                  <Check size={16} color={colors.onPrimary} />
                  <Text style={styles.approveText}>Одобри</Text>
                </TouchableOpacity>
                <TouchableOpacity
                  style={styles.rejectButton}
                  onPress={() => setRejecting(p)}
                  activeOpacity={0.8}
                  accessibilityRole="button"
                  accessibilityLabel="Избриши објава"
                >
                  <Trash2 size={16} color={colors.error} />
                  <Text style={styles.rejectText}>Избриши</Text>
                </TouchableOpacity>
              </View>
            </View>
          );
        })}
      </View>
    ) : null;

  const renderFeed = ({ headerInset, onScroll, scrollEventThrottle }: HeaderScroll) => (
    <FlatList
      data={posts}
      keyExtractor={item => item.id}
      showsVerticalScrollIndicator={false}
      onScroll={onScroll}
      scrollEventThrottle={scrollEventThrottle}
      contentContainerStyle={[styles.listContent, { paddingTop: headerInset }]}
      ListHeaderComponent={
        <>
          {listHeader}
          {pendingSection}
        </>
      }
      ListEmptyComponent={
        loading ? (
          <SkeletonCards count={3} />
        ) : (
          <EmptyState
            iconElement={<Megaphone size={30} color={colors.textMuted} />}
            title="Нема објави"
            description="Споделете совети, мотивација и новости со сите клиенти."
          />
        )
      }
      renderItem={renderPostItem}
    />
  );

  const renderGroups = ({ headerInset, onScroll, scrollEventThrottle }: HeaderScroll) => (
    <FlatList
      data={groups}
      keyExtractor={item => item.id}
      showsVerticalScrollIndicator={false}
      onScroll={onScroll}
      scrollEventThrottle={scrollEventThrottle}
      contentContainerStyle={[styles.listContent, { paddingTop: headerInset }]}
      ListHeaderComponent={
        <>
          {listHeader}
          <TouchableOpacity
            style={styles.createGroupButton}
            onPress={() => setGroupModalOpen(true)}
            activeOpacity={0.85}
          >
            <Plus size={18} color={colors.onPrimary} />
            <Text style={styles.createGroupText}>Нова група</Text>
          </TouchableOpacity>
        </>
      }
      ListEmptyComponent={
        <EmptyState
          iconElement={<Users size={30} color={colors.textMuted} />}
          title="Нема групи"
          description="Направете група и додајте клиенти за заеднички феед."
        />
      }
      renderItem={renderGroupItem}
    />
  );

  return (
    <ScreenContainer error={error} onRetry={refetch} scrollable={false} withHeader>
      {h => (
        <>
          {segment === 'Феед' ? renderFeed(h) : renderGroups(h)}

          {segment === 'Феед' && (
            <TouchableOpacity
              style={styles.fab}
              onPress={() =>
                (navigation as any).navigate('ComposePost', {
                  title: 'Нова објава за сите клиенти',
                  onSubmit: (opts: any) => createPost({ ...opts, groupId: null }),
                })
              }
              activeOpacity={0.85}
              accessibilityLabel="Нова објава"
            >
              <PenSquare size={22} color={colors.onPrimary} />
            </TouchableOpacity>
          )}

          <Modal visible={groupModalOpen} animationType="slide" transparent onRequestClose={() => setGroupModalOpen(false)}>
        <View style={styles.modalOverlay}>
          <GlassSheet style={styles.modalSheet}>
            <View style={styles.modalHeader}>
              <Text style={styles.modalTitle}>Нова група</Text>
              <TouchableOpacity onPress={() => setGroupModalOpen(false)} hitSlop={10}>
                <X size={22} color={colors.textMuted} />
              </TouchableOpacity>
            </View>
            <TextInput
              style={styles.modalInput}
              placeholder="Име на групата"
              placeholderTextColor={colors.textMuted}
              value={groupName}
              onChangeText={setGroupName}
              maxLength={80}
            />
            <TextInput
              style={[styles.modalInput, styles.modalInputMultiline]}
              placeholder="Опис (опционално)"
              placeholderTextColor={colors.textMuted}
              value={groupDescription}
              onChangeText={setGroupDescription}
              multiline
              maxLength={300}
            />
            <TouchableOpacity
              style={[styles.modalSubmit, (!groupName.trim() || creating) && styles.modalSubmitDisabled]}
              onPress={handleCreateGroup}
              disabled={!groupName.trim() || creating}
              activeOpacity={0.85}
            >
              <Text style={styles.modalSubmitText}>
                {creating ? 'Се креира...' : 'Креирај група'}
              </Text>
            </TouchableOpacity>
              </GlassSheet>
            </View>
          </Modal>

          <ConfirmSheet
            visible={rejecting !== null}
            title="Избриши објава"
            message="Објавата на клиентот ќе биде избришана без да се објави."
            confirmLabel="Избриши"
            busy={rejectBusy}
            onConfirm={handleReject}
            onCancel={() => setRejecting(null)}
          />

          {viewerImage && (
            <ImageViewerModal
              uri={viewerImage}
              visible={viewerImage !== null}
              onClose={() => setViewerImage(null)}
            />
          )}
        </>
      )}
    </ScreenContainer>
  );
};

const TrainerFeedScreen: React.FC = () => (
  <ScreenErrorBoundary>
    <TrainerFeedContent />
  </ScreenErrorBoundary>
);

export default TrainerFeedScreen;

const makeStyles = (c: AppColors) => StyleSheet.create({
  headerRow: {
    paddingTop: SPACING.xs,
    paddingBottom: 12,
  },
  header: {
    fontFamily: FONTS.headingBold,
    fontSize: FONTS.sizes.display,
    letterSpacing: -0.5,
    color: c.text,
  },
  segmentWrap: {
    marginBottom: SPACING.xs,
  },
  listContent: {
    paddingHorizontal: 20,
    paddingBottom: 120,
    flexGrow: 1,
  },
  pendingSection: {
    marginBottom: SPACING.md,
  },
  pendingTitle: {
    fontFamily: FONTS.bodyBold,
    fontSize: FONTS.sizes.xs,
    letterSpacing: 1,
    textTransform: 'uppercase',
    color: c.textMuted,
    marginBottom: SPACING.sm,
  },
  pendingCard: {
    backgroundColor: c.surface,
    borderWidth: 1,
    borderColor: c.primaryTintBorder,
    borderRadius: 20,
    padding: 14,
    marginBottom: 10,
  },
  pendingMetaRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: SPACING.sm,
  },
  pendingAuthor: {
    fontFamily: FONTS.bodySemiBold,
    fontSize: FONTS.sizes.md,
    color: c.text,
    flexShrink: 1,
  },
  pendingTime: {
    fontFamily: FONTS.body,
    fontSize: FONTS.sizes.xs,
    color: c.textMuted,
  },
  pendingContent: {
    fontFamily: FONTS.body,
    fontSize: FONTS.sizes.sm,
    lineHeight: 20,
    color: c.textSecondary,
    marginTop: 8,
  },
  pendingImageFrame: {
    width: '100%',
    borderRadius: 12,
    marginTop: 8,
    backgroundColor: c.surfaceHigh,
    overflow: 'hidden',
  },
  pendingImage: {
    width: '100%',
    height: '100%',
  },
  pendingActions: {
    flexDirection: 'row',
    gap: SPACING.sm,
    marginTop: 12,
  },
  approveButton: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    flex: 1,
    backgroundColor: c.primary,
    borderRadius: 999,
    paddingVertical: 10,
  },
  approveText: {
    fontFamily: FONTS.bodySemiBold,
    fontSize: FONTS.sizes.sm,
    color: c.onPrimary,
  },
  rejectButton: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    flex: 1,
    borderRadius: 999,
    paddingVertical: 10,
    borderWidth: 1,
    borderColor: c.border,
  },
  rejectText: {
    fontFamily: FONTS.bodyMedium,
    fontSize: FONTS.sizes.sm,
    color: c.error,
  },
  createGroupButton: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: SPACING.sm,
    backgroundColor: c.primary,
    borderRadius: 999,
    paddingVertical: 13,
    marginBottom: SPACING.md,
  },
  createGroupText: {
    fontFamily: FONTS.bodySemiBold,
    fontSize: FONTS.sizes.md,
    color: c.onPrimary,
  },
  groupRow: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: c.surface,
    borderWidth: 1,
    borderColor: c.border,
    borderRadius: 20,
    padding: 14,
    marginBottom: 10,
  },
  groupIcon: {
    width: 44,
    height: 44,
    borderRadius: 22,
    backgroundColor: c.primaryTint,
    alignItems: 'center',
    justifyContent: 'center',
  },
  groupText: {
    flex: 1,
    minWidth: 0,
    marginLeft: 12,
  },
  groupName: {
    fontFamily: FONTS.bodySemiBold,
    fontSize: FONTS.sizes.md,
    color: c.text,
  },
  groupMeta: {
    fontFamily: FONTS.body,
    fontSize: FONTS.sizes.xs,
    color: c.textMuted,
    marginTop: 1,
  },
  groupDeleteButton: {
    padding: 6,
    marginRight: 2,
  },
  fab: {
    position: 'absolute',
    right: 20,
    bottom: 118,
    width: 56,
    height: 56,
    borderRadius: 28,
    backgroundColor: c.primary,
    alignItems: 'center',
    justifyContent: 'center',
  },
  modalOverlay: {
    flex: 1,
    backgroundColor: c.scrim,
    justifyContent: 'flex-end',
  },
  modalSheet: {
    padding: 20,
    paddingBottom: 34,
  },
  modalHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 14,
  },
  modalTitle: {
    fontFamily: FONTS.heading,
    fontSize: FONTS.sizes.lg,
    color: c.text,
  },
  modalInput: {
    backgroundColor: c.surface,
    borderWidth: 1,
    borderColor: c.border,
    borderRadius: 16,
    padding: 14,
    color: c.text,
    fontFamily: FONTS.body,
    fontSize: FONTS.sizes.md,
    marginBottom: 12,
  },
  modalInputMultiline: {
    minHeight: 70,
    textAlignVertical: 'top',
  },
  modalSubmit: {
    backgroundColor: c.primary,
    borderRadius: 999,
    paddingVertical: 14,
    alignItems: 'center',
    marginTop: SPACING.xs,
  },
  modalSubmitDisabled: {
    opacity: 0.45,
  },
  modalSubmitText: {
    fontFamily: FONTS.bodySemiBold,
    fontSize: FONTS.sizes.md,
    color: c.onPrimary,
  },
});
