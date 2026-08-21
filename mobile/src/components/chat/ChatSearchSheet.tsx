/**
 * ChatSearchSheet · in-thread message search, shared by coach chat and
 * friend DMs. Queries the DB directly (ILIKE on content) rather than
 * filtering only the already-loaded page, so it finds matches anywhere in
 * the conversation's history, not just the recent messages currently in
 * memory. Tapping a result shows its date; it does not jump the main list
 * to that message (would need pagination-aware scrollToIndex plumbing).
 */

import React, { useEffect, useState } from 'react';
import { Modal, View, Text, TextInput, TouchableOpacity, FlatList, StyleSheet } from 'react-native';
import { format } from 'date-fns';
import { mk } from 'date-fns/locale';
import { Search, X } from 'lucide-react-native';
import { supabase } from '../../services/supabase';
import { FONTS, SPACING, BORDER_RADIUS } from '../../utils/constants';
import { useTheme } from '../../theme/ThemeContext';
import type { AppColors } from '../../theme/palettes';

interface SearchResult {
  id: string;
  content: string;
  created_at: string;
  sender_id: string;
}

interface ChatSearchSheetProps {
  visible: boolean;
  onClose: () => void;
  table: 'messages' | 'dm_messages';
  conversationId: string | null;
  myUserId?: string | null;
}

export const ChatSearchSheet: React.FC<ChatSearchSheetProps> = ({
  visible,
  onClose,
  table,
  conversationId,
  myUserId,
}) => {
  const { colors } = useTheme();
  const styles = React.useMemo(() => makeStyles(colors), [colors]);
  const [query, setQuery] = useState('');
  const [results, setResults] = useState<SearchResult[]>([]);
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    if (!visible) {
      setQuery('');
      setResults([]);
    }
  }, [visible]);

  useEffect(() => {
    const trimmed = query.trim();
    if (!conversationId || trimmed.length < 2) {
      setResults([]);
      return;
    }
    let cancelled = false;
    setLoading(true);
    const id = setTimeout(() => {
      supabase
        .from(table)
        .select('id, content, created_at, sender_id')
        .eq('conversation_id', conversationId)
        .ilike('content', `%${trimmed}%`)
        .order('created_at', { ascending: false })
        .limit(50)
        .then(({ data, error }) => {
          if (cancelled) return;
          setLoading(false);
          if (error) {
            console.error('❌ Error searching messages:', error);
            setResults([]);
            return;
          }
          setResults((data as SearchResult[]) || []);
        });
    }, 250);
    return () => {
      cancelled = true;
      clearTimeout(id);
    };
  }, [query, conversationId, table]);

  return (
    <Modal visible={visible} animationType="slide" onRequestClose={onClose}>
      <View style={styles.root}>
        <View style={styles.header}>
          <View style={styles.inputWrap}>
            <Search size={17} color={colors.textMuted} />
            <TextInput
              style={styles.input}
              placeholder="Пребарај пораки..."
              placeholderTextColor={colors.textMuted}
              value={query}
              onChangeText={setQuery}
              autoFocus
              returnKeyType="search"
            />
          </View>
          <TouchableOpacity onPress={onClose} hitSlop={8} accessibilityRole="button" accessibilityLabel="Затвори">
            <X size={22} color={colors.text} />
          </TouchableOpacity>
        </View>

        <FlatList
          data={results}
          keyExtractor={r => r.id}
          keyboardShouldPersistTaps="handled"
          contentContainerStyle={styles.listContent}
          ListEmptyComponent={
            query.trim().length >= 2 && !loading ? (
              <Text style={styles.emptyText}>Нема резултати.</Text>
            ) : null
          }
          renderItem={({ item }) => (
            <View style={styles.resultRow}>
              <Text style={styles.resultMeta}>
                {item.sender_id === myUserId ? 'Вие' : 'Другата страна'} ·{' '}
                {format(new Date(item.created_at), 'd MMM yyyy, HH:mm', { locale: mk })}
              </Text>
              <Text style={styles.resultText} numberOfLines={2}>
                {item.content}
              </Text>
            </View>
          )}
        />
      </View>
    </Modal>
  );
};

const makeStyles = (c: AppColors) =>
  StyleSheet.create({
    root: {
      flex: 1,
      backgroundColor: c.background,
      paddingTop: 54,
    },
    header: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: SPACING.sm,
      paddingHorizontal: SPACING.md,
      paddingBottom: SPACING.sm,
    },
    inputWrap: {
      flex: 1,
      flexDirection: 'row',
      alignItems: 'center',
      gap: 8,
      backgroundColor: c.surface,
      borderWidth: 1,
      borderColor: c.border,
      borderRadius: BORDER_RADIUS.full,
      paddingHorizontal: 14,
      height: 42,
    },
    input: {
      flex: 1,
      fontFamily: FONTS.body,
      fontSize: FONTS.sizes.md,
      color: c.text,
    },
    listContent: {
      paddingHorizontal: SPACING.md,
      paddingBottom: 40,
    },
    emptyText: {
      fontFamily: FONTS.body,
      fontSize: FONTS.sizes.sm,
      color: c.textMuted,
      textAlign: 'center',
      marginTop: 40,
    },
    resultRow: {
      paddingVertical: 12,
      borderBottomWidth: 1,
      borderBottomColor: c.border,
    },
    resultMeta: {
      fontFamily: FONTS.bodyMedium,
      fontSize: FONTS.sizes.xxs,
      color: c.textMuted,
      marginBottom: 3,
    },
    resultText: {
      fontFamily: FONTS.body,
      fontSize: FONTS.sizes.sm,
      color: c.text,
    },
  });

export default ChatSearchSheet;
