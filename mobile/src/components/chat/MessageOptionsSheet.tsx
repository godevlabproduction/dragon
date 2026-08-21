/**
 * MessageOptionsSheet · long-press options for a chat bubble, shared by the
 * coach chat and friend DMs.
 *
 * A quick-reaction emoji row up top (tap to react, tap your own again to
 * remove it), then "Копирај" (copy the text), "Измени" (edit · own text
 * messages only), and "Отповикај" (unsend · deletes the row for both
 * sides, behind ConfirmSheet).
 */

import React, { useState } from 'react';
import {
  Modal,
  Text,
  TouchableOpacity,
  StyleSheet,
  Pressable,
  Clipboard,
  View,
} from 'react-native';
import { Copy, Pencil, Undo2 } from 'lucide-react-native';
import { GlassSheet } from '../ui/Glass';
import { ConfirmSheet } from '../common/ConfirmSheet';
import { useToast } from '../common/Toast';
import { isTempId } from '../../hooks/useThreadMessages';
import type { ChatLikeMessage } from './MessageRow';
import { FONTS, SPACING } from '../../utils/constants';
import { useTheme } from '../../theme/ThemeContext';
import type { AppColors } from '../../theme/palettes';

const QUICK_REACTIONS = ['❤️', '👍', '😂', '😮', '😢', '🙏'];

interface MessageOptionsSheetProps {
  /** null hides the sheet. */
  message: ChatLikeMessage | null;
  /** Whether the message was sent by the current user (enables unsend). */
  isOwn: boolean;
  /** Current user's id · highlights their active reaction, if any. */
  myUserId?: string | null;
  onClose: () => void;
  /** Delete the row from the DB; the caller also removes it locally. */
  onUnsend: (id: string) => Promise<{ success: boolean; error?: string }>;
  /** Toggle a reaction for the current user on this message. */
  onReact?: (id: string, emoji: string) => void;
  /** Start editing this message (own text messages only). */
  onEdit?: (item: ChatLikeMessage) => void;
}

export const MessageOptionsSheet: React.FC<MessageOptionsSheetProps> = ({
  message,
  isOwn,
  myUserId,
  onClose,
  onUnsend,
  onReact,
  onEdit,
}) => {
  const { colors } = useTheme();
  const styles = React.useMemo(() => makeStyles(colors), [colors]);
  const toast = useToast();
  const [confirming, setConfirming] = useState(false);
  const [busy, setBusy] = useState(false);

  const canCopy = Boolean(message?.content);
  // Unsend/edit only apply to own rows that actually exist on the server ·
  // optimistic temp/failed rows are handled by the inline retry/discard UI.
  const canUnsend = Boolean(message && isOwn && !isTempId(message.id) && !message.local_status);
  // Editing only makes sense for plain text · a media caption or a share
  // card isn't rewritable through a text field.
  const canEdit = Boolean(canUnsend && message?.content && !message?.media_url && !message?.card && onEdit);

  const myReaction = myUserId
    ? Object.entries(message?.reactions ?? {}).find(([, ids]) => ids.includes(myUserId))?.[0]
    : undefined;

  const handleReact = (emoji: string) => {
    if (!message || !onReact) return;
    onReact(message.id, emoji);
    onClose();
  };

  const handleCopy = () => {
    if (!message?.content) return;
    Clipboard.setString(message.content);
    onClose();
    toast.success('Пораката е копирана.');
  };

  const handleEdit = () => {
    if (!message || !onEdit) return;
    onEdit(message);
    onClose();
  };

  const handleUnsend = async () => {
    if (!message || busy) return;
    setBusy(true);
    const res = await onUnsend(message.id);
    setBusy(false);
    setConfirming(false);
    onClose();
    if (!res.success) toast.error('Пораката не е отповикана. Обидете се повторно.');
  };

  return (
    <>
      <Modal
        visible={message !== null && !confirming}
        animationType="fade"
        transparent
        onRequestClose={onClose}
      >
        <Pressable style={styles.overlay} onPress={onClose}>
          {/* Stop the backdrop press from closing when tapping the sheet. */}
          <Pressable onPress={() => {}}>
            <GlassSheet style={styles.sheet}>
              {onReact && (
                <View style={styles.reactionRow}>
                  {QUICK_REACTIONS.map(emoji => (
                    <TouchableOpacity
                      key={emoji}
                      style={[styles.reactionBtn, myReaction === emoji && styles.reactionBtnActive]}
                      onPress={() => handleReact(emoji)}
                      activeOpacity={0.7}
                      accessibilityRole="button"
                      accessibilityLabel={`Реагирај со ${emoji}`}
                    >
                      <Text style={styles.reactionEmoji}>{emoji}</Text>
                    </TouchableOpacity>
                  ))}
                </View>
              )}
              {canCopy && (
                <TouchableOpacity
                  style={styles.optionRow}
                  onPress={handleCopy}
                  activeOpacity={0.7}
                  accessibilityRole="button"
                  accessibilityLabel="Копирај"
                >
                  <Copy size={19} color={colors.text} />
                  <Text style={styles.optionText}>Копирај</Text>
                </TouchableOpacity>
              )}
              {canEdit && (
                <TouchableOpacity
                  style={styles.optionRow}
                  onPress={handleEdit}
                  activeOpacity={0.7}
                  accessibilityRole="button"
                  accessibilityLabel="Измени"
                >
                  <Pencil size={19} color={colors.text} />
                  <Text style={styles.optionText}>Измени</Text>
                </TouchableOpacity>
              )}
              {canUnsend && (
                <TouchableOpacity
                  style={styles.optionRow}
                  onPress={() => setConfirming(true)}
                  activeOpacity={0.7}
                  accessibilityRole="button"
                  accessibilityLabel="Отповикај"
                >
                  <Undo2 size={19} color={colors.error} />
                  <Text style={[styles.optionText, styles.optionTextDanger]}>Отповикај</Text>
                </TouchableOpacity>
              )}
              <TouchableOpacity
                style={[styles.optionRow, styles.cancelRow]}
                onPress={onClose}
                activeOpacity={0.7}
                accessibilityRole="button"
                accessibilityLabel="Откажи"
              >
                <Text style={styles.cancelText}>Откажи</Text>
              </TouchableOpacity>
            </GlassSheet>
          </Pressable>
        </Pressable>
      </Modal>

      <ConfirmSheet
        visible={confirming}
        title="Отповикај порака"
        message="Пораката ќе биде избришана и кај другата страна."
        confirmLabel="Отповикај"
        busy={busy}
        onConfirm={handleUnsend}
        onCancel={() => setConfirming(false)}
      />
    </>
  );
};

const makeStyles = (c: AppColors) =>
  StyleSheet.create({
    overlay: {
      flex: 1,
      backgroundColor: c.scrim,
      justifyContent: 'flex-end',
    },
    sheet: {
      padding: 20,
      paddingBottom: 34,
    },
    reactionRow: {
      flexDirection: 'row',
      justifyContent: 'space-between',
      paddingHorizontal: 4,
      paddingBottom: 14,
      marginBottom: SPACING.xs,
      borderBottomWidth: 1,
      borderBottomColor: c.border,
    },
    reactionBtn: {
      width: 40,
      height: 40,
      borderRadius: 20,
      alignItems: 'center',
      justifyContent: 'center',
    },
    reactionBtnActive: {
      backgroundColor: c.primaryTint,
    },
    reactionEmoji: {
      fontSize: 22,
    },
    optionRow: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 12,
      paddingVertical: 14,
      paddingHorizontal: 4,
    },
    optionText: {
      fontFamily: FONTS.bodyMedium,
      fontSize: FONTS.sizes.md,
      color: c.text,
    },
    optionTextDanger: {
      color: c.error,
    },
    cancelRow: {
      justifyContent: 'center',
      marginTop: SPACING.xs,
      borderTopWidth: 1,
      borderTopColor: c.border,
    },
    cancelText: {
      fontFamily: FONTS.body,
      fontSize: FONTS.sizes.md,
      color: c.textMuted,
    },
  });

export default MessageOptionsSheet;
