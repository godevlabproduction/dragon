/**
 * MessagesScreen · the unified Пораки hub (client):
 * the trainer conversation pinned on top, friend DM threads below.
 * Opened from the AppHeader chat bubble.
 */

import React, { useCallback, useEffect, useState } from 'react';
import { View, Text, StyleSheet, FlatList, TouchableOpacity } from 'react-native';
import { useNavigation } from '@react-navigation/native';
import { BadgeCheck, MessageCircle } from 'lucide-react-native';
import { ScreenContainer, ScreenErrorBoundary } from '../../components/ui';
import Avatar from '../../components/common/Avatar';
import EmptyState from '../../components/common/EmptyState';
import { supabase } from '../../services/supabase';
import { getMainTrainerId } from '../../services/trainer';
import { useDmThreads } from '../../hooks/useDm';
import { getMutedThreadIds } from '../../hooks/useMutedThreads';
import { useAuthContext } from '../../contexts/AuthContext';
import { PublicProfile } from '../../types/social';
import { FONTS, SPACING, BORDER_RADIUS } from '../../utils/constants';
import { useTheme } from '../../theme/ThemeContext';
import type { AppColors } from '../../theme/palettes';
import { useFocusRefetch } from '../../hooks/useFocusRefetch';
import { messagePreview } from '../../utils/messagePreview';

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
      let lastMessage: string | null = null;
      let unread = 0;
      const { data: conv } = await supabase
        .from('conversations')
        .select('id, trainer_id')
        .eq('user_id', user.id)
        .maybeSingle();
      // The trainer this client already talks to, else the one they will.
      const trainerId = conv?.trainer_id ?? (await getMainTrainerId());
      const { data: trainerProfile } = trainerId
        ? await supabase.from('public_profiles').select('*').eq('id', trainerId).maybeSingle()
        : { data: null };
      if (conv) {
        const [{ data: last }, { count }, muted] = await Promise.all([
          supabase
            .from('messages')
            .select('content, image_url, media_type, card')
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
          getMutedThreadIds(),
        ]);
        lastMessage = messagePreview(last);
        // A locally muted coach thread never shows an unread badge.
        unread = muted.has(conv.id) ? 0 : count || 0;
      }
      setTrainer({ profile: trainerProfile ?? null, lastMessage, unread });
    } catch (err) {
      console.error('❌ Error fetching trainer thread:', err);
    }
  }, [user?.id]);

  useEffect(() => {
    fetchTrainerThread();
  }, [fetchTrainerThread]);

  const refreshInbox = useCallback(() => {
    refetch();
    fetchTrainerThread();
  }, [refetch, fetchTrainerThread]);
  // Refetch on every focus (not the usual 30s staleness guard) so unread
  // badges clear right after reading a thread, instead of on a delay.
  useFocusRefetch(refreshInbox, 0);

  const renderItem = React.useCallback(
    ({ item }: { item: (typeof threads)[number] }) => (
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
    ),
    [navigation, styles]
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
          <EmptyState
            iconElement={<MessageCircle size={30} color={colors.textMuted} />}
            title="Нема разговори со пријатели"
            description="Додадете пријатели и започнете разговор."
            actionLabel="Најди пријатели"
            onAction={() => navigation.navigate('Friends')}
          />
        }
        renderItem={renderItem}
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
    backgroundColor: c.primaryTint,
    borderWidth: 1,
    borderColor: c.primaryTintBorder,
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
    backgroundColor: c.primaryTint,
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
    backgroundColor: c.surface,
    borderWidth: 1,
    borderColor: c.border,
    borderRadius: BORDER_RADIUS.lg,
    paddingHorizontal: SPACING.md,
    marginBottom: SPACING.sm,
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
    color: c.textSecondary,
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
});
