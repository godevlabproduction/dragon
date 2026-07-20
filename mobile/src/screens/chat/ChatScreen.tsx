/**
 * ChatScreen
 *
 * 1-on-1 chat with trainer (Premium only)
 */

import React, { useState, useRef, useEffect } from 'react';
import {
  View,
  Text,
  StyleSheet,
  FlatList,
  TextInput,
  TouchableOpacity,
  KeyboardAvoidingView,
  Platform,
  Alert,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useNavigation, useRoute, RouteProp } from '@react-navigation/native';
import { RootStackParamList } from '../../navigation/types';
import { ChevronLeft, Video, Info, Send, Lock } from 'lucide-react-native';
import { format } from 'date-fns';
import { mk } from 'date-fns/locale';
import { useSubscriptionContext } from '../../contexts/SubscriptionContext';
import { useAuthContext } from '../../contexts/AuthContext';
import { useChat } from '../../hooks/useChat';
import { Avatar, LoadingSpinner, EmptyState } from '../../components/common';
import { FONTS, SPACING } from '../../utils/constants';
import { useTheme } from '../../theme/ThemeContext';
import type { AppColors } from '../../theme/palettes';
import { AmbientBackground } from '../../components/ui/Glass';
import { ShareCardView } from '../../components/social/ShareCardView';

// Manual 24h formatter — Intl 'mk-MK' falls back to en-US AM/PM on some engines.
const formatMessageTime = (iso: string) => {
  const d = new Date(iso);
  return `${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`;
};

const isSameDay = (a: Date, b: Date) =>
  a.getFullYear() === b.getFullYear() &&
  a.getMonth() === b.getMonth() &&
  a.getDate() === b.getDate();

const formatDateSeparator = (iso: string) => {
  const d = new Date(iso);
  const today = new Date();
  const yesterday = new Date(today);
  yesterday.setDate(today.getDate() - 1);

  if (isSameDay(d, today)) return 'Денес';
  if (isSameDay(d, yesterday)) return 'Вчера';
  return format(d, 'd MMMM', { locale: mk });
};

const ChatScreen: React.FC = () => {
  const navigation = useNavigation();
  const route = useRoute<RouteProp<RootStackParamList, 'Chat'>>();
  const conversationId = route.params?.conversationId;
  const headerTitle = route.params?.title || 'Драган Јованов';
  const { isPremium } = useSubscriptionContext();
  const { user } = useAuthContext();
  const { messages, sendMessage, canUseChat, loading } = useChat(conversationId);

  const [messageText, setMessageText] = useState('');
  const [sending, setSending] = useState(false);
  const flatListRef = useRef<FlatList>(null);
  const { colors } = useTheme();
  const styles = React.useMemo(() => makeStyles(colors), [colors]);

  useEffect(() => {
    // Scroll to bottom when new messages arrive
    if (messages.length > 0 && flatListRef.current) {
      setTimeout(() => {
        flatListRef.current?.scrollToEnd({ animated: true });
      }, 100);
    }
  }, [messages]);

  const handleSend = async () => {
    const text = messageText.trim();

    if (!text) return;

    setSending(true);
    setMessageText('');

    try {
      await sendMessage(text);
    } catch (error) {
      Alert.alert('Грешка', 'Неуспешно испраќање на пораката.');
      setMessageText(text); // Restore message text
    } finally {
      setSending(false);
    }
  };

  // canUseChat covers both the premium gate and explicit trainer threads
  const isLocked = !canUseChat && !isPremium;

  const renderMessage = ({ item, index }: { item: any; index: number }) => {
    const isOwnMessage = item.sender_id === user?.id;
    const previousMessage = index > 0 ? messages[index - 1] : null;
    const showDateSeparator =
      !previousMessage ||
      !isSameDay(new Date(previousMessage.created_at), new Date(item.created_at));

    return (
      <View>
        {showDateSeparator && (
          <View style={styles.dateSeparatorWrap}>
            <View style={styles.dateSeparatorPill}>
              <Text style={styles.dateSeparatorText}>
                {formatDateSeparator(item.created_at)}
              </Text>
            </View>
          </View>
        )}
        <View
          style={[
            styles.messageContainer,
            isOwnMessage ? styles.ownMessageContainer : styles.otherMessageContainer,
          ]}
        >
          <View
            style={[
              styles.messageBubble,
              isOwnMessage ? styles.ownMessageBubble : styles.otherMessageBubble,
            ]}
          >
            {item.content ? (
              <Text
                style={[
                  styles.messageText,
                  isOwnMessage ? styles.ownMessageText : styles.otherMessageText,
                ]}
              >
                {item.content}
              </Text>
            ) : null}
            {item.card ? <ShareCardView card={item.card} /> : null}
            <Text
              style={[
                styles.messageTime,
                isOwnMessage ? styles.ownMessageTime : styles.otherMessageTime,
              ]}
            >
              {formatMessageTime(item.created_at)}
            </Text>
          </View>
        </View>
      </View>
    );
  };

  return (
    <SafeAreaView style={styles.safe}>
      <AmbientBackground />
      {/* Header */}
      <View style={styles.header}>
        <TouchableOpacity
          onPress={() => navigation.goBack()}
          style={styles.backButton}
          activeOpacity={0.7}
          hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}
        >
          <ChevronLeft size={24} color={colors.text} />
        </TouchableOpacity>

        <View style={styles.avatarWrap}>
          <Avatar initials={headerTitle.split(' ').map(w => w[0]).join('').slice(0, 2).toUpperCase()} size={40} showBorder borderColor={colors.primary} />
          <View style={styles.liveDot} />
        </View>

        <View style={styles.headerInfo}>
          <Text style={styles.headerName} numberOfLines={1}>
            {headerTitle}
          </Text>
          <Text style={styles.headerStatus}>Онлајн</Text>
        </View>

        <View style={styles.headerIcon}>
          <Video size={22} color={colors.primary} />
        </View>
        <View style={styles.headerIcon}>
          <Info size={22} color={colors.textMuted} />
        </View>
      </View>

      {/* Body */}
      <View style={styles.body}>
        {isLocked ? (
          <View style={styles.lockedBackground} />
        ) : loading && messages.length === 0 ? (
          <LoadingSpinner fullScreen text="Вчитување пораки..." />
        ) : (
          <KeyboardAvoidingView
            style={styles.container}
            behavior={Platform.OS === 'ios' ? 'padding' : undefined}
            keyboardVerticalOffset={Platform.OS === 'ios' ? 90 : 0}
          >
            {messages.length === 0 ? (
              <View style={styles.emptyContainer}>
                <EmptyState
                  icon="💬"
                  title="Нема пораки"
                  description="Започнете конверзација со вашиот тренер."
                />
              </View>
            ) : (
              <FlatList
                ref={flatListRef}
                data={messages}
                keyExtractor={(item) => item.id}
                renderItem={renderMessage}
                contentContainerStyle={styles.messagesList}
                onContentSizeChange={() =>
                  flatListRef.current?.scrollToEnd({ animated: true })
                }
              />
            )}

            {/* Input Bar */}
            <View style={styles.inputContainer}>
              <TextInput
                style={styles.input}
                placeholder="Напишете порака..."
                placeholderTextColor={colors.gray}
                value={messageText}
                onChangeText={setMessageText}
                multiline
                maxLength={1000}
              />
              <TouchableOpacity
                style={[
                  styles.sendButton,
                  (!messageText.trim() || sending) && styles.sendButtonDisabled,
                ]}
                onPress={handleSend}
                disabled={!messageText.trim() || sending}
                activeOpacity={0.85}
              >
                <Send size={18} color={colors.onPrimary} />
              </TouchableOpacity>
            </View>
          </KeyboardAvoidingView>
        )}

        {/* Paywall overlay */}
        {isLocked && (
          <View style={styles.overlay}>
            <View style={styles.overlayCard}>
              <View style={styles.overlayIconWrap}>
                <Lock size={28} color={colors.primary} />
              </View>
              <Text style={styles.overlayTitle}>
                Разговорот е достапен со Premium
              </Text>
              <Text style={styles.overlayDescription}>
                Добијте персонализирана поддршка и одговори на вашите прашања
                директно од вашиот тренер.
              </Text>
              <TouchableOpacity
                style={styles.upgradeButton}
                onPress={() => navigation.navigate('Upgrade' as never)}
                activeOpacity={0.85}
              >
                <Text style={styles.upgradeButtonText}>Надгради на Premium</Text>
              </TouchableOpacity>
              <TouchableOpacity
                style={styles.closeButton}
                onPress={() => navigation.goBack()}
                activeOpacity={0.7}
              >
                <Text style={styles.closeButtonText}>Затвори</Text>
              </TouchableOpacity>
            </View>
          </View>
        )}
      </View>
    </SafeAreaView>
  );
};

const makeStyles = (c: AppColors) => StyleSheet.create({
  safe: {
    flex: 1,
    backgroundColor: c.background,
  },
  container: {
    flex: 1,
  },
  body: {
    flex: 1,
    position: 'relative',
  },
  lockedBackground: {
    flex: 1,
    backgroundColor: c.background,
  },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: SPACING.md,
    height: 64,
    backgroundColor: c.background,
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
  avatarWrap: {
    position: 'relative',
  },
  liveDot: {
    position: 'absolute',
    bottom: 0,
    right: 0,
    width: 10,
    height: 10,
    borderRadius: 5,
    backgroundColor: c.success,
    borderWidth: 2,
    borderColor: c.background,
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
  headerStatus: {
    fontFamily: FONTS.body,
    fontSize: FONTS.sizes.xs,
    color: c.textMuted,
    marginTop: 2,
  },
  headerIcon: {
    width: 36,
    height: 36,
    alignItems: 'center',
    justifyContent: 'center',
  },
  emptyContainer: {
    flex: 1,
    justifyContent: 'center',
  },
  messagesList: {
    padding: SPACING.md,
  },
  dateSeparatorWrap: {
    alignItems: 'center',
    marginBottom: SPACING.sm,
  },
  dateSeparatorPill: {
    backgroundColor: c.surfaceHigh,
    borderRadius: 9999,
    paddingHorizontal: SPACING.sm,
    paddingVertical: 4,
  },
  dateSeparatorText: {
    fontFamily: FONTS.body,
    fontSize: FONTS.sizes.xs,
    color: c.textMuted,
  },
  messageContainer: {
    marginBottom: SPACING.sm,
    maxWidth: '80%',
  },
  ownMessageContainer: {
    alignSelf: 'flex-end',
  },
  otherMessageContainer: {
    alignSelf: 'flex-start',
  },
  messageBubble: {
    paddingHorizontal: SPACING.md,
    paddingVertical: SPACING.sm,
    borderRadius: 16,
  },
  ownMessageBubble: {
    backgroundColor: c.primary,
    borderBottomRightRadius: 4,
  },
  otherMessageBubble: {
    backgroundColor: c.surfaceHigh,
    borderBottomLeftRadius: 4,
  },
  messageText: {
    fontSize: FONTS.sizes.md,
    lineHeight: 20,
    marginBottom: SPACING.xs,
    fontFamily: FONTS.body,
  },
  ownMessageText: {
    color: c.onPrimary,
  },
  otherMessageText: {
    color: c.text,
  },
  messageTime: {
    fontSize: 11,
  },
  ownMessageTime: {
    color: c.onPrimary,
    opacity: 0.7,
    textAlign: 'right',
  },
  otherMessageTime: {
    color: c.textMuted,
  },
  inputContainer: {
    flexDirection: 'row',
    padding: SPACING.sm,
    backgroundColor: c.background,
    borderTopWidth: 1,
    borderTopColor: c.border,
    alignItems: 'flex-end',
  },
  input: {
    flex: 1,
    backgroundColor: c.surface,
    borderRadius: 24,
    borderWidth: 1,
    borderColor: c.border,
    paddingHorizontal: SPACING.md,
    paddingVertical: SPACING.sm,
    fontSize: FONTS.sizes.md,
    fontFamily: FONTS.body,
    color: c.text,
    maxHeight: 100,
    marginRight: SPACING.sm,
  },
  sendButton: {
    width: 40,
    height: 40,
    borderRadius: 20,
    backgroundColor: c.primary,
    justifyContent: 'center',
    alignItems: 'center',
  },
  sendButtonDisabled: {
    backgroundColor: c.gray,
    opacity: 0.5,
  },
  overlay: {
    ...StyleSheet.absoluteFillObject,
    backgroundColor: 'rgba(0, 0, 0, 0.7)',
    justifyContent: 'center',
    alignItems: 'center',
    paddingHorizontal: SPACING.lg,
  },
  overlayCard: {
    width: '100%',
    maxWidth: 340,
    backgroundColor: c.surfaceHigh,
    borderWidth: 1,
    borderColor: c.border,
    borderRadius: 16,
    padding: SPACING.lg,
    alignItems: 'center',
  },
  overlayIconWrap: {
    width: 56,
    height: 56,
    borderRadius: 28,
    backgroundColor: c.surface,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: SPACING.md,
  },
  overlayTitle: {
    fontFamily: FONTS.heading,
    fontSize: FONTS.sizes.lg,
    color: c.text,
    textAlign: 'center',
    marginBottom: SPACING.sm,
  },
  overlayDescription: {
    fontFamily: FONTS.body,
    fontSize: FONTS.sizes.sm,
    color: c.textMuted,
    textAlign: 'center',
    marginBottom: SPACING.lg,
    lineHeight: 20,
  },
  upgradeButton: {
    width: '100%',
    backgroundColor: c.primary,
    borderRadius: 24,
    paddingVertical: SPACING.sm + 2,
    alignItems: 'center',
  },
  upgradeButtonText: {
    fontFamily: FONTS.heading,
    fontSize: FONTS.sizes.md,
    color: c.onPrimary,
  },
  closeButton: {
    marginTop: SPACING.md,
    paddingVertical: SPACING.xs,
  },
  closeButtonText: {
    fontFamily: FONTS.body,
    fontSize: FONTS.sizes.sm,
    color: c.textMuted,
  },
});

export default ChatScreen;
