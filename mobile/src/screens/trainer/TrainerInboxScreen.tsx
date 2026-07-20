/**
 * TrainerInboxScreen
 *
 * Trainer's message center: all client conversations sorted by recency,
 * with unread badges. Tapping a thread opens the shared ChatScreen with
 * that conversation.
 */

import React, { useCallback, useState } from 'react';
import {
  View,
  Text,
  StyleSheet,
  FlatList,
  TouchableOpacity,
  RefreshControl,
} from 'react-native';
import { useNavigation, useFocusEffect } from '@react-navigation/native';
import { MessageCircle } from 'lucide-react-native';
import { supabase } from '../../services/supabase';
import { Avatar, LoadingSpinner, ErrorMessage } from '../../components/common';
import { ScreenContainer } from '../../components/ui';
import { FONTS, SPACING } from '../../utils/constants';
import { useTheme } from '../../theme/ThemeContext';
import type { AppColors } from '../../theme/palettes';

interface InboxThread {
  id: string;
  user_id: string;
  last_message_at: string | null;
  unread_count_trainer: number;
  clientName: string;
  lastMessage: string | null;
}

const formatThreadTime = (iso: string | null): string => {
  if (!iso) return '';
  const d = new Date(iso);
  const now = new Date();
  const sameDay =
    d.getFullYear() === now.getFullYear() &&
    d.getMonth() === now.getMonth() &&
    d.getDate() === now.getDate();
  if (sameDay) {
    return `${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`;
  }
  return `${d.getDate()}.${d.getMonth() + 1}`;
};

const TrainerInboxScreen: React.FC = () => {
  const navigation = useNavigation();
  const { colors } = useTheme();
  const styles = React.useMemo(() => makeStyles(colors), [colors]);
  const [threads, setThreads] = useState<InboxThread[]>([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const fetchThreads = async () => {
    try {
      setError(null);

      const { data: convs, error: convError } = await supabase
        .from('conversations')
        .select('id, user_id, last_message_at, unread_count_trainer')
        .order('last_message_at', { ascending: false, nullsFirst: false });

      if (convError) throw convError;
      if (!convs || convs.length === 0) {
        setThreads([]);
        return;
      }

      const userIds = convs.map(c => c.user_id);
      const [{ data: profiles }, { data: lastMessages }] = await Promise.all([
        supabase.from('profiles').select('id, full_name, username').in('id', userIds),
        supabase
          .from('messages')
          .select('conversation_id, content, created_at')
          .in('conversation_id', convs.map(c => c.id))
          .order('created_at', { ascending: false })
          .limit(200),
      ]);

      const nameById = new Map(
        (profiles || []).map(p => [p.id, p.full_name || p.username])
      );
      const lastByConv = new Map<string, string>();
      (lastMessages || []).forEach(m => {
        if (!lastByConv.has(m.conversation_id)) {
          lastByConv.set(m.conversation_id, m.content);
        }
      });

      setThreads(
        convs.map(c => ({
          ...c,
          clientName: nameById.get(c.user_id) || 'Клиент',
          lastMessage: lastByConv.get(c.id) || null,
        }))
      );
    } catch (err: any) {
      console.error('❌ Error fetching inbox:', err);
      setError(err.message);
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  };

  useFocusEffect(
    useCallback(() => {
      fetchThreads();
    }, [])
  );

  const openThread = async (thread: InboxThread) => {
    // Opening a thread clears the trainer's unread counter
    if (thread.unread_count_trainer > 0) {
      supabase
        .from('conversations')
        .update({ unread_count_trainer: 0 })
        .eq('id', thread.id)
        .then(() => {});
    }
    (navigation as any).navigate('Chat', {
      conversationId: thread.id,
      title: thread.clientName,
    });
  };

  if (loading) {
    return <LoadingSpinner fullScreen text="Вчитување пораки..." />;
  }

  return (
    <ScreenContainer scrollable={false} withHeader>
      {({ headerInset, onScroll, scrollEventThrottle }) => (
        <FlatList
          data={threads}
          keyExtractor={item => item.id}
          contentContainerStyle={[styles.listContent, { paddingTop: headerInset }]}
          showsVerticalScrollIndicator={false}
          onScroll={onScroll}
          scrollEventThrottle={scrollEventThrottle}
          refreshControl={
            <RefreshControl
              refreshing={refreshing}
              onRefresh={() => {
                setRefreshing(true);
                fetchThreads();
              }}
              tintColor={colors.primary}
            />
          }
          ListHeaderComponent={
            <>
              <Text style={styles.header}>Пораки</Text>
              {error && <ErrorMessage message={error} />}
            </>
          }
          ListEmptyComponent={
            <View style={styles.emptyState}>
              <MessageCircle size={32} color={colors.textMuted} />
              <Text style={styles.emptyTitle}>Нема разговори</Text>
              <Text style={styles.emptySubtitle}>
                Разговорите со клиентите ќе се појават тука.
              </Text>
            </View>
          }
          renderItem={({ item }) => (
            <TouchableOpacity
              style={styles.threadRow}
              onPress={() => openThread(item)}
              activeOpacity={0.7}
            >
              <Avatar
                initials={item.clientName
                  .split(' ')
                  .map(w => w[0])
                  .join('')
                  .slice(0, 2)
                  .toUpperCase()}
                size={48}
              />
              <View style={styles.threadInfo}>
                <Text style={styles.threadName} numberOfLines={1}>
                  {item.clientName}
                </Text>
                <Text
                  style={[
                    styles.threadPreview,
                    item.unread_count_trainer > 0 && styles.threadPreviewUnread,
                  ]}
                  numberOfLines={1}
                >
                  {item.lastMessage || 'Нема пораки'}
                </Text>
              </View>
              <View style={styles.threadMeta}>
                <Text style={styles.threadTime}>
                  {formatThreadTime(item.last_message_at)}
                </Text>
                {item.unread_count_trainer > 0 && (
                  <View style={styles.unreadBadge}>
                    <Text style={styles.unreadBadgeText}>
                      {item.unread_count_trainer}
                    </Text>
                  </View>
                )}
              </View>
            </TouchableOpacity>
          )}
          ItemSeparatorComponent={() => <View style={styles.divider} />}
        />
      )}
    </ScreenContainer>
  );
};

const makeStyles = (c: AppColors) => StyleSheet.create({
  listContent: {
    paddingHorizontal: 20,
    paddingBottom: 120,
  },
  header: {
    fontFamily: FONTS.headingBold,
    fontSize: 26,
    letterSpacing: -0.5,
    color: c.text,
    marginBottom: SPACING.md,
  },
  threadRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: SPACING.md,
    paddingVertical: SPACING.md,
  },
  threadInfo: {
    flex: 1,
    minWidth: 0,
  },
  threadName: {
    fontFamily: FONTS.heading,
    fontSize: FONTS.sizes.md,
    color: c.text,
    marginBottom: 2,
  },
  threadPreview: {
    fontFamily: FONTS.body,
    fontSize: FONTS.sizes.sm,
    color: c.textMuted,
  },
  threadPreviewUnread: {
    fontFamily: FONTS.bodyBold,
    color: c.text,
  },
  threadMeta: {
    alignItems: 'flex-end',
    gap: 6,
  },
  threadTime: {
    fontFamily: FONTS.body,
    fontSize: FONTS.sizes.xs,
    color: c.textMuted,
  },
  unreadBadge: {
    minWidth: 20,
    height: 20,
    borderRadius: 9999,
    backgroundColor: c.primary,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 6,
  },
  unreadBadgeText: {
    fontFamily: FONTS.bodyBold,
    fontSize: 11,
    color: c.onPrimary,
  },
  divider: {
    height: 1,
    backgroundColor: c.border,
  },
  emptyState: {
    alignItems: 'center',
    padding: SPACING.xl,
    gap: SPACING.sm,
    marginTop: SPACING.xl,
  },
  emptyTitle: {
    fontFamily: FONTS.heading,
    fontSize: FONTS.sizes.lg,
    color: c.text,
  },
  emptySubtitle: {
    fontFamily: FONTS.body,
    fontSize: FONTS.sizes.sm,
    color: c.textMuted,
    textAlign: 'center',
  },
});

export default TrainerInboxScreen;
