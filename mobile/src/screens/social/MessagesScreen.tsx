/**
 * MessagesScreen — the unified Пораки hub (client):
 * the trainer conversation pinned on top, friend DM threads below.
 * Opened from the AppHeader chat bubble.
 */

import React, { useCallback, useEffect, useState } from 'react';
import { View, Text, StyleSheet, FlatList, TouchableOpacity } from 'react-native';
import { useNavigation, useFocusEffect } from '@react-navigation/native';
import { BadgeCheck, MessageCircle, UserPlus } from 'lucide-react-native';
import { ScreenContainer, ScreenErrorBoundary } from '../../components/ui';
import Avatar from '../../components/common/Avatar';
import { supabase } from '../../services/supabase';
import { useDmThreads } from '../../hooks/useDm';
import { useAuthContext } from '../../contexts/AuthContext';
import { PublicProfile } from '../../types/social';
import { FONTS } from '../../utils/constants';
import { useTheme } from '../../theme/ThemeContext';
import type { AppColors } from '../../theme/palettes';

interface TrainerThread {
  profile: PublicProfile | null;
  lastMessage: string | null;
  unread: number;
}

const displayName = (p?: PublicProfile | null) => p?.full_name || p?.username || 'Корисник';
const initialsOf = (p?: PublicProfile | null) =>
  displayName(p)
    .split(' ')
    .map(w => w[0])
    .join('')
    .slice(0, 2)
    .toUpperCase();

const MessagesContent: React.FC = () => {
  const navigation = useNavigation<any>();
  const { user } = useAuthContext();
  const { threads, loading, refetch } = useDmThreads();
  const [trainer, setTrainer] = useState<TrainerThread | null>(null);
  const { colors } = useTheme();
  const styles = React.useMemo(() => makeStyles(colors), [colors]);

  const fetchTrainerThread = useCallback(async () => {
    if (!user) return;
    try {
      const { data: trainerProfile } = await supabase
        .from('public_profiles')
        .select('*')
        .eq('is_trainer', true)
        .limit(1)
        .maybeSingle();

      let lastMessage: string | null = null;
      let unread = 0;
      const { data: conv } = await supabase
        .from('conversations')
        .select('id')
        .eq('user_id', user.id)
        .maybeSingle();
      if (conv) {
        const [{ data: last }, { count }] = await Promise.all([
          supabase
            .from('messages')
            .select('content')
            .eq('conversation_id', conv.id)
            .order('created_at', { ascending: false })
            .limit(1)
            .maybeSingle(),
          supabase
            .from('messages')
            .select('id', { count: 'exact', head: true })
            .eq('conversation_id', conv.id)
            .eq('recipient_id', user.id)
            .is('read_at', null),
        ]);
        lastMessage = last?.content ?? null;
        unread = count || 0;
      }
      setTrainer({ profile: trainerProfile ?? null, lastMessage, unread });
    } catch (err) {
      console.error('❌ Error fetching trainer thread:', err);
    }
  }, [user?.id]);

  useEffect(() => {
    fetchTrainerThread();
  }, [fetchTrainerThread]);

  useFocusEffect(
    useCallback(() => {
      refetch();
      fetchTrainerThread();
    }, [refetch, fetchTrainerThread])
  );

  return (
    <ScreenContainer loading={loading && !trainer} scrollable={false} hasDock={false} stackTitle="Пораки">
      <FlatList
        data={threads}
        keyExtractor={item => item.id}
        showsVerticalScrollIndicator={false}
        contentContainerStyle={styles.listContent}
        ListHeaderComponent={
          <>
            {trainer?.profile && (
              <TouchableOpacity
                style={styles.trainerRow}
                activeOpacity={0.8}
                onPress={() => navigation.navigate('Chat')}
              >
                <Avatar
                  imageUrl={trainer.profile.avatar_url}
                  initials={initialsOf(trainer.profile)}
                  size={48}
                />
                <View style={styles.rowText}>
                  <View style={styles.trainerNameRow}>
                    <Text style={styles.rowName} numberOfLines={1}>
                      {displayName(trainer.profile)}
                    </Text>
                    <BadgeCheck size={15} color={colors.primary} />
                    <View style={styles.trainerTag}>
                      <Text style={styles.trainerTagText}>ТРЕНЕР</Text>
                    </View>
                  </View>
                  <Text style={styles.rowSub} numberOfLines={1}>
                    {trainer.lastMessage || 'Поставете прашање или споделете напредок'}
                  </Text>
                </View>
                {trainer.unread > 0 && (
                  <View style={styles.unreadBadge}>
                    <Text style={styles.unreadText}>{trainer.unread}</Text>
                  </View>
                )}
              </TouchableOpacity>
            )}
            {threads.length > 0 && <Text style={styles.sectionLabel}>ПРИЈАТЕЛИ</Text>}
          </>
        }
        ListEmptyComponent={
          <View style={styles.empty}>
            <MessageCircle size={28} color={colors.textMuted} />
            <Text style={styles.emptyTitle}>Нема разговори со пријатели</Text>
            <Text style={styles.emptySubtitle}>
              Додадете пријатели и започнете разговор.
            </Text>
            <TouchableOpacity
              style={styles.findFriendsButton}
              onPress={() => navigation.navigate('Friends')}
              activeOpacity={0.85}
            >
              <UserPlus size={16} color={colors.primaryLight} />
              <Text style={styles.findFriendsText}>Најди пријатели</Text>
            </TouchableOpacity>
          </View>
        }
        renderItem={({ item }) => (
          <TouchableOpacity
            style={styles.row}
            activeOpacity={0.75}
            onPress={() =>
              navigation.navigate('DmChat', {
                otherUserId: item.other?.id,
                otherName: displayName(item.other),
              })
            }
          >
            <Avatar imageUrl={item.other?.avatar_url} initials={initialsOf(item.other)} size={48} />
            <View style={styles.rowText}>
              <Text style={styles.rowName} numberOfLines={1}>
                {displayName(item.other)}
              </Text>
              <Text style={styles.rowSub} numberOfLines={1}>
                {item.last_message || 'Нов разговор'}
              </Text>
            </View>
            {(item.unread_count || 0) > 0 && (
              <View style={styles.unreadBadge}>
                <Text style={styles.unreadText}>{item.unread_count}</Text>
              </View>
            )}
          </TouchableOpacity>
        )}
      />
    </ScreenContainer>
  );
};

const MessagesScreen: React.FC = () => (
  <ScreenErrorBoundary>
    <MessagesContent />
  </ScreenErrorBoundary>
);

export default MessagesScreen;

const makeStyles = (c: AppColors) => StyleSheet.create({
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
    paddingBottom: 40,
    flexGrow: 1,
  },
  trainerRow: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: 'rgba(56,189,248,0.10)',
    borderWidth: 1,
    borderColor: 'rgba(56,189,248,0.30)',
    borderRadius: 20,
    padding: 12,
    marginBottom: 14,
  },
  trainerNameRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
  },
  trainerTag: {
    backgroundColor: 'rgba(56,189,248,0.18)',
    borderRadius: 999,
    paddingHorizontal: 7,
    paddingVertical: 2,
  },
  trainerTagText: {
    fontFamily: FONTS.bodyBold,
    fontSize: 9,
    letterSpacing: 0.8,
    color: c.primaryLight,
  },
  sectionLabel: {
    fontFamily: FONTS.bodyBold,
    fontSize: FONTS.sizes.xs,
    letterSpacing: 1,
    color: c.textMuted,
    marginBottom: 6,
  },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingVertical: 10,
  },
  rowText: {
    flex: 1,
    minWidth: 0,
    marginLeft: 12,
  },
  rowName: {
    fontFamily: FONTS.bodySemiBold,
    fontSize: FONTS.sizes.md,
    color: c.text,
    flexShrink: 1,
  },
  rowSub: {
    fontFamily: FONTS.body,
    fontSize: FONTS.sizes.sm,
    color: c.textMuted,
    marginTop: 1,
  },
  unreadBadge: {
    minWidth: 20,
    height: 20,
    borderRadius: 10,
    backgroundColor: c.primary,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 5,
  },
  unreadText: {
    fontFamily: FONTS.bodyBold,
    fontSize: 11,
    color: c.onPrimary,
  },
  empty: {
    alignItems: 'center',
    paddingVertical: 40,
    paddingHorizontal: 30,
  },
  emptyTitle: {
    fontFamily: FONTS.heading,
    fontSize: FONTS.sizes.lg,
    color: c.text,
    marginTop: 12,
  },
  emptySubtitle: {
    fontFamily: FONTS.body,
    fontSize: FONTS.sizes.sm,
    color: c.textMuted,
    textAlign: 'center',
    marginTop: 6,
    lineHeight: 20,
  },
  findFriendsButton: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    marginTop: 16,
    paddingHorizontal: 16,
    paddingVertical: 10,
    borderRadius: 999,
    backgroundColor: 'rgba(56,189,248,0.12)',
    borderWidth: 1,
    borderColor: 'rgba(56,189,248,0.30)',
  },
  findFriendsText: {
    fontFamily: FONTS.bodyMedium,
    fontSize: FONTS.sizes.sm,
    color: c.primaryLight,
  },
});
