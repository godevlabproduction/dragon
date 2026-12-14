/**
 * CommentsScreen · comments under one post, with input pinned at the bottom.
 */

import React, { useState } from 'react';
import {
  View,
  Text,
  StyleSheet,
  FlatList,
  TextInput,
  TouchableOpacity,
  Platform,
  Alert,
} from 'react-native';
import { KeyboardAvoidingView } from '../../components/ui/KeyboardAvoidingView';
import { useNavigation, useRoute, RouteProp } from '@react-navigation/native';
import { ArrowLeft, MessageCircle, Send } from 'lucide-react-native';
import { ScreenContainer, ScreenErrorBoundary, SkeletonRows } from '../../components/ui';
import Avatar from '../../components/common/Avatar';
import EmptyState from '../../components/common/EmptyState';
import { useToast } from '../../components/common';
import { timeAgoMk } from '../../components/social/PostCard';
import { usePostComments } from '../../hooks/useFeed';
import { useAuthContext } from '../../contexts/AuthContext';
import { RootStackParamList } from '../../navigation/types';
import { FONTS } from '../../utils/constants';
import { useTheme } from '../../theme/ThemeContext';
import type { AppColors } from '../../theme/palettes';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useKeyboardVisible } from '../../hooks/useKeyboardVisible';

const CommentsContent: React.FC = () => {
  const navigation = useNavigation<any>();
  const route = useRoute<RouteProp<RootStackParamList, 'Comments'>>();
  const { postId } = route.params;
  const { user, profile } = useAuthContext();
  const { comments, loading, addComment, deleteComment } = usePostComments(postId);
  const [text, setText] = useState('');
  const [sending, setSending] = useState(false);
  const { colors } = useTheme();
  const styles = React.useMemo(() => makeStyles(colors), [colors]);
  const insets = useSafeAreaInsets();
  const keyboardVisible = useKeyboardVisible();
  const toast = useToast();

  const isTrainer = Boolean(profile?.is_trainer);

  const handleSend = async () => {
    if (!text.trim() || sending) return;
    setSending(true);
    const result = await addComment(text);
    setSending(false);
    if (result.success) {
      setText('');
    } else {
      toast.error(result.error || 'Коментарот не е испратен.');
    }
  };

  const confirmDelete = (commentId: string) => {
    Alert.alert('Избриши коментар', 'Дали сте сигурни?', [
      { text: 'Откажи', style: 'cancel' },
      { text: 'Избриши', style: 'destructive', onPress: () => deleteComment(commentId) },
    ]);
  };

  return (
    <ScreenContainer scrollable={false} hasDock={false}>
      <KeyboardAvoidingView
        style={styles.flex}
        behavior={Platform.OS === 'ios' ? 'padding' : 'height'}
        keyboardVerticalOffset={10}
        // On Android ScreenContainer already makes room for the keyboard.
        enabled={Platform.OS === 'ios'}
      >
        <View style={styles.headerRow}>
          <TouchableOpacity onPress={() => navigation.goBack()} hitSlop={8} style={styles.backButton}>
            <ArrowLeft size={22} color={colors.text} />
          </TouchableOpacity>
          <Text style={styles.header}>Коментари</Text>
        </View>

        <FlatList
          data={comments}
          keyExtractor={item => item.id}
          showsVerticalScrollIndicator={false}
          contentContainerStyle={styles.listContent}
          ListEmptyComponent={
            loading ? (
              <SkeletonRows count={5} />
            ) : (
              <EmptyState
                iconElement={<MessageCircle size={30} color={colors.textMuted} />}
                title="Нема коментари"
                description="Биди прв · напиши коментар подолу."
              />
            )
          }
          renderItem={({ item }) => {
            const name = item.author?.full_name || item.author?.username || 'Корисник';
            return (
              <TouchableOpacity
                style={styles.commentRow}
                activeOpacity={0.8}
                onLongPress={
                  item.author_id === user?.id || isTrainer
                    ? () => confirmDelete(item.id)
                    : undefined
                }
              >
                <TouchableOpacity
                  onPress={() => navigation.navigate('MiniProfile', { userId: item.author_id })}
                >
                  <Avatar
                    imageUrl={item.author?.avatar_url}
                    initials={name[0]?.toUpperCase() || '?'}
                    size={34}
                  />
                </TouchableOpacity>
                <View style={styles.commentBubble}>
                  <View style={styles.commentMeta}>
                    <Text style={styles.commentAuthor}>{name}</Text>
                    <Text style={styles.commentTime}>{timeAgoMk(item.created_at)}</Text>
                  </View>
                  <Text style={styles.commentText}>{item.content}</Text>
                </View>
              </TouchableOpacity>
            );
          }}
        />

        <View style={[styles.inputRow, { paddingBottom: keyboardVisible ? 10 : Math.max(24, insets.bottom + 10) }]}>
          <TextInput
            style={styles.input}
            placeholder="Напишете коментар..."
            placeholderTextColor={colors.textMuted}
            value={text}
            onChangeText={setText}
            multiline
            maxLength={500}
          />
          <TouchableOpacity
            style={[styles.sendButton, (!text.trim() || sending) && styles.sendButtonDisabled]}
            onPress={handleSend}
            disabled={!text.trim() || sending}
            activeOpacity={0.85}
          >
            <Send size={18} color={colors.onPrimary} />
          </TouchableOpacity>
        </View>
      </KeyboardAvoidingView>
    </ScreenContainer>
  );
};

const CommentsScreen: React.FC = () => (
  <ScreenErrorBoundary>
    <CommentsContent />
  </ScreenErrorBoundary>
);

export default CommentsScreen;

const makeStyles = (c: AppColors) => StyleSheet.create({
  flex: {
    flex: 1,
  },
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
    paddingBottom: 16,
    flexGrow: 1,
  },
  empty: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: 60,
  },
  emptyText: {
    fontFamily: FONTS.body,
    fontSize: FONTS.sizes.sm,
    color: c.textMuted,
  },
  commentRow: {
    flexDirection: 'row',
    marginBottom: 14,
  },
  commentBubble: {
    flex: 1,
    marginLeft: 10,
    backgroundColor: c.surface,
    borderWidth: 1,
    borderColor: c.border,
    borderRadius: 16,
    borderTopLeftRadius: 4,
    padding: 12,
  },
  commentMeta: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 4,
  },
  commentAuthor: {
    fontFamily: FONTS.bodySemiBold,
    fontSize: FONTS.sizes.sm,
    color: c.text,
  },
  commentTime: {
    fontFamily: FONTS.body,
    fontSize: FONTS.sizes.xs,
    color: c.textMuted,
  },
  commentText: {
    fontFamily: FONTS.body,
    fontSize: FONTS.sizes.md,
    lineHeight: 20,
    color: c.textSecondary,
  },
  inputRow: {
    flexDirection: 'row',
    alignItems: 'flex-end',
    paddingHorizontal: 20,
    paddingTop: 10,
    gap: 10,
  },
  input: {
    flex: 1,
    minHeight: 44,
    maxHeight: 110,
    backgroundColor: c.surface,
    borderWidth: 1,
    borderColor: c.border,
    borderRadius: 22,
    paddingHorizontal: 16,
    paddingVertical: 11,
    color: c.text,
    fontFamily: FONTS.body,
    fontSize: FONTS.sizes.md,
  },
  sendButton: {
    width: 44,
    height: 44,
    borderRadius: 22,
    backgroundColor: c.primary,
    alignItems: 'center',
    justifyContent: 'center',
  },
  sendButtonDisabled: {
    opacity: 0.45,
  },
});
