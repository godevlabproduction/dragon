/**
 * ChatScreen
 *
 * 1-on-1 chat with trainer
 */

import React, { useState, useRef, useEffect } from 'react';
import {
  View,
  Text,
  StyleSheet,
  FlatList,
  TouchableOpacity,
  Platform,
  ActivityIndicator,
  NativeSyntheticEvent,
  NativeScrollEvent,
} from 'react-native';
import { KeyboardAvoidingView } from '../../components/ui/KeyboardAvoidingView';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useNavigation, useRoute, RouteProp } from '@react-navigation/native';
import { RootStackParamList } from '../../navigation/types';
import { Bell, BellOff, ChevronLeft, Images, Search, X } from 'lucide-react-native';
import { useAuthContext } from '../../contexts/AuthContext';
import { useChat } from '../../hooks/useChat';
import { useLastSeen } from '../../hooks/useLastSeen';
import { useMutedThreads } from '../../hooks/useMutedThreads';
import { Avatar, LoadingSpinner, EmptyState, IconButton } from '../../components/common';
import { FONTS, SPACING } from '../../utils/constants';
import { useTheme } from '../../theme/ThemeContext';
import type { AppColors } from '../../theme/palettes';
import { AmbientBackground } from '../../components/ui/Glass';
import type { ChatMediaResult } from '../../services/chatMedia';
import { MessageRow, type ChatLikeMessage } from '../../components/chat/MessageRow';
import { MessageOptionsSheet } from '../../components/chat/MessageOptionsSheet';
import { ChatSearchSheet } from '../../components/chat/ChatSearchSheet';
import { ChatMediaGallery } from '../../components/chat/ChatMediaGallery';
import type { ShareCard } from '../../types/cards';
import { ChatComposer } from '../../components/chat/ChatComposer';
import { useToast } from '../../components/common/Toast';

const isSameDay = (a: Date, b: Date) =>
  a.getFullYear() === b.getFullYear() &&
  a.getMonth() === b.getMonth() &&
  a.getDate() === b.getDate();

const ChatScreen: React.FC = () => {
  const navigation = useNavigation();
  const route = useRoute<RouteProp<RootStackParamList, 'Chat'>>();
  const conversationId = route.params?.conversationId;
  const headerTitle = route.params?.title || 'Драган Јованов';
  const { user } = useAuthContext();
  const {
    conversation,
    messages,
    sendMessage,
    sendMedia,
    retrySend,
    discardSend,
    unsendMessage,
    editMessage,
    toggleReaction,
    otherTyping,
    notifyTyping,
    loadOlder,
    loadingOlder,
    loading,
    error,
  } = useChat(conversationId);

  const [messageText, setMessageText] = useState('');
  const [sending, setSending] = useState(false);
  const [actionMessage, setActionMessage] = useState<ChatLikeMessage | null>(null);
  const [replyingTo, setReplyingTo] = useState<ChatLikeMessage | null>(null);
  const [editingMessage, setEditingMessage] = useState<ChatLikeMessage | null>(null);
  const [searchVisible, setSearchVisible] = useState(false);
  const [galleryVisible, setGalleryVisible] = useState(false);
  const { isMuted, toggleMute } = useMutedThreads();
  const threadId = conversation?.id ?? null;
  const muted = isMuted(threadId);
  const otherUserId = conversation
    ? conversation.user_id === user?.id
      ? conversation.trainer_id
      : conversation.user_id
    : null;
  const lastSeen = useLastSeen(otherUserId);
  const flatListRef = useRef<FlatList>(null);
  const { colors } = useTheme();
  const styles = React.useMemo(() => makeStyles(colors), [colors]);
  // Where the thread starts on screen · Android needs it to clear the keyboard.
  const [bodyTop, setBodyTop] = React.useState(0);
  const toast = useToast();

  useEffect(() => {
    if (error) toast.error('Разговорот не може да се вчита. Обидете се повторно.');
  }, [error]);

  // Autoscroll only when the tail changes: on first load, own sends, or when
  // the user is already near the bottom. Prepending older pages never scrolls.
  const nearBottomRef = useRef(true);
  const prevTailIdRef = useRef<string | null>(null);
  const tailId = messages.length ? messages[messages.length - 1].id : null;

  const handleScroll = React.useCallback(
    (e: NativeSyntheticEvent<NativeScrollEvent>) => {
      const { contentOffset, contentSize, layoutMeasurement } = e.nativeEvent;
      nearBottomRef.current =
        contentSize.height - contentOffset.y - layoutMeasurement.height < 120;
    },
    []
  );

  // The list gets shorter when the keyboard or the reply bar opens · keep the
  // newest message in view unless the user is reading older ones.
  const handleListLayout = React.useCallback(() => {
    if (!nearBottomRef.current) return;
    // The size settles in two steps on Android · scroll after the last one.
    setTimeout(() => flatListRef.current?.scrollToEnd({ animated: false }), 100);
  }, []);

  useEffect(() => {
    if (!tailId || prevTailIdRef.current === tailId) return;
    const isFirst = prevTailIdRef.current === null;
    prevTailIdRef.current = tailId;
    const tail = messages[messages.length - 1] as any;
    const isOwnTail = tail?.sender_id === user?.id;
    if (isFirst || isOwnTail || nearBottomRef.current) {
      setTimeout(() => {
        flatListRef.current?.scrollToEnd({ animated: !isFirst });
      }, 100);
    }
  }, [tailId]);

  const handleSend = async () => {
    const text = messageText.trim();
    if (!text || sending) return;

    if (editingMessage) {
      setSending(true);
      setMessageText('');
      const editId = editingMessage.id;
      setEditingMessage(null);
      const result = await editMessage(editId, text);
      setSending(false);
      if (!result.success) {
        toast.error('Изменувањето не успеа. Обидете се повторно.');
        setMessageText(text);
        setEditingMessage(editingMessage);
      }
      return;
    }

    setSending(true);
    setMessageText('');
    const replyToId = replyingTo?.id ?? null;
    setReplyingTo(null);
    const result = await sendMessage(text, undefined, replyToId);
    setSending(false);
    // Insert failures render inline under the bubble; only a send that never
    // started (no conversation yet) needs a toast.
    if (!result.success && result.error === 'Not initialized') {
      toast.error('Пораката не е испратена. Обидете се повторно.');
      setMessageText(text);
    }
  };

  const handleEdit = React.useCallback((item: ChatLikeMessage) => {
    setReplyingTo(null);
    setEditingMessage(item);
    setMessageText(item.content);
  }, []);

  const handleCancelEdit = () => {
    setEditingMessage(null);
    setMessageText('');
  };

  const handleSendMedia = async (media: ChatMediaResult) => {
    const caption = messageText.trim();
    const replyToId = replyingTo?.id ?? null;
    setReplyingTo(null);
    const res = await sendMedia(media, caption || undefined, replyToId);
    if (res.success || res.error !== 'Not initialized') setMessageText('');
    else toast.error('Медиумот не е испратен. Обидете се повторно.');
  };

  const handleLoadOlder = React.useCallback(async () => {
    const ok = await loadOlder();
    if (!ok) toast.error('Постарите пораки не се вчитани.');
  }, [loadOlder, toast]);

  const handleRetry = React.useCallback(
    (id: string) => {
      retrySend(id);
    },
    [retrySend]
  );

  const handleOpenCard = React.useCallback(
    (card: ShareCard) => {
      (navigation as any).navigate('CardDetail', { card });
    },
    [navigation]
  );

  const handleLongPress = React.useCallback((item: ChatLikeMessage) => {
    // Sending/failed local rows have nothing to react to, copy, or unsend yet.
    if (item.local_status) return;
    setActionMessage(item);
  }, []);

  const handleDoubleTapReact = React.useCallback(
    (item: ChatLikeMessage) => {
      if (item.local_status) return;
      toggleReaction(item.id, '❤️');
    },
    [toggleReaction]
  );

  const handleReply = React.useCallback((item: ChatLikeMessage) => {
    setReplyingTo(item);
  }, []);

  // Precompute date-separator flags once per messages change (P21).
  const rowsMeta = React.useMemo(() => {
    let lastOwnIdx = -1;
    for (let i = messages.length - 1; i >= 0; i--) {
      if ((messages[i] as any).sender_id === user?.id) {
        lastOwnIdx = i;
        break;
      }
    }
    const byId = new Map(messages.map((m: any) => [m.id, m]));
    return messages.map((m: any, i: number) => {
      const replied = m.reply_to_id ? byId.get(m.reply_to_id) : null;
      return {
        item: m,
        showDate: i === 0 || !isSameDay(new Date(messages[i - 1].created_at), new Date(m.created_at)),
        showReadReceipt: i === lastOwnIdx && Boolean(m.read_at),
        replyPreview: replied ? { content: replied.content, isMedia: Boolean(replied.media_url) } : null,
      };
    });
  }, [messages, user?.id]);

  const renderMessage = React.useCallback(
    ({ item }: { item: { item: any; showDate: boolean; showReadReceipt: boolean; replyPreview: { content: string; isMedia: boolean } | null } }) => (
      <MessageRow
        item={item.item}
        isOwn={item.item.sender_id === user?.id}
        showDate={item.showDate}
        showReadReceipt={item.showReadReceipt}
        replyPreview={item.replyPreview}
        onRetry={handleRetry}
        onDiscard={discardSend}
        onLongPress={handleLongPress}
        onDoubleTapReact={handleDoubleTapReact}
        onReply={handleReply}
        onOpenCard={handleOpenCard}
      />
    ),
    [user?.id, handleRetry, discardSend, handleLongPress, handleDoubleTapReact, handleReply, handleOpenCard]
  );

  return (
    <View style={styles.root}>
      <AmbientBackground />
      <SafeAreaView style={styles.safe}>
      {/* Header */}
      <View style={styles.header}>
        <TouchableOpacity
          onPress={() => navigation.goBack()}
          style={styles.backButton}
          activeOpacity={0.7}
          hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}
          accessibilityRole="button"
          accessibilityLabel="Назад"
        >
          <ChevronLeft size={24} color={colors.text} />
        </TouchableOpacity>

        <TouchableOpacity
          style={styles.headerIdentity}
          activeOpacity={route.params?.title ? 1 : 0.7}
          disabled={!!route.params?.title}
          onPress={() => navigation.navigate('CoachStory' as never)}
          accessibilityRole={route.params?.title ? undefined : 'button'}
          accessibilityLabel={route.params?.title ? undefined : 'За тренерот'}
        >
          <View style={styles.avatarWrap}>
            <Avatar name={headerTitle} size={40} showBorder borderColor={colors.primary} />
          </View>

          <View style={styles.headerInfo}>
            <Text style={styles.headerName} numberOfLines={1}>
              {headerTitle}
            </Text>
            {lastSeen && !otherTyping && (
              <Text style={styles.lastSeen} numberOfLines={1}>{lastSeen}</Text>
            )}
          </View>
        </TouchableOpacity>

        {threadId ? (
          <IconButton label="Медиуми" onPress={() => setGalleryVisible(true)}>
            <Images size={20} color={colors.text} />
          </IconButton>
        ) : null}

        {threadId ? (
          <IconButton label="Пребарај пораки" onPress={() => setSearchVisible(true)}>
            <Search size={20} color={colors.text} />
          </IconButton>
        ) : null}

        {threadId ? (
          <IconButton
            label={muted ? 'Вклучи известувања' : 'Исклучи известувања'}
            onPress={() => toggleMute(threadId, 'coach')}
          >
            {muted ? (
              <BellOff size={20} color={colors.textMuted} />
            ) : (
              <Bell size={20} color={colors.text} />
            )}
          </IconButton>
        ) : null}
      </View>

      {muted && (
        <View style={styles.mutedBanner}>
          <BellOff size={13} color={colors.textMuted} />
          <Text style={styles.mutedBannerText}>Известувањата се исклучени</Text>
        </View>
      )}

      {/* Body */}
      <View style={styles.body} onLayout={e => setBodyTop(e.nativeEvent.layout.y)}>
        {loading && messages.length === 0 ? (
          <LoadingSpinner fullScreen text="Вчитување пораки..." />
        ) : (
          <KeyboardAvoidingView
            style={styles.container}
            behavior={Platform.OS === 'ios' ? 'padding' : 'height'}
            keyboardVerticalOffset={Platform.OS === 'ios' ? 90 : bodyTop}
          >
            {messages.length === 0 ? (
              <View style={styles.emptyContainer}>
                <EmptyState
                  title="Нема пораки"
                  description="Започнете конверзација со вашиот тренер."
                />
              </View>
            ) : (
              <FlatList
                ref={flatListRef}
                data={rowsMeta}
                keyExtractor={(item) => item.item.id}
                renderItem={renderMessage}
                contentContainerStyle={styles.messagesList}
                onLayout={handleListLayout}
                onScroll={handleScroll}
                onScrollEndDrag={handleScroll}
                onMomentumScrollEnd={handleScroll}
                scrollEventThrottle={100}
                onStartReached={handleLoadOlder}
                onStartReachedThreshold={0.2}
                maintainVisibleContentPosition={{ minIndexForVisible: 0 }}
                ListHeaderComponent={
                  loadingOlder ? (
                    <ActivityIndicator
                      size="small"
                      color={colors.textMuted}
                      style={styles.olderSpinner}
                    />
                  ) : null
                }
              />
            )}

            {otherTyping && (
              <View style={styles.typingRow}>
                <Text style={styles.typingText}>{headerTitle} пишува…</Text>
              </View>
            )}

            {replyingTo && (
              <View style={styles.replyPreviewBar}>
                <View style={styles.replyPreviewBody}>
                  <Text style={styles.replyPreviewLabel}>Одговор на</Text>
                  <Text style={styles.replyPreviewText} numberOfLines={1}>
                    {replyingTo.media_url ? 'Прилог' : replyingTo.content || 'Порака'}
                  </Text>
                </View>
                <TouchableOpacity
                  onPress={() => setReplyingTo(null)}
                  hitSlop={8}
                  accessibilityRole="button"
                  accessibilityLabel="Откажи одговор"
                >
                  <X size={18} color={colors.textMuted} />
                </TouchableOpacity>
              </View>
            )}

            {editingMessage && (
              <View style={styles.replyPreviewBar}>
                <View style={styles.replyPreviewBody}>
                  <Text style={styles.replyPreviewLabel}>Измени порака</Text>
                  <Text style={styles.replyPreviewText} numberOfLines={1}>
                    {editingMessage.content}
                  </Text>
                </View>
                <TouchableOpacity
                  onPress={handleCancelEdit}
                  hitSlop={8}
                  accessibilityRole="button"
                  accessibilityLabel="Откажи изменување"
                >
                  <X size={18} color={colors.textMuted} />
                </TouchableOpacity>
              </View>
            )}

            {/* Input Bar */}
            <ChatComposer
              value={messageText}
              onChangeText={setMessageText}
              onSend={handleSend}
              sending={sending}
              userId={user?.id}
              onSendMedia={handleSendMedia}
              onTyping={notifyTyping}
            />
          </KeyboardAvoidingView>
        )}
      </View>
      </SafeAreaView>

      <MessageOptionsSheet
        message={actionMessage}
        isOwn={(actionMessage as any)?.sender_id === user?.id}
        myUserId={user?.id}
        onClose={() => setActionMessage(null)}
        onUnsend={unsendMessage}
        onReact={toggleReaction}
        onEdit={handleEdit}
      />
      <ChatSearchSheet
        visible={searchVisible}
        onClose={() => setSearchVisible(false)}
        table="messages"
        conversationId={threadId}
        myUserId={user?.id}
      />
      <ChatMediaGallery
        visible={galleryVisible}
        onClose={() => setGalleryVisible(false)}
        table="messages"
        conversationId={threadId}
      />
    </View>
  );
};

const makeStyles = (c: AppColors) => StyleSheet.create({
  root: {
    flex: 1,
    backgroundColor: c.background,
  },
  safe: {
    flex: 1,
    backgroundColor: 'transparent',
  },
  container: {
    flex: 1,
  },
  body: {
    flex: 1,
    position: 'relative',
  },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: SPACING.md,
    height: 64,
    borderBottomWidth: 1,
    borderBottomColor: c.border,
  },
  backButton: {
    width: 32,
    height: 32,
    alignItems: 'center',
    justifyContent: 'center',
    marginRight: SPACING.xs,
  },
  headerIdentity: {
    flexDirection: 'row',
    alignItems: 'center',
    flex: 1,
  },
  avatarWrap: {
    position: 'relative',
  },
  headerInfo: {
    flex: 1,
    marginLeft: SPACING.sm,
  },
  headerName: {
    fontFamily: FONTS.heading,
    fontSize: FONTS.sizes.md,
    color: c.text,
  },
  lastSeen: {
    fontFamily: FONTS.body,
    fontSize: FONTS.sizes.xs,
    color: c.textMuted,
    marginTop: 1,
  },
  mutedBanner: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    paddingVertical: 6,
    backgroundColor: c.surfaceHigh,
    borderBottomWidth: 1,
    borderBottomColor: c.border,
  },
  mutedBannerText: {
    fontFamily: FONTS.body,
    fontSize: FONTS.sizes.xs,
    color: c.textMuted,
  },
  typingRow: {
    paddingHorizontal: SPACING.md,
    paddingBottom: 4,
  },
  typingText: {
    fontFamily: FONTS.body,
    fontSize: FONTS.sizes.xs,
    color: c.textMuted,
    fontStyle: 'italic',
  },
  replyPreviewBar: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: SPACING.sm,
    paddingHorizontal: SPACING.md,
    paddingVertical: SPACING.xs,
    borderTopWidth: 1,
    borderTopColor: c.border,
    backgroundColor: c.surfaceHigh,
  },
  replyPreviewBody: {
    flex: 1,
    minWidth: 0,
    borderLeftWidth: 2,
    borderLeftColor: c.primary,
    paddingLeft: 8,
  },
  replyPreviewLabel: {
    fontFamily: FONTS.bodyMedium,
    fontSize: FONTS.sizes.xxs,
    color: c.primary,
  },
  replyPreviewText: {
    fontFamily: FONTS.body,
    fontSize: FONTS.sizes.xs,
    color: c.textMuted,
  },
  emptyContainer: {
    flex: 1,
    justifyContent: 'center',
  },
  messagesList: {
    padding: SPACING.md,
  },
  olderSpinner: {
    paddingVertical: SPACING.sm,
  },
});

export default ChatScreen;
