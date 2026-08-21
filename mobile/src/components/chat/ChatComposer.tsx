/**
 * ChatComposer · the ONE chat input bar (U14/U16): media attach + voice note
 * + text input + a 44pt labeled send button with unified disabled styling and
 * haptic feedback on send (U26/U30/U40).
 */

import React from 'react';
import { View, TextInput, TouchableOpacity, StyleSheet } from 'react-native';
import { Send } from 'lucide-react-native';
import { FONTS, SPACING, BORDER_RADIUS, DISABLED_OPACITY } from '../../utils/constants';
import { useTheme } from '../../theme/ThemeContext';
import type { AppColors } from '../../theme/palettes';
import { ChatMediaBar } from './ChatMediaBar';
import type { ChatMediaResult } from '../../services/chatMedia';
import { hapticImpact } from '../../utils/haptics';

interface ChatComposerProps {
  value: string;
  onChangeText: (text: string) => void;
  onSend: () => void;
  sending: boolean;
  userId?: string | null;
  onSendMedia?: (media: ChatMediaResult) => void | Promise<void>;
  placeholder?: string;
  /** Called on each keystroke (already throttled by the caller) · drives the other side's "typing" indicator. */
  onTyping?: () => void;
}

export const ChatComposer: React.FC<ChatComposerProps> = ({
  value,
  onChangeText,
  onSend,
  sending,
  userId,
  onSendMedia,
  placeholder = 'Напишете порака…',
  onTyping,
}) => {
  const { colors } = useTheme();
  const styles = React.useMemo(() => makeStyles(colors), [colors]);
  const canSend = Boolean(value.trim()) && !sending;
  // While the trainer is listening back to a not-yet-sent voice note, the
  // preview player needs the whole bar · text input/send would otherwise
  // be squeezed alongside it and imply a second, unrelated send action.
  const [voicePreviewActive, setVoicePreviewActive] = React.useState(false);

  return (
    <View style={styles.bar}>
      {userId && onSendMedia ? (
        <ChatMediaBar
          userId={userId}
          onSend={onSendMedia}
          disabled={sending}
          onPreviewActiveChange={setVoicePreviewActive}
        />
      ) : null}
      {!voicePreviewActive && (
        <>
          <TextInput
            style={styles.input}
            placeholder={placeholder}
            placeholderTextColor={colors.textMuted}
            value={value}
            onChangeText={text => {
              onChangeText(text);
              if (text.length > value.length) onTyping?.();
            }}
            multiline
            maxLength={1000}
            accessibilityLabel="Порака"
          />
          <TouchableOpacity
            style={[styles.send, !canSend && { opacity: DISABLED_OPACITY }]}
            onPress={() => {
              hapticImpact();
              onSend();
            }}
            disabled={!canSend}
            activeOpacity={0.85}
            accessibilityRole="button"
            accessibilityLabel="Испрати порака"
          >
            <Send size={18} color={colors.onPrimary} />
          </TouchableOpacity>
        </>
      )}
    </View>
  );
};

const makeStyles = (c: AppColors) =>
  StyleSheet.create({
    bar: {
      flexDirection: 'row',
      alignItems: 'flex-end',
      gap: SPACING.xs,
      paddingHorizontal: SPACING.md,
      paddingVertical: SPACING.sm,
      borderTopWidth: 1,
      borderTopColor: c.border,
    },
    input: {
      flex: 1,
      minHeight: 44,
      maxHeight: 120,
      paddingHorizontal: SPACING.md,
      paddingVertical: 11,
      borderRadius: 22,
      borderWidth: 1,
      borderColor: c.border,
      backgroundColor: c.surface,
      fontFamily: FONTS.body,
      fontSize: FONTS.sizes.md,
      color: c.text,
    },
    send: {
      width: 44,
      height: 44,
      borderRadius: BORDER_RADIUS.full,
      backgroundColor: c.primary,
      alignItems: 'center',
      justifyContent: 'center',
    },
  });

export default ChatComposer;
