/**
 * TrainerDashboardScreen
 *
 * Trainer-only "Преглед" screen: today's trained-clients count, unread
 * message total, weekly compliance, and an "needs attention" client list
 * (no completed workout in >=7 days, or none at all).
 */

import React, { useCallback, useRef, useState } from 'react';
import { View, Text, StyleSheet, TouchableOpacity, ScrollView, RefreshControl } from 'react-native';
import { useNavigation } from '@react-navigation/native';
import { StackNavigationProp } from '@react-navigation/stack';
import { ChevronRight, CheckCircle } from 'lucide-react-native';
import { format } from 'date-fns';
import { mk } from 'date-fns/locale';
import { ScreenContainer, ScreenErrorBoundary, SkeletonRows } from '../../components/ui';
import { Avatar, EmptyState, Skeleton, useToast } from '../../components/common';
import { supabase } from '../../services/supabase';
import { FONTS, SPACING } from '../../utils/constants';
import { localDateString } from '../../utils/formatters';
import { useTheme } from '../../theme/ThemeContext';
import type { AppColors } from '../../theme/palettes';
import { GymPhoto, GYM_PHOTOS } from '../../components/ui/GymPhoto';
import type { RootStackParamList } from '../../navigation/types';
import type { Profile } from '../../types/database';
import { toUserMessage } from '../../utils/errors';
import { useFocusRefetch } from '../../hooks/useFocusRefetch';

type NavigationProp = StackNavigationProp<RootStackParamList>;

const ATTENTION_DAYS_THRESHOLD = 7;
const ATTENTION_LIST_CAP = 6;

interface AttentionClient {
  client: Profile;
  lastWorkout: string | null;
  daysAgo: number | null;
}

const daysAgoLabel = (daysAgo: number | null): string => {
  if (daysAgo === null) return 'Нема тренинзи';
  if (daysAgo <= 0) return 'Последен тренинг: денес';
  if (daysAgo === 1) return 'Последен тренинг: вчера';
  return `Последен тренинг: пред ${daysAgo} дена`;
};

const getInitials = (fullName: string | null, username: string): string => {
  const source = fullName && fullName.trim().length > 0 ? fullName : username;
  return source.substring(0, 2).toUpperCase();
};

const startOfLocalDay = (d: Date): Date => {
  const copy = new Date(d);
  copy.setHours(0, 0, 0, 0);
  return copy;
};

const mondayOfThisWeek = (): Date => {
  const now = new Date();
  const dayIdx = now.getDay() === 0 ? 6 : now.getDay() - 1; // 0 = Monday
  const monday = startOfLocalDay(now);
  monday.setDate(now.getDate() - dayIdx);
  return monday;
};

const TrainerDashboardContent: React.FC = () => {
  const navigation = useNavigation<NavigationProp>();
  const toast = useToast();
  const { colors } = useTheme();
  const styles = React.useMemo(() => makeStyles(colors), [colors]);

  const [clients, setClients] = useState<Profile[]>([]);
  const [latestByClient, setLatestByClient] = useState<Record<string, string>>({});
  const [trainedTodayCount, setTrainedTodayCount] = useState(0);
  const [trainedThisWeekCount, setTrainedThisWeekCount] = useState(0);
  const [unreadTotal, setUnreadTotal] = useState(0);

  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState<string | null>(null);

  // Once there is something on screen, a failed refresh keeps it there.
  const loadedRef = useRef(false);

  const fetchData = useCallback(async (): Promise<boolean> => {
    try {
      if (!loadedRef.current) setLoading(true);
      setError(null);

      const [profilesRes, logsRes, conversationsRes] = await Promise.all([
        supabase
          .from('profiles')
          // Only the newest finished workout per client, however old it is ·
          // same source as the "Клиенти" tab, so both show the same number.
          .select('*, workout_logs(completed_at)')
          .eq('is_trainer', false)
          .not('workout_logs.completed_at', 'is', null)
          .order('created_at', { ascending: false })
          .order('completed_at', { referencedTable: 'workout_logs', ascending: false })
          .limit(1, { referencedTable: 'workout_logs' }),
        supabase
          .from('workout_logs')
          .select('user_id, started_at')
          .not('completed_at', 'is', null)
          .gte('started_at', mondayOfThisWeek().toISOString()),
        supabase.from('conversations').select('unread_count_trainer'),
      ]);

      if (profilesRes.error) throw profilesRes.error;
      if (logsRes.error) throw logsRes.error;
      if (conversationsRes.error) throw conversationsRes.error;

      const latest: Record<string, string> = {};
      const clientList = (profilesRes.data || []).map(({ workout_logs, ...client }) => {
        const completedAt = workout_logs?.[0]?.completed_at;
        if (completedAt) latest[client.id] = completedAt;
        return client as Profile;
      });

      const clientIds = new Set(clientList.map(c => c.id));
      const todayStr = localDateString();
      const todaySet = new Set<string>();
      const weekSet = new Set<string>();
      (logsRes.data || []).forEach((log: { user_id: string; started_at: string }) => {
        // The coach's own workouts don't count.
        if (!clientIds.has(log.user_id)) return;
        weekSet.add(log.user_id);
        if (localDateString(new Date(log.started_at)) === todayStr) todaySet.add(log.user_id);
      });

      setClients(clientList);
      setLatestByClient(latest);
      setTrainedTodayCount(todaySet.size);
      setTrainedThisWeekCount(weekSet.size);
      setUnreadTotal(
        (conversationsRes.data || []).reduce(
          (sum: number, c: { unread_count_trainer: number }) => sum + (c.unread_count_trainer || 0),
          0
        )
      );
      loadedRef.current = true;
      return true;
    } catch (err: any) {
      console.error('❌ Error fetching trainer dashboard:', err);
      if (!loadedRef.current) setError(toUserMessage(err));
      return false;
    } finally {
      setLoading(false);
    }
  }, []);

  // Also does the first load. Unread messages and finished workouts change
  // while the coach is on another tab.
  useFocusRefetch(fetchData, 5_000);

  const handleRefresh = async () => {
    setRefreshing(true);
    const ok = await fetchData();
    setRefreshing(false);
    if (!ok && loadedRef.current) {
      toast.error('Не успеа освежувањето. Проверете ја интернет врската.');
    }
  };

  // Derived once per data change, not on every render (P36).
  const attentionClients: AttentionClient[] = React.useMemo(() => clients
    .map(client => {
      const lastWorkout = latestByClient[client.id] || null;
      const daysAgo = lastWorkout
        ? Math.round(
            (startOfLocalDay(new Date()).getTime() - startOfLocalDay(new Date(lastWorkout)).getTime()) /
              (1000 * 60 * 60 * 24)
          )
        : null;
      return { client, lastWorkout, daysAgo };
    })
    .filter(entry => entry.daysAgo === null || entry.daysAgo >= ATTENTION_DAYS_THRESHOLD)
    .sort((a, b) => (b.daysAgo ?? Infinity) - (a.daysAgo ?? Infinity)), [clients, latestByClient]);

  const visibleAttentionClients = attentionClients.slice(0, ATTENTION_LIST_CAP);

  const handlePressClient = (client: Profile) => {
    const navigate = navigation.navigate as unknown as (routeName: string, params?: object) => void;
    navigate('TrainerClientDetail', {
      clientId: client.id,
      clientName: client.full_name || client.username,
    });
  };

  const handleSeeAll = () => {
    navigation.navigate('TrainerClients' as never);
  };

  const dateSubtitle = format(new Date(), 'EEEE, d MMMM', { locale: mk });
  const compliancePct = clients.length > 0 ? Math.round((trainedThisWeekCount / clients.length) * 100) : 0;

  // Initial load mirrors the dashboard layout with skeleton blocks.
  if (loading && !error) {
    return (
      <ScreenContainer withHeader>
        <Skeleton width={150} height={30} />
        <Skeleton width={200} height={13} style={{ marginTop: SPACING.xs, marginBottom: 20 }} />
        <View style={styles.statRow}>
          <Skeleton height={96} radius={24} style={{ flex: 1 }} />
          <Skeleton height={96} radius={24} style={{ flex: 1 }} />
        </View>
        <Skeleton height={110} radius={24} style={{ marginBottom: SPACING.lg }} />
        <Skeleton width={170} height={18} style={{ marginBottom: 12 }} />
        <SkeletonRows count={4} />
      </ScreenContainer>
    );
  }

  return (
    <ScreenContainer error={error} onRetry={() => fetchData()} scrollable={false} withHeader>
      {({ headerInset, onScroll, scrollEventThrottle }) => (
      <ScrollView
        style={styles.scroll}
        contentContainerStyle={[styles.scrollContent, { paddingTop: headerInset }]}
        onScroll={onScroll}
        scrollEventThrottle={scrollEventThrottle}
        refreshControl={<RefreshControl refreshing={refreshing} onRefresh={handleRefresh} tintColor={colors.primary} />}
        showsVerticalScrollIndicator={false}
      >
        <Text style={styles.header}>Преглед</Text>
        <Text style={styles.subtitle}>{dateSubtitle}</Text>
        <GymPhoto source={GYM_PHOTOS.reception} height={130} style={{ marginBottom: SPACING.md }} />

        <View style={styles.statRow}>
          <View style={styles.statCard}>
            <Text style={styles.statValue}>{trainedTodayCount}</Text>
            <Text style={styles.statLabel}>ДЕНЕС ТРЕНИРАА</Text>
          </View>
          <View style={styles.statCard}>
            <Text style={styles.statValue}>{unreadTotal}</Text>
            <Text style={styles.statLabel}>НЕПРОЧИТАНИ</Text>
          </View>
        </View>

        <View style={styles.weeklyCard}>
          <Text style={styles.weeklyTitle}>Неделна активност</Text>
          <Text style={styles.weeklyValue}>
            {trainedThisWeekCount}/{clients.length} клиенти тренираа оваа недела
          </Text>
          <View style={styles.progressTrack}>
            <View style={[styles.progressFill, { width: `${compliancePct}%` }]} />
          </View>
        </View>

        <View style={styles.sectionHeaderRow}>
          <Text style={styles.sectionTitle}>Потребно внимание</Text>
        </View>

        {visibleAttentionClients.length === 0 ? (
          <EmptyState
            iconElement={<CheckCircle size={48} color={colors.success} />}
            title="Сите клиенти се активни"
          />
        ) : (
          <View style={styles.list}>
            {visibleAttentionClients.map((entry, index) => (
              <View key={entry.client.id}>
                <TouchableOpacity
                  style={styles.row}
                  onPress={() => handlePressClient(entry.client)}
                  activeOpacity={0.7}
                >
                  <Avatar
                    imageUrl={entry.client.avatar_url}
                    initials={getInitials(entry.client.full_name, entry.client.username)}
                    size={44}
                  />
                  <View style={styles.rowInfo}>
                    <Text style={styles.name} numberOfLines={1}>
                      {entry.client.full_name || entry.client.username}
                    </Text>
                    <Text style={styles.subLine}>{daysAgoLabel(entry.daysAgo)}</Text>
                  </View>
                  <ChevronRight size={20} color={colors.textMuted} />
                </TouchableOpacity>
                {index < visibleAttentionClients.length - 1 && <View style={styles.divider} />}
              </View>
            ))}
          </View>
        )}

        {attentionClients.length > ATTENTION_LIST_CAP && (
          <TouchableOpacity style={styles.seeAllLink} onPress={handleSeeAll} activeOpacity={0.7}>
            <Text style={styles.seeAllText}>Види ги сите</Text>
          </TouchableOpacity>
        )}
      </ScrollView>
      )}
    </ScreenContainer>
  );
};

const TrainerDashboardScreen: React.FC = () => (
  <ScreenErrorBoundary>
    <TrainerDashboardContent />
  </ScreenErrorBoundary>
);

export default TrainerDashboardScreen;

const makeStyles = (c: AppColors) => StyleSheet.create({
  scroll: {
    flex: 1,
  },
  scrollContent: {
    paddingHorizontal: 20,
    paddingTop: SPACING.xs,
    paddingBottom: 120,
  },
  header: {
    fontFamily: FONTS.headingBold,
    fontSize: FONTS.sizes.display,
    letterSpacing: -0.5,
    color: c.text,
  },
  subtitle: {
    fontSize: FONTS.sizes.sm,
    fontFamily: FONTS.body,
    color: c.textMuted,
    marginTop: SPACING.xs,
    marginBottom: 20,
    textTransform: 'capitalize',
  },
  statRow: {
    flexDirection: 'row',
    gap: 12,
    marginBottom: SPACING.md,
  },
  statCard: {
    flex: 1,
    backgroundColor: c.surface,
    borderRadius: 24,
    borderWidth: 1,
    borderColor: c.border,
    padding: SPACING.md,
  },
  statValue: {
    fontSize: 28,
    fontFamily: FONTS.heading,
    color: c.primary,
  },
  statLabel: {
    fontSize: FONTS.sizes.xs,
    fontFamily: FONTS.bodyBold,
    color: c.textMuted,
    letterSpacing: 0.5,
    marginTop: SPACING.xs,
  },
  weeklyCard: {
    backgroundColor: c.surface,
    borderRadius: 24,
    borderWidth: 1,
    borderColor: c.border,
    padding: 20,
    marginBottom: SPACING.lg,
  },
  weeklyTitle: {
    fontSize: FONTS.sizes.lg,
    fontFamily: FONTS.heading,
    color: c.text,
    marginBottom: SPACING.sm,
  },
  weeklyValue: {
    fontSize: FONTS.sizes.sm,
    fontFamily: FONTS.body,
    color: c.textMuted,
    marginBottom: 12,
  },
  progressTrack: {
    height: 6,
    borderRadius: 3,
    backgroundColor: c.successTint,
    overflow: 'hidden',
  },
  progressFill: {
    height: '100%',
    borderRadius: 3,
    backgroundColor: c.success,
  },
  sectionHeaderRow: {
    marginBottom: 12,
  },
  sectionTitle: {
    fontSize: FONTS.sizes.lg,
    fontFamily: FONTS.heading,
    color: c.text,
  },
  list: {
    borderRadius: 12,
    backgroundColor: c.surface,
    borderWidth: 1,
    borderColor: c.border,
    overflow: 'hidden',
  },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    padding: 14,
    gap: 12,
  },
  rowInfo: {
    flex: 1,
  },
  name: {
    fontSize: FONTS.sizes.md,
    fontFamily: FONTS.heading,
    color: c.text,
    marginBottom: 2,
  },
  subLine: {
    fontSize: FONTS.sizes.sm,
    fontFamily: FONTS.body,
    color: c.textMuted,
  },
  divider: {
    height: 1,
    backgroundColor: c.border,
    marginLeft: 70,
  },
  seeAllLink: {
    alignItems: 'center',
    paddingVertical: SPACING.md,
  },
  seeAllText: {
    fontSize: FONTS.sizes.sm,
    fontFamily: FONTS.bodyBold,
    color: c.primary,
    letterSpacing: 0.5,
  },
});
