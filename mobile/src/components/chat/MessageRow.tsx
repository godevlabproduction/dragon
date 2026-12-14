/**
 * MessageRow · the ONE chat message renderer shared by the coach chat and
 * friend DMs (U14). Memoized so an incoming message doesn't re-render the
 * whole visible thread (P21/P22). Renders: optional date separator, media
 * attachment, text, share card, and timestamp · with one bubble geometry.
 */

import React from 'react';
import { View, Text, StyleSheet, TouchableOpacity, Animated } from 'react-native';
import { Swipeable } from 'react-native-gesture-handler';
import { format } from 'date-fns';
import { mk } from 'date-fns/locale';
import { Reply } from 'lucide-react-native';
import { FONTS, SPACING, BORDER_RADIUS } from '../../utils/constants';
import { useTheme } from '../../theme/ThemeContext';
import type { AppColors } from '../../theme/palettes';
import { ShareCardView } from '../social/ShareCardView';
import { ChatMediaContent } from './ChatMediaContent';
import { LinkPreviewCard } from './LinkPreviewCard';
import { firstUrl } from '../../services/linkPreview';
import type { LocalSendStatus } from '../../hooks/useThreadMessages';

export interface ChatLikeMessage {
  id: string;
  content: string;
  created_at: string;
  card?: any;
  media_url?: string | null;
  media_type?: 'image' | 'audio' | 'video' | null;
  media_meta?: Record<string, unknown> | null;
  /** emoji -> array of user ids who reacted with it. */
  reactions?: Record<string, string[]>;
  edited_at?: string | null;
  /** Present only on optimistic local messages (see useThreadMessages). */
  local_status?: LocalSendStatus;
}

const timeOf = (iso: string) => {
  const d = new Date(iso);
  return `${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`;
};

export const isSameDayIso = (a: string, b: string) => {
  const da = new Date(a);
  const db = new Date(b);
  return (
    da.getFullYear() === db.getFullYear() &&
    da.getMonth() === db.getMonth() &&
    da.getDate() === db.getDate()
  );
};

const dateLabel = (iso: string) => {
  const d = new Date(iso);
  const now = new Date();
  if (isSameDayIso(iso, now.toISOString())) return 'Денес';
  const yesterday = new Date(now);
  yesterday.setDate(now.getDate() - 1);
  if (isSameDayIso(iso, yesterday.toISOString())) return 'Вчера';
  return format(d, 'd MMMM yyyy', { locale: mk });
};

interface MessageRowProps {
  item: ChatLikeMessage;
  isOwn: boolean;
  showDate: boolean;
  /** True only on the sender's most recent own message once the other side
   * has read it · "Прочитано" appears under that one bubble, WhatsApp/IG-style. */
  showReadReceipt?: boolean;
  /** Re-run the send for a failed local message (id is the local temp id). */
  onRetry?: (id: string) => void;
  /** Remove a failed local message. */
  onDiscard?: (id: string) => void;
  /** Long-press on the bubble · message options (copy / unsend). */
  onLongPress?: (item: ChatLikeMessage) => void;
  /** Double-tap on the bubble · quick ❤️ react, Instagram-style. */
  onDoubleTapReact?: (item: ChatLikeMessage) => void;
  /** Swipe the bubble · quote-reply to it, WhatsApp-style. */
  onReply?: (item: ChatLikeMessage) => void;
  /** Resolved snippet of the message `item.reply_to_id` points at, if any
   * (looked up by the parent from its already-loaded message list). */
  replyPreview?: { content: string; isMedia: boolean } | null;
  /** Tap on an attached ShareCard · opens the detail sheet. */
  onOpenCard?: (card: any) => void;
}

const DOUBLE_TAP_MS = 300;

const MessageRowInner: React.FC<MessageRowProps> = ({
  item,
  isOwn,
  showDate,
  showReadReceipt,
  onRetry,
  onDiscard,
  onLongPress,
  onDoubleTapReact,
  onReply,
  replyPreview,
  onOpenCard,
}) => {
  const { colors } = useTheme();
  const styles = React.useMemo(() => makeStyles(colors), [colors]);
  const isSending = item.local_status === 'sending';
  const isFailed = item.local_status === 'failed';
  const lastTapRef = React.useRef(0);
  // Only preview a link on a plain text message · a URL alongside media or
  // a share card would just add clutter to an already-rich bubble.
  const messageUrl = item.content && !item.media_url && !item.card ? firstUrl(item.content) : null;

  // The card is translucent with light text · on the solid blue of an own
  // bubble it needs an opaque backing to stay readable.
  const shareCard = item.card ? (
    <View style={isOwn ? styles.cardBackingOwn : undefined}>
      <View style={isOwn ? styles.cardInsetOwn : undefined}>
        <ShareCardView card={item.card} />
      </View>
    </View>
  ) : null;

  const handlePress = () => {
    if (!onDoubleTapReact) return;
    const now = Date.now();
    if (now - lastTapRef.current < DOUBLE_TAP_MS) {
      lastTapRef.current = 0;
      onDoubleTapReact(item);
    } else {
      lastTapRef.current = now;
    }
  };

  const renderReplyAction = (progress: Animated.AnimatedInterpolation<number>) => (
    <View style={styles.swipeActionWrap}>
      <Animated.View
        style={[
          styles.swipeActionIcon,
          {
            opacity: progress.interpolate({ inputRange: [0, 1], outputRange: [0, 1], extrapolate: 'clamp' }),
            transform: [{ scale: progress.interpolate({ inputRange: [0, 1], outputRange: [0.6, 1], extrapolate: 'clamp' }) }],
          },
        ]}
      >
        <Reply size={18} color={colors.primary} />
      </Animated.View>
    </View>
  );

  const rowContent = (
    <View style={[styles.row, isOwn ? styles.rowOwn : styles.rowOther]}>
      <TouchableOpacity
        activeOpacity={onLongPress ? 0.85 : 1}
        onPress={onDoubleTapReact ? handlePress : undefined}
        onLongPress={onLongPress ? () => onLongPress(item) : undefined}
        delayLongPress={300}
        disabled={!onLongPress && !onDoubleTapReact}
        style={[
          styles.bubble,
          isOwn ? styles.bubbleOwn : styles.bubbleOther,
          isSending ? styles.bubbleSending : null,
        ]}
      >
        {replyPreview ? (
          <View style={[styles.replyQuote, isOwn ? styles.replyQuoteOwn : styles.replyQuoteOther]}>
            <Text
              style={[styles.replyQuoteText, isOwn ? styles.replyQuoteTextOwn : styles.replyQuoteTextOther]}
              numberOfLines={1}
            >
              {replyPreview.isMedia ? 'Прилог' : replyPreview.content || 'Порака'}
            </Text>
          </View>
        ) : null}
        {item.media_url && item.media_type ? (
            <ChatMediaContent
              mediaUrl={item.media_url}
              mediaType={item.media_type}
              mediaMeta={item.media_meta}
              isOwn={isOwn}
            />
          ) : null}
          {item.content ? (
            <Text
              style={[
                styles.text,
                isOwn ? styles.textOwn : styles.textOther,
                item.media_url ? styles.textAfterMedia : null,
              ]}
            >
              {item.content}
            </Text>
          ) : null}
          {messageUrl ? <LinkPreviewCard url={messageUrl} isOwn={isOwn} /> : null}
          {item.card ? (
            onOpenCard ? (
              <TouchableOpacity
                activeOpacity={0.8}
                onPress={() => onOpenCard(item.card)}
                onLongPress={onLongPress ? () => onLongPress(item) : undefined}
                delayLongPress={300}
                accessibilityRole="button"
                accessibilityLabel="Отвори детали за картичката"
              >
                {shareCard}
              </TouchableOpacity>
            ) : (
              shareCard
            )
          ) : null}
          <Text style={[styles.time, isOwn ? styles.timeOwn : styles.timeOther]}>
            {item.edited_at ? 'изменето · ' : ''}
            {timeOf(item.created_at)}
          </Text>
        </TouchableOpacity>
        {item.reactions && Object.keys(item.reactions).length > 0 ? (
          <View style={styles.reactionsWrap}>
            {Object.entries(item.reactions)
              .filter(([, ids]) => ids.length > 0)
              .map(([emoji, ids]) => (
                <View key={emoji} style={styles.reactionPill}>
                  <Text style={styles.reactionPillText}>
                    {emoji}
                    {ids.length > 1 ? ` ${ids.length}` : ''}
                  </Text>
                </View>
              ))}
          </View>
        ) : null}
        {isFailed ? (
          <View style={styles.failedRow}>
            <Text style={styles.failedText}>Не е испратено</Text>
            {onRetry ? (
              <TouchableOpacity
                onPress={() => onRetry(item.id)}
                hitSlop={{ top: 8, bottom: 8, left: 4, right: 4 }}
                accessibilityRole="button"
                accessibilityLabel="Обиди се повторно"
              >
                <Text style={styles.failedAction}>Обиди се повторно</Text>
              </TouchableOpacity>
            ) : null}
            {onDiscard ? (
              <TouchableOpacity
                onPress={() => onDiscard(item.id)}
                hitSlop={{ top: 8, bottom: 8, left: 4, right: 4 }}
                accessibilityRole="button"
                accessibilityLabel="Избриши"
              >
                <Text style={styles.failedAction}>Избриши</Text>
              </TouchableOpacity>
            ) : null}
          </View>
        ) : null}
        {isOwn && showReadReceipt && !isFailed ? (
          <Text style={styles.readReceipt}>Прочитано</Text>
        ) : null}
      </View>
  );

  return (
    <View>
      {showDate && (
        <View style={styles.dateWrap}>
          <View style={styles.datePill}>
            <Text style={styles.dateText}>{dateLabel(item.created_at)}</Text>
          </View>
        </View>
      )}
      {onReply && !isSending && !isFailed ? (
        <Swipeable
          renderLeftActions={renderReplyAction}
          onSwipeableOpen={(_direction, swipeable) => {
            onReply(item);
            swipeable.close();
          }}
          overshootLeft={false}
          leftThreshold={40}
          friction={2}
        >
          {rowContent}
        </Swipeable>
      ) : (
        rowContent
      )}
    </View>
  );
};

/** Rows only change when the row itself changes · id/date-flag/side/status. */
export const MessageRow = React.memo(
  MessageRowInner,
  (prev, next) =>
    prev.item.id === next.item.id &&
    prev.isOwn === next.isOwn &&
    prev.showDate === next.showDate &&
    prev.showReadReceipt === next.showReadReceipt &&
    prev.item.content === next.item.content &&
    prev.item.local_status === next.item.local_status &&
    prev.item.edited_at === next.item.edited_at &&
    prev.replyPreview?.content === next.replyPreview?.content &&
    JSON.stringify(prev.item.reactions) === JSON.stringify(next.item.reactions),
);

const makeStyles = (c: AppColors) =>
  StyleSheet.create({
    dateWrap: {
      alignItems: 'center',
      marginVertical: SPACING.md,
    },
    datePill: {
      paddingHorizontal: SPACING.md,
      paddingVertical: 4,
      borderRadius: BORDER_RADIUS.full,
      backgroundColor: c.surfaceHigh,
    },
    dateText: {
      fontFamily: FONTS.bodyMedium,
      fontSize: FONTS.sizes.xs,
      color: c.textMuted,
    },
    row: {
      marginBottom: SPACING.sm,
      paddingHorizontal: 0,
    },
    rowOwn: { alignItems: 'flex-end' },
    rowOther: { alignItems: 'flex-start' },
    bubble: {
      maxWidth: '82%',
      paddingHorizontal: SPACING.md,
      paddingVertical: SPACING.sm,
      borderRadius: 18,
    },
    bubbleOwn: {
      backgroundColor: c.primary,
      borderBottomRightRadius: 6,
    },
    cardBackingOwn: {
      backgroundColor: c.surfaceOpaque,
      borderRadius: 16,
      marginTop: SPACING.sm,
    },
    // Cancels the card's own top margin, now carried by the backing.
    cardInsetOwn: { marginTop: -SPACING.sm },
    bubbleOther: {
      backgroundColor: c.surfaceHigh,
      borderWidth: 1,
      borderColor: c.border,
      borderBottomLeftRadius: 6,
    },
    bubbleSending: {
      opacity: 0.6,
    },
    failedRow: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: SPACING.sm,
      marginTop: 4,
    },
    failedText: {
      fontFamily: FONTS.body,
      fontSize: FONTS.sizes.xs,
      color: c.error,
    },
    failedAction: {
      fontFamily: FONTS.bodyMedium,
      fontSize: FONTS.sizes.xs,
      color: c.text,
      textDecorationLine: 'underline',
    },
    readReceipt: {
      fontFamily: FONTS.body,
      fontSize: FONTS.sizes.xxs,
      color: c.textMuted,
      marginTop: 3,
    },
    reactionsWrap: {
      flexDirection: 'row',
      flexWrap: 'wrap',
      gap: 4,
      marginTop: 3,
    },
    reactionPill: {
      paddingHorizontal: 7,
      paddingVertical: 2,
      borderRadius: BORDER_RADIUS.full,
      backgroundColor: c.surfaceHigh,
      borderWidth: 1,
      borderColor: c.border,
    },
    reactionPillText: {
      fontSize: 13,
      fontVariant: ['tabular-nums'],
    },
    swipeActionWrap: {
      width: 56,
      alignItems: 'center',
      justifyContent: 'center',
    },
    swipeActionIcon: {
      width: 32,
      height: 32,
      borderRadius: 16,
      backgroundColor: c.surfaceHigh,
      alignItems: 'center',
      justifyContent: 'center',
    },
    replyQuote: {
      borderLeftWidth: 2,
      paddingLeft: 8,
      paddingVertical: 2,
      marginBottom: 4,
    },
    replyQuoteOwn: {
      borderLeftColor: c.onPrimary,
    },
    replyQuoteOther: {
      borderLeftColor: c.primary,
    },
    replyQuoteText: {
      fontFamily: FONTS.body,
      fontSize: FONTS.sizes.xs,
    },
    replyQuoteTextOwn: {
      color: c.onPrimary,
    },
    replyQuoteTextOther: {
      color: c.textMuted,
    },
    text: {
      fontFamily: FONTS.body,
      fontSize: FONTS.sizes.md,
      lineHeight: 21,
    },
    textOwn: { color: c.onPrimary },
    textOther: { color: c.text },
    textAfterMedia: { marginTop: SPACING.xs },
    time: {
      fontFamily: FONTS.body,
      fontSize: FONTS.sizes.xs,
      marginTop: 3,
      alignSelf: 'flex-end',
    },
    timeOwn: { color: c.onPrimary },
    timeOther: { color: c.textMuted },
  });

export default MessageRow;
