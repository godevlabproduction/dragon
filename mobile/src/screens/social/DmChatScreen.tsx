/**
 * DmChatScreen · 1-on-1 chat with a friend (realtime).
 */

import React, { useEffect, useRef, useState } from 'react';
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
import { useNavigation, useRoute, RouteProp } from '@react-navigation/native';
import { ArrowLeft, Bell, BellOff, Images, Search, X } from 'lucide-react-native';
import { ScreenContainer, ScreenErrorBoundary } from '../../components/ui';
import { useDmChat } from '../../hooks/useDm';
import { useLastSeen } from '../../hooks/useLastSeen';
import { useMutedThreads } from '../../hooks/useMutedThreads';
import { useAuthContext } from '../../contexts/AuthContext';
import { RootStackParamList } from '../../navigation/types';
import { FONTS } from '../../utils/constants';
import { useTheme } from '../../theme/ThemeContext';
import type { AppColors } from '../../theme/palettes';
import { MessageRow, isSameDayIso, type ChatLikeMessage } from '../../components/chat/MessageRow';
import { MessageOptionsSheet } from '../../components/chat/MessageOptionsSheet';
import { ChatSearchSheet } from '../../components/chat/ChatSearchSheet';
import { ChatMediaGallery } from '../../components/chat/ChatMediaGallery';
import type { ShareCard } from '../../types/cards';
import { IconButton } from '../../components/common';
import { ChatComposer } from '../../components/chat/ChatComposer';
import { useToast } from '../../components/common/Toast';
import type { ChatMediaResult } from '../../services/chatMedia';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useKeyboardVisible } from '../../hooks/useKeyboardVisible';

const DmChatContent: React.FC = () => {
  const navigation = useNavigation<any>();
  const route = useRoute<RouteProp<RootStackParamList, 'DmChat'>>();
  const { otherUserId, otherName } = route.params;
  const { user } = useAuthContext();
  const {
    conversationId,
    messages,
    loading,
    loadingOlder,
    loadOlder,
    error,
    sendMessage,
    sendMedia,
    retrySend,
    discardSend,
    unsendMessage,
    editMessage,
    toggleReaction,
    otherTyping,
    notifyTyping,
  } = useDmChat(otherUserId);
  const [text, setText] = useState('');
  const [sending, setSending] = useState(false);
  const [actionMessage, setActionMessage] = useState<ChatLikeMessage | null>(null);
  const [replyingTo, setReplyingTo] = useState<ChatLikeMessage | null>(null);
  const [editingMessage, setEditingMessage] = useState<ChatLikeMessage | null>(null);
  const [searchVisible, setSearchVisible] = useState(false);
  const [galleryVisible, setGalleryVisible] = useState(false);
  const { isMuted, toggleMute } = useMutedThreads();
  const muted = isMuted(conversationId);
  const lastSeen = useLastSeen(otherUserId);
  const listRef = useRef<FlatList>(null);
  const { colors } = useTheme();
  const styles = React.useMemo(() => makeStyles(colors), [colors]);
  const insets = useSafeAreaInsets();
  const keyboardVisible = useKeyboardVisible();
  const toast = useToast();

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
    setTimeout(() => listRef.current?.scrollToEnd({ animated: false }), 100);
  }, []);

  useEffect(() => {
    if (!tailId || prevTailIdRef.current === tailId) return;
    const isFirst = prevTailIdRef.current === null;
    prevTailIdRef.current = tailId;
    const tail = messages[messages.length - 1];
    const isOwnTail = tail?.sender_id === user?.id;
    if (isFirst || isOwnTail || nearBottomRef.current) {
      setTimeout(() => {
        listRef.current?.scrollToEnd({ animated: !isFirst });
      }, 100);
    }
  }, [tailId]);

  const handleSend = async () => {
    const trimmed = text.trim();
    if (!trimmed || sending) return;

    if (editingMessage) {
      setSending(true);
      setText('');
      const editId = editingMessage.id;
      setEditingMessage(null);
      const result = await editMessage(editId, trimmed);
      setSending(false);
      if (!result.success) {
        toast.error('Изменувањето не успеа. Обидете се повторно.');
        setText(trimmed);
        setEditingMessage(editingMessage);
      }
      return;
    }

    setSending(true);
    setText('');
    const replyToId = replyingTo?.id ?? null;
    setReplyingTo(null);
    const result = await sendMessage(trimmed, replyToId);
    setSending(false);
    // Insert failures render inline under the bubble; only a send that never
    // started (no conversation yet) needs a toast.
    if (!result.success && result.error === 'Not initialized') {
      toast.error('Пораката не е испратена. Обидете се повторно.');
      setText(trimmed);
    }
  };

  const handleEdit = React.useCallback((item: ChatLikeMessage) => {
    setReplyingTo(null);
    setEditingMessage(item);
    setText(item.content);
  }, []);

  const handleCancelEdit = () => {
    setEditingMessage(null);
    setText('');
  };

  const handleSendMedia = async (media: ChatMediaResult) => {
    const replyToId = replyingTo?.id ?? null;
    setReplyingTo(null);
    const res = await sendMedia(media, text.trim() || undefined, replyToId);
    if (res.success || res.error !== 'Not initialized') setText('');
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
      navigation.navigate('CardDetail', { card });
    },
    [navigation]
  );

  const handleLongPress = React.useCallback(
    (item: ChatLikeMessage) => {
      // Sending/failed local rows have nothing to react to, copy, or unsend yet.
      if (item.local_status) return;
      setActionMessage(item);
    },
    []
  );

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

  // Precompute date separators once per messages change (P22).
  const rowsMeta = React.useMemo(() => {
    let lastOwnIdx = -1;
    for (let i = messages.length - 1; i >= 0; i--) {
      if (messages[i].sender_id === user?.id) {
        lastOwnIdx = i;
        break;
      }
    }
    const byId = new Map(messages.map(m => [m.id, m]));
    return messages.map((m, i) => {
      const replied = m.reply_to_id ? byId.get(m.reply_to_id) : null;
      return {
        item: m,
        showDate: i === 0 || !isSameDayIso(messages[i - 1].created_at, m.created_at),
        showReadReceipt: i === lastOwnIdx && Boolean(m.read_at),
        replyPreview: replied ? { content: replied.content, isMedia: Boolean(replied.media_url) } : null,
      };
    });
  }, [messages, user?.id]);

  const renderItem = React.useCallback(
    ({ item }: { item: { item: (typeof messages)[number]; showDate: boolean; showReadReceipt: boolean; replyPreview: { content: string; isMedia: boolean } | null } }) => (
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
    <ScreenContainer loading={loading} error={error} scrollable={false} hasDock={false}>
      <KeyboardAvoidingView
        style={styles.flex}
        behavior={Platform.OS === 'ios' ? 'padding' : 'height'}
        keyboardVerticalOffset={10}
        // On Android ScreenContainer already makes room for the keyboard.
        enabled={Platform.OS === 'ios'}
      >
        <View style={styles.headerRow}>
          <TouchableOpacity
            onPress={() => navigation.goBack()}
            hitSlop={8}
            style={styles.backButton}
            accessibilityRole="button"
            accessibilityLabel="Назад"
          >
            <ArrowLeft size={22} color={colors.text} />
          </TouchableOpacity>
          <TouchableOpacity
            onPress={() => navigation.navigate('MiniProfile', { userId: otherUserId })}
            activeOpacity={0.7}
            style={styles.headerNameWrap}
          >
            <Text style={styles.header} numberOfLines={1}>{otherName}</Text>
            {lastSeen && !otherTyping && (
              <Text style={styles.lastSeen} numberOfLines={1}>{lastSeen}</Text>
            )}
          </TouchableOpacity>
          {conversationId ? (
            <IconButton label="Медиуми" onPress={() => setGalleryVisible(true)}>
              <Images size={20} color={colors.text} />
            </IconButton>
          ) : null}
          {conversationId ? (
            <IconButton label="Пребарај пораки" onPress={() => setSearchVisible(true)}>
              <Search size={20} color={colors.text} />
            </IconButton>
          ) : null}
          {conversationId ? (
            <IconButton
              label={muted ? 'Вклучи известувања' : 'Исклучи известувања'}
              onPress={() => toggleMute(conversationId, 'dm')}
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

        <FlatList
          ref={listRef}
          data={rowsMeta}
          keyExtractor={item => item.item.id}
          showsVerticalScrollIndicator={false}
          contentContainerStyle={styles.listContent}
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
          ListEmptyComponent={
            <View style={styles.empty}>
              <Text style={styles.emptyText}>Испрати ја првата порака.</Text>
            </View>
          }
          renderItem={renderItem}
        />

        {otherTyping && (
          <View style={styles.typingRow}>
            <Text style={styles.typingText}>{otherName} пишува…</Text>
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

        <View style={{ paddingBottom: keyboardVisible ? 0 : insets.bottom }}>
          <ChatComposer
            value={text}
            onChangeText={setText}
            onSend={handleSend}
            sending={sending}
            userId={user?.id}
            onSendMedia={handleSendMedia}
            placeholder="Порака…"
            onTyping={notifyTyping}
          />
        </View>
      </KeyboardAvoidingView>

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
        table="dm_messages"
        conversationId={conversationId}
        myUserId={user?.id}
      />
      <ChatMediaGallery
        visible={galleryVisible}
        onClose={() => setGalleryVisible(false)}
        table="dm_messages"
        conversationId={conversationId}
      />
    </ScreenContainer>
  );
};

const DmChatScreen: React.FC = () => (
  <ScreenErrorBoundary>
    <DmChatContent />
  </ScreenErrorBoundary>
);

export default DmChatScreen;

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
  headerNameWrap: {
    flex: 1,
    minWidth: 0,
  },
  header: {
    fontFamily: FONTS.heading,
    fontSize: FONTS.sizes.xl,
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
    marginHorizontal: 20,
    marginBottom: 8,
    borderRadius: 10,
    backgroundColor: c.surfaceHigh,
    borderWidth: 1,
    borderColor: c.border,
  },
  mutedBannerText: {
    fontFamily: FONTS.body,
    fontSize: FONTS.sizes.xs,
    color: c.textMuted,
  },
  listContent: {
    paddingHorizontal: 20,
    paddingBottom: 12,
    flexGrow: 1,
  },
  olderSpinner: {
    paddingVertical: 8,
  },
  empty: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  emptyText: {
    fontFamily: FONTS.body,
    fontSize: FONTS.sizes.sm,
    color: c.textMuted,
  },
  typingRow: {
    paddingHorizontal: 16,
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
    gap: 8,
    paddingHorizontal: 16,
    paddingVertical: 6,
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
});
