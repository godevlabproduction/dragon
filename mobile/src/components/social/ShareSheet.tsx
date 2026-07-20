/**
 * ShareSheet — bottom-sheet modal: preview a ShareCard, add optional text,
 * pick a destination (coach / group / friend DM), send.
 * Follows the same Modal + KeyboardAvoidingView + GlassSheet pattern as
 * PostComposer.tsx (no separate backdrop Pressable — dismiss via the X
 * button or the hardware back button).
 */

import React, { useState } from 'react';
import {
  Modal,
  View,
  Text,
  TextInput,
  TouchableOpacity,
  ScrollView,
  StyleSheet,
  Platform,
  KeyboardAvoidingView,
  ActivityIndicator,
  Alert,
} from 'react-native';
import { Users, MessageCircle, UserRound, X } from 'lucide-react-native';
import { GlassSheet } from '../ui/Glass';
import { ShareCardView } from './ShareCardView';
import { ShareCard } from '../../types/cards';
import { PublicProfile } from '../../types/social';
import { useShare, ShareDestination } from '../../hooks/useShare';
import { useGroups } from '../../hooks/useFeed';
import { useDmThreads } from '../../hooks/useDm';
import { useAuthContext } from '../../contexts/AuthContext';
import { FONTS } from '../../utils/constants';
import { useTheme } from '../../theme/ThemeContext';
import type { AppColors } from '../../theme/palettes';

interface Props {
  visible: boolean;
  card: ShareCard | null;
  onClose: () => void;
}

export const ShareSheet: React.FC<Props> = ({ visible, card, onClose }) => {
  const { colors } = useTheme();
  const styles = React.useMemo(() => makeStyles(colors), [colors]);
  const { profile } = useAuthContext();
  const { share } = useShare();
  const { groups } = useGroups();
  const { threads } = useDmThreads();
  const [text, setText] = useState('');
  const [dest, setDest] = useState<ShareDestination | null>(null);
  const [sending, setSending] = useState(false);

  const reset = () => {
    setText('');
    setDest(null);
    setSending(false);
  };

  const handleClose = () => {
    reset();
    onClose();
  };

  const handleSend = async () => {
    if (!card || !dest) return;
    setSending(true);
    const res = await share(dest, card, text);
    if (res.success) {
      reset();
      onClose();
    } else {
      setSending(false);
      Alert.alert('Грешка', res.error ?? 'Обиди се повторно.');
    }
  };

  if (!card) return null;

  const isSelected = (d: ShareDestination) => JSON.stringify(d) === JSON.stringify(dest);
  const friends = threads.filter(
    (t): t is typeof t & { other: PublicProfile } => t.other !== undefined
  );
  const showCoach = profile != null && !profile.is_trainer;
  const hasDestinations = showCoach || groups.length > 0 || friends.length > 0;

  return (
    <Modal visible={visible} animationType="slide" transparent onRequestClose={handleClose}>
      <KeyboardAvoidingView style={styles.overlay} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
        <GlassSheet style={styles.sheet}>
          <View style={styles.headerRow}>
            <Text style={styles.heading}>Сподели</Text>
            <TouchableOpacity onPress={handleClose} hitSlop={10}>
              <X size={22} color={colors.textMuted} />
            </TouchableOpacity>
          </View>

          <ScrollView style={styles.scroll} keyboardShouldPersistTaps="handled">
            <ShareCardView card={card} />

            <TextInput
              style={styles.input}
              placeholder="Додади текст…"
              placeholderTextColor={colors.textMuted}
              value={text}
              onChangeText={setText}
              multiline
              maxLength={500}
            />

            <Text style={styles.section}>Испрати до</Text>

            {!hasDestinations ? (
              <Text style={styles.emptyText}>
                Нема достапни примачи. Придружете се на група или додадете пријател за да споделите.
              </Text>
            ) : (
              <>
                {showCoach && (
                  <DestRow
                    icon={<MessageCircle size={18} color={colors.primary} />}
                    label="Тренер"
                    selected={isSelected({ kind: 'coach' })}
                    onPress={() => setDest({ kind: 'coach' })}
                  />
                )}
                {groups.map((g) => (
                  <DestRow
                    key={g.id}
                    icon={<Users size={18} color={colors.primary} />}
                    label={g.name}
                    selected={isSelected({ kind: 'group', groupId: g.id })}
                    onPress={() => setDest({ kind: 'group', groupId: g.id })}
                  />
                ))}
                {friends.map((t) => (
                  <DestRow
                    key={t.other.id}
                    icon={<UserRound size={18} color={colors.primary} />}
                    label={t.other.full_name ?? t.other.username}
                    selected={isSelected({ kind: 'dm', otherUserId: t.other.id })}
                    onPress={() => setDest({ kind: 'dm', otherUserId: t.other.id })}
                  />
                ))}
              </>
            )}
          </ScrollView>

          <TouchableOpacity
            style={[styles.sendBtn, (!dest || sending) && styles.sendBtnDisabled]}
            disabled={!dest || sending}
            onPress={handleSend}
            activeOpacity={0.85}
          >
            {sending ? (
              <ActivityIndicator size="small" color={colors.onPrimary} />
            ) : (
              <Text style={styles.sendText}>Сподели</Text>
            )}
          </TouchableOpacity>
        </GlassSheet>
      </KeyboardAvoidingView>
    </Modal>
  );
};

const DestRow: React.FC<{ icon: React.ReactNode; label: string; selected: boolean; onPress: () => void }> = ({
  icon,
  label,
  selected,
  onPress,
}) => {
  const { colors } = useTheme();
  const styles = React.useMemo(() => makeStyles(colors), [colors]);
  return (
    <TouchableOpacity style={[styles.destRow, selected && styles.destRowActive]} onPress={onPress} activeOpacity={0.8}>
      {icon}
      <Text style={styles.destLabel} numberOfLines={1}>
        {label}
      </Text>
    </TouchableOpacity>
  );
};

const makeStyles = (c: AppColors) => StyleSheet.create({
  overlay: {
    flex: 1,
    backgroundColor: 'rgba(0,0,0,0.6)',
    justifyContent: 'flex-end',
  },
  sheet: {
    padding: 20,
    paddingBottom: 34,
    maxHeight: '85%',
  },
  headerRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 4,
  },
  heading: {
    fontFamily: FONTS.headingBold,
    fontSize: FONTS.sizes.lg,
    color: c.text,
  },
  scroll: {
    marginTop: 4,
  },
  input: {
    fontFamily: FONTS.body,
    fontSize: FONTS.sizes.md,
    color: c.text,
    backgroundColor: c.surface,
    borderWidth: 1,
    borderColor: c.border,
    borderRadius: 12,
    padding: 12,
    marginTop: 14,
    minHeight: 44,
    textAlignVertical: 'top',
  },
  section: {
    fontFamily: FONTS.bodyMedium,
    fontSize: 12,
    color: c.textMuted,
    textTransform: 'uppercase',
    letterSpacing: 0.5,
    marginTop: 18,
    marginBottom: 8,
  },
  emptyText: {
    fontFamily: FONTS.body,
    fontSize: FONTS.sizes.sm,
    color: c.textMuted,
    lineHeight: 20,
  },
  destRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    padding: 12,
    borderRadius: 12,
    marginBottom: 6,
    backgroundColor: c.surface,
  },
  destRowActive: {
    backgroundColor: 'rgba(56,189,248,0.16)',
    borderWidth: 1,
    borderColor: 'rgba(56,189,248,0.4)',
  },
  destLabel: {
    fontFamily: FONTS.bodyMedium,
    fontSize: FONTS.sizes.md,
    color: c.text,
    flexShrink: 1,
  },
  sendBtn: {
    marginTop: 14,
    backgroundColor: c.primary,
    borderRadius: 999,
    paddingVertical: 14,
    alignItems: 'center',
  },
  sendBtnDisabled: {
    opacity: 0.4,
  },
  sendText: {
    fontFamily: FONTS.bodySemiBold,
    fontSize: FONTS.sizes.md,
    color: c.onPrimary,
  },
});
