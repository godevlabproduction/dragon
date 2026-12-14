/**
 * ShareCardScreen · full-screen: preview a ShareCard, add optional text,
 * pick a destination (coach / group / friend DM), send.
 */

import React, { useState } from 'react';
import {
  View,
  Text,
  TextInput,
  TouchableOpacity,
  ScrollView,
  StyleSheet,
  Platform,
  ActivityIndicator,
  Alert,
} from 'react-native';
import { KeyboardAvoidingView } from '../../components/ui/KeyboardAvoidingView';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useNavigation, useRoute, RouteProp } from '@react-navigation/native';
import { ChevronLeft, Users, MessageCircle, UserRound } from 'lucide-react-native';
import { ShareCardView } from '../../components/social/ShareCardView';
import { useShare, ShareDestination } from '../../hooks/useShare';
import { useGroups } from '../../hooks/useFeed';
import { useFriends } from '../../hooks/useFriends';
import { useAuthContext } from '../../contexts/AuthContext';
import { RootStackParamList } from '../../navigation/types';
import { FONTS } from '../../utils/constants';
import { useTheme } from '../../theme/ThemeContext';
import { AmbientBackground } from '../../components/ui/Glass';
import type { AppColors } from '../../theme/palettes';

const ShareCardScreen: React.FC = () => {
  const navigation = useNavigation<any>();
  const route = useRoute<RouteProp<RootStackParamList, 'ShareCard'>>();
  const { card } = route.params;
  const { colors } = useTheme();
  const styles = React.useMemo(() => makeStyles(colors), [colors]);
  const { profile } = useAuthContext();
  const { share } = useShare();
  const { groups, loading: groupsLoading } = useGroups();
  const { friends: friendships, loading: friendsLoading } = useFriends();
  const [text, setText] = useState('');
  const [dest, setDest] = useState<ShareDestination | null>(null);
  const [sending, setSending] = useState(false);

  const handleSend = async () => {
    if (!dest) return;
    setSending(true);
    const res = await share(dest, card, text);
    if (res.success) {
      navigation.goBack();
    } else {
      setSending(false);
      Alert.alert('Грешка', res.error ?? 'Обиди се повторно.');
    }
  };

  const isSelected = (d: ShareDestination) => JSON.stringify(d) === JSON.stringify(dest);
  // Every friend, not only the ones already messaged · useShare opens the
  // conversation when there isn't one yet.
  const friends = friendships.flatMap((f) => (f.profile ? [f.profile] : []));
  const showCoach = profile != null && !profile.is_trainer;
  const hasDestinations = showCoach || groups.length > 0 || friends.length > 0;

  return (
    <View style={styles.root}>
      <AmbientBackground />
      <SafeAreaView style={styles.safe}>
      <KeyboardAvoidingView style={styles.container} behavior={Platform.OS === 'ios' ? 'padding' : 'height'}>
      <View style={styles.headerRow}>
        <TouchableOpacity onPress={() => navigation.goBack()} hitSlop={8} style={styles.backButton}>
          <ChevronLeft size={26} color={colors.text} />
        </TouchableOpacity>
        <Text style={styles.heading}>Сподели</Text>
        <View style={styles.spacer} />
      </View>

      <ScrollView style={styles.scroll} contentContainerStyle={styles.scrollContent} keyboardShouldPersistTaps="handled">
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

        {!hasDestinations ? (groupsLoading || friendsLoading) ? (
          <ActivityIndicator size="small" color={colors.primary} />
        ) : (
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
            {friends.map((friend) => (
              <DestRow
                key={friend.id}
                icon={<UserRound size={18} color={colors.primary} />}
                label={friend.full_name ?? friend.username}
                selected={isSelected({ kind: 'dm', otherUserId: friend.id })}
                onPress={() => setDest({ kind: 'dm', otherUserId: friend.id })}
              />
            ))}
          </>
        )}
      </ScrollView>

      <View style={styles.footer}>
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
      </View>
      </KeyboardAvoidingView>
      </SafeAreaView>
    </View>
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

export default ShareCardScreen;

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
  headerRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 20,
    paddingTop: 16,
    paddingBottom: 12,
  },
  backButton: {
    padding: 2,
  },
  spacer: {
    width: 32,
  },
  heading: {
    fontFamily: FONTS.headingBold,
    fontSize: FONTS.sizes.lg,
    color: c.text,
  },
  scroll: {
    flex: 1,
  },
  scrollContent: {
    paddingHorizontal: 20,
    paddingBottom: 24,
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
    backgroundColor: c.primaryTint,
    borderWidth: 1,
    borderColor: c.primaryTintBorder,
  },
  destLabel: {
    fontFamily: FONTS.bodyMedium,
    fontSize: FONTS.sizes.md,
    color: c.text,
    flexShrink: 1,
  },
  footer: {
    paddingHorizontal: 20,
    paddingTop: 10,
    paddingBottom: Platform.OS === 'ios' ? 30 : 20,
  },
  sendBtn: {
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
