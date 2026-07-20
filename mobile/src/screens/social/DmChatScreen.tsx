/**
 * DmChatScreen — 1-on-1 chat with a friend (realtime).
 */

import React, { useRef, useState } from 'react';
import {
  View,
  Text,
  StyleSheet,
  FlatList,
  TextInput,
  TouchableOpacity,
  KeyboardAvoidingView,
  Platform,
} from 'react-native';
import { useNavigation, useRoute, RouteProp } from '@react-navigation/native';
import { ArrowLeft, Send } from 'lucide-react-native';
import { ScreenContainer, ScreenErrorBoundary } from '../../components/ui';
import { useDmChat } from '../../hooks/useDm';
import { useAuthContext } from '../../contexts/AuthContext';
import { RootStackParamList } from '../../navigation/types';
import { FONTS } from '../../utils/constants';
import { useTheme } from '../../theme/ThemeContext';
import type { AppColors } from '../../theme/palettes';
import { ShareCardView } from '../../components/social/ShareCardView';

const formatTime = (iso: string) => {
  const d = new Date(iso);
  return `${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`;
};

const DmChatContent: React.FC = () => {
  const navigation = useNavigation<any>();
  const route = useRoute<RouteProp<RootStackParamList, 'DmChat'>>();
  const { otherUserId, otherName } = route.params;
  const { user } = useAuthContext();
  const { messages, loading, error, sendMessage } = useDmChat(otherUserId);
  const [text, setText] = useState('');
  const [sending, setSending] = useState(false);
  const listRef = useRef<FlatList>(null);
  const { colors } = useTheme();
  const styles = React.useMemo(() => makeStyles(colors), [colors]);

  const handleSend = async () => {
    if (!text.trim() || sending) return;
    setSending(true);
    const result = await sendMessage(text);
    setSending(false);
    if (result.success) {
      setText('');
      setTimeout(() => listRef.current?.scrollToEnd({ animated: true }), 100);
    }
  };

  return (
    <ScreenContainer loading={loading} error={error} scrollable={false} hasDock={false}>
      <KeyboardAvoidingView
        style={styles.flex}
        behavior={Platform.OS === 'ios' ? 'padding' : undefined}
        keyboardVerticalOffset={10}
      >
        <View style={styles.headerRow}>
          <TouchableOpacity onPress={() => navigation.goBack()} hitSlop={8} style={styles.backButton}>
            <ArrowLeft size={22} color={colors.text} />
          </TouchableOpacity>
          <TouchableOpacity
            onPress={() => navigation.navigate('MiniProfile', { userId: otherUserId })}
            activeOpacity={0.7}
          >
            <Text style={styles.header}>{otherName}</Text>
          </TouchableOpacity>
        </View>

        <FlatList
          ref={listRef}
          data={messages}
          keyExtractor={item => item.id}
          showsVerticalScrollIndicator={false}
          contentContainerStyle={styles.listContent}
          onContentSizeChange={() => listRef.current?.scrollToEnd({ animated: false })}
          ListEmptyComponent={
            <View style={styles.empty}>
              <Text style={styles.emptyText}>Испрати ја првата порака.</Text>
            </View>
          }
          renderItem={({ item }) => {
            const own = item.sender_id === user?.id;
            return (
              <View style={[styles.bubbleRow, own && styles.bubbleRowOwn]}>
                <View style={[styles.bubble, own ? styles.bubbleOwn : styles.bubbleOther]}>
                  {item.content ? (
                    <Text style={[styles.bubbleText, own && styles.bubbleTextOwn]}>
                      {item.content}
                    </Text>
                  ) : null}
                  {item.card ? <ShareCardView card={item.card} /> : null}
                  <Text style={[styles.bubbleTime, own && styles.bubbleTimeOwn]}>
                    {formatTime(item.created_at)}
                  </Text>
                </View>
              </View>
            );
          }}
        />

        <View style={styles.inputRow}>
          <TextInput
            style={styles.input}
            placeholder="Порака..."
            placeholderTextColor={colors.textMuted}
            value={text}
            onChangeText={setText}
            multiline
            maxLength={1000}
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
  header: {
    fontFamily: FONTS.heading,
    fontSize: FONTS.sizes.xl,
    color: c.text,
  },
  listContent: {
    paddingHorizontal: 20,
    paddingBottom: 12,
    flexGrow: 1,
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
  bubbleRow: {
    flexDirection: 'row',
    marginBottom: 8,
  },
  bubbleRowOwn: {
    justifyContent: 'flex-end',
  },
  bubble: {
    maxWidth: '78%',
    borderRadius: 18,
    paddingHorizontal: 14,
    paddingVertical: 9,
  },
  bubbleOther: {
    backgroundColor: c.surfaceHigh,
    borderTopLeftRadius: 4,
  },
  bubbleOwn: {
    backgroundColor: c.primary,
    borderBottomRightRadius: 4,
  },
  bubbleText: {
    fontFamily: FONTS.body,
    fontSize: FONTS.sizes.md,
    lineHeight: 20,
    color: c.text,
  },
  bubbleTextOwn: {
    color: c.onPrimary,
  },
  bubbleTime: {
    fontFamily: FONTS.body,
    fontSize: 10,
    color: c.textMuted,
    alignSelf: 'flex-end',
    marginTop: 3,
  },
  bubbleTimeOwn: {
    color: c.onPrimary,
    opacity: 0.7,
  },
  inputRow: {
    flexDirection: 'row',
    alignItems: 'flex-end',
    paddingHorizontal: 20,
    paddingTop: 10,
    paddingBottom: 24,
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
