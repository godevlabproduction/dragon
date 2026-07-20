/**
 * TrainerFeedScreen — the trainer's Феед tab.
 *   Феед  — influencer-style public posts (composer + everything visible)
 *   Групи — create groups, open them, manage members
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
import { useNavigation, useFocusEffect } from '@react-navigation/native';
import { PenSquare, Plus, Users, ChevronRight, X, Megaphone } from 'lucide-react-native';
import { ScreenContainer, ScreenErrorBoundary, ChipTabs } from '../../components/ui';
import type { HeaderScroll } from '../../components/ui';
import { PostCard } from '../../components/social/PostCard';
import { PostComposer } from '../../components/social/PostComposer';
import { GlassSheet } from '../../components/ui/Glass';
import { useFeed, useGroups } from '../../hooks/useFeed';
import { FONTS, SPACING } from '../../utils/constants';
import { useTheme } from '../../theme/ThemeContext';
import type { AppColors } from '../../theme/palettes';

const SEGMENTS = ['Феед', 'Групи'];

const TrainerFeedContent: React.FC = () => {
  const navigation = useNavigation<any>();
  const { colors } = useTheme();
  const styles = React.useMemo(() => makeStyles(colors), [colors]);
  const [segment, setSegment] = useState('Феед');
  const { posts, loading, error, refetch, createPost, toggleLike, deletePost } = useFeed();
  const { groups, refetch: refetchGroups, createGroup, deleteGroup } = useGroups();
  const [composerOpen, setComposerOpen] = useState(false);
  const [groupModalOpen, setGroupModalOpen] = useState(false);
  const [groupName, setGroupName] = useState('');
  const [groupDescription, setGroupDescription] = useState('');
  const [creating, setCreating] = useState(false);

  useFocusEffect(
    useCallback(() => {
      refetch();
      refetchGroups();
    }, [refetch, refetchGroups])
  );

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

  const confirmDeleteGroup = (groupId: string, name: string) => {
    Alert.alert('Избриши група', `Групата „${name}“ и сите нејзини објави ќе бидат избришани.`, [
      { text: 'Откажи', style: 'cancel' },
      { text: 'Избриши', style: 'destructive', onPress: () => deleteGroup(groupId) },
    ]);
  };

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

  const renderFeed = ({ headerInset, onScroll, scrollEventThrottle }: HeaderScroll) => (
    <FlatList
      data={posts}
      keyExtractor={item => item.id}
      showsVerticalScrollIndicator={false}
      onScroll={onScroll}
      scrollEventThrottle={scrollEventThrottle}
      contentContainerStyle={[styles.listContent, { paddingTop: headerInset }]}
      ListHeaderComponent={listHeader}
      ListEmptyComponent={
        <View style={styles.empty}>
          <Megaphone size={30} color={colors.textMuted} />
          <Text style={styles.emptyTitle}>
            {loading ? 'Вчитување...' : 'Нема објави'}
          </Text>
          <Text style={styles.emptySubtitle}>
            Споделете совети, мотивација и новости со сите клиенти.
          </Text>
        </View>
      }
      renderItem={({ item }) => (
        <PostCard
          post={item}
          canDelete
          onToggleLike={() => toggleLike(item)}
          onOpenComments={() => navigation.navigate('Comments', { postId: item.id })}
          onOpenProfile={() => navigation.navigate('MiniProfile', { userId: item.author_id })}
          onDelete={() => deletePost(item.id)}
        />
      )}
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
        <View style={styles.empty}>
          <Users size={30} color={colors.textMuted} />
          <Text style={styles.emptyTitle}>Нема групи</Text>
          <Text style={styles.emptySubtitle}>
            Направете група и додајте клиенти за заеднички феед.
          </Text>
        </View>
      }
      renderItem={({ item }) => (
        <TouchableOpacity
          style={styles.groupRow}
          activeOpacity={0.75}
          onPress={() => navigation.navigate('Group', { groupId: item.id, groupName: item.name })}
          onLongPress={() => confirmDeleteGroup(item.id, item.name)}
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
          <ChevronRight size={18} color={colors.textMuted} />
        </TouchableOpacity>
      )}
    />
  );

  return (
    <ScreenContainer loading={loading && !posts.length} error={error} onRetry={refetch} scrollable={false} withHeader>
      {h => (
        <>
          {segment === 'Феед' ? renderFeed(h) : renderGroups(h)}

          {segment === 'Феед' && (
            <TouchableOpacity
              style={styles.fab}
              onPress={() => setComposerOpen(true)}
              activeOpacity={0.85}
              accessibilityLabel="Нова објава"
            >
              <PenSquare size={22} color={colors.onPrimary} />
            </TouchableOpacity>
          )}

          <PostComposer
            visible={composerOpen}
            title="Нова објава за сите клиенти"
            onClose={() => setComposerOpen(false)}
            onSubmit={opts => createPost({ ...opts, groupId: null })}
          />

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
    fontSize: 26,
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
  empty: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: 50,
    paddingHorizontal: 30,
  },
  emptyTitle: {
    fontFamily: FONTS.heading,
    fontSize: FONTS.sizes.lg,
    color: c.text,
    marginTop: 14,
  },
  emptySubtitle: {
    fontFamily: FONTS.body,
    fontSize: FONTS.sizes.sm,
    color: c.textMuted,
    textAlign: 'center',
    marginTop: 6,
    lineHeight: 20,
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
    backgroundColor: 'rgba(56,189,248,0.12)',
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
    backgroundColor: 'rgba(0,0,0,0.6)',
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
