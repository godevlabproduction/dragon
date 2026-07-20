/**
 * TrainerClientsScreen
 *
 * Trainer-only screen: list of all clients (non-trainer profiles) with
 * subscription status and last-workout summary. Tapping a row opens
 * TrainerClientDetailScreen for that client.
 */

import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { View, Text, StyleSheet, TouchableOpacity } from 'react-native';
import { useNavigation } from '@react-navigation/native';
import { StackNavigationProp } from '@react-navigation/stack';
import { ChevronRight, Users } from 'lucide-react-native';
import { ScreenContainer, ScreenErrorBoundary, SearchBar } from '../../components/ui';
import { Avatar, EmptyState } from '../../components/common';
import { supabase } from '../../services/supabase';
import { FONTS, SPACING } from '../../utils/constants';
import { useTheme } from '../../theme/ThemeContext';
import type { AppColors } from '../../theme/palettes';
import type { RootStackParamList } from '../../navigation/types';
import type { Profile } from '../../types/database';

type NavigationProp = StackNavigationProp<RootStackParamList>;

const daysSince = (isoDate: string): number => {
  const then = new Date(isoDate);
  const now = new Date();
  const diffMs = now.setHours(0, 0, 0, 0) - new Date(then).setHours(0, 0, 0, 0);
  return Math.round(diffMs / (1000 * 60 * 60 * 24));
};

const daysAgoLabel = (isoDate: string): string => {
  const days = daysSince(isoDate);

  if (days <= 0) return 'Последен тренинг: денес';
  if (days === 1) return 'Последен тренинг: вчера';
  return `Последен тренинг: пред ${days} дена`;
};

const attentionDotColor = (isoDate: string | undefined, c: AppColors): string => {
  if (!isoDate) return c.error;
  const days = daysSince(isoDate);
  if (days <= 3) return c.success;
  if (days <= 7) return c.textMuted;
  return c.error;
};

const getInitials = (fullName: string | null, username: string): string => {
  const source = fullName && fullName.trim().length > 0 ? fullName : username;
  return source.substring(0, 2).toUpperCase();
};

const TrainerClientsContent: React.FC = () => {
  const navigation = useNavigation<NavigationProp>();
  const { colors } = useTheme();
  const styles = React.useMemo(() => makeStyles(colors), [colors]);
  const [clients, setClients] = useState<Profile[]>([]);
  const [lastWorkoutByClient, setLastWorkoutByClient] = useState<Record<string, string>>({});
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [query, setQuery] = useState('');

  const fetchClients = useCallback(async () => {
    try {
      setLoading(true);
      setError(null);

      const { data: profiles, error: profilesError } = await supabase
        .from('profiles')
        .select('*')
        .eq('is_trainer', false)
        .order('created_at', { ascending: false });

      if (profilesError) throw profilesError;

      const clientList = profiles || [];
      setClients(clientList);

      if (clientList.length > 0) {
        const userIds = clientList.map(c => c.id);
        const { data: logs, error: logsError } = await supabase
          .from('workout_logs')
          .select('user_id, completed_at')
          .in('user_id', userIds)
          .not('completed_at', 'is', null)
          .order('completed_at', { ascending: false });

        if (logsError) throw logsError;

        const latestByUser: Record<string, string> = {};
        (logs || []).forEach((log: { user_id: string; completed_at: string | null }) => {
          if (!log.completed_at) return;
          if (!latestByUser[log.user_id]) {
            latestByUser[log.user_id] = log.completed_at;
          }
        });
        setLastWorkoutByClient(latestByUser);
      } else {
        setLastWorkoutByClient({});
      }
    } catch (err: any) {
      console.error('❌ Error fetching clients:', err);
      setError(err.message);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    fetchClients();
  }, [fetchClients]);

  const visibleClients = useMemo(() => {
    const normalizedQuery = query.trim().toLowerCase();
    const filtered = normalizedQuery
      ? clients.filter(client => {
          const name = (client.full_name || '').toLowerCase();
          const username = (client.username || '').toLowerCase();
          return name.includes(normalizedQuery) || username.includes(normalizedQuery);
        })
      : clients;

    const needsAttention = (client: Profile): boolean => {
      const lastWorkout = lastWorkoutByClient[client.id];
      return !lastWorkout || daysSince(lastWorkout) >= 4;
    };

    return [...filtered].sort((a, b) => {
      const aAttention = needsAttention(a);
      const bAttention = needsAttention(b);
      if (aAttention !== bAttention) return aAttention ? -1 : 1;

      const aLast = lastWorkoutByClient[a.id];
      const bLast = lastWorkoutByClient[b.id];
      if (!aLast && !bLast) return 0;
      if (!aLast) return 1;
      if (!bLast) return -1;
      return new Date(bLast).getTime() - new Date(aLast).getTime();
    });
  }, [clients, lastWorkoutByClient, query]);

  const handlePressClient = (client: Profile) => {
    const navigate = navigation.navigate as unknown as (routeName: string, params?: object) => void;
    navigate('TrainerClientDetail', {
      clientId: client.id,
      clientName: client.full_name || client.username,
    });
  };

  return (
    <ScreenContainer loading={loading} error={error} onRetry={fetchClients} withHeader>
      <Text style={styles.header}>Мои клиенти</Text>

      {clients.length > 0 && (
        <SearchBar
          placeholder="Пребарај клиент..."
          value={query}
          onChangeText={setQuery}
        />
      )}

      {clients.length === 0 ? (
        <EmptyState
          iconElement={<Users size={48} color={colors.textMuted} />}
          title="Нема клиенти"
          description="Кога ќе имате клиенти тие ќе се појават овде."
        />
      ) : visibleClients.length === 0 ? (
        <EmptyState
          iconElement={<Users size={48} color={colors.textMuted} />}
          title="Нема резултати"
          description="Обидете се со друг збор за пребарување."
        />
      ) : (
        <View style={styles.list}>
          {visibleClients.map((client, index) => {
            const isPremium = client.subscription_tier === 'premium';
            const lastWorkout = lastWorkoutByClient[client.id];

            return (
              <View key={client.id}>
                <TouchableOpacity
                  style={styles.row}
                  onPress={() => handlePressClient(client)}
                  activeOpacity={0.7}
                >
                  <View style={styles.avatarWrap}>
                    <Avatar
                      imageUrl={client.avatar_url}
                      initials={getInitials(client.full_name, client.username)}
                      size={48}
                    />
                    <View style={[styles.attentionDot, { backgroundColor: attentionDotColor(lastWorkout, colors) }]} />
                  </View>
                  <View style={styles.rowInfo}>
                    <View style={styles.nameRow}>
                      <Text style={styles.name} numberOfLines={1}>
                        {client.full_name || client.username}
                      </Text>
                      <View style={[styles.pill, isPremium ? styles.pillPremium : styles.pillFree]}>
                        <Text style={[styles.pillText, isPremium ? styles.pillTextPremium : styles.pillTextFree]}>
                          {isPremium ? 'ПРЕМИУМ' : 'БЕСПЛАТНО'}
                        </Text>
                      </View>
                    </View>
                    <Text style={styles.subLine}>
                      {lastWorkout ? daysAgoLabel(lastWorkout) : 'Нема тренинзи'}
                    </Text>
                  </View>
                  <ChevronRight size={20} color={colors.textMuted} />
                </TouchableOpacity>
                {index < visibleClients.length - 1 && <View style={styles.divider} />}
              </View>
            );
          })}
        </View>
      )}
    </ScreenContainer>
  );
};

const TrainerClientsScreen: React.FC = () => (
  <ScreenErrorBoundary>
    <TrainerClientsContent />
  </ScreenErrorBoundary>
);

export default TrainerClientsScreen;

const makeStyles = (c: AppColors) => StyleSheet.create({
  header: {
    fontFamily: FONTS.headingBold,
    fontSize: 26,
    letterSpacing: -0.5,
    color: c.text,
    marginBottom: SPACING.md,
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
    padding: SPACING.md,
    gap: 12,
  },
  avatarWrap: {
    position: 'relative',
  },
  attentionDot: {
    position: 'absolute',
    bottom: 0,
    right: 0,
    width: 12,
    height: 12,
    borderRadius: 6,
    borderWidth: 2,
    borderColor: c.surface,
  },
  rowInfo: {
    flex: 1,
  },
  nameRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    marginBottom: SPACING.xs,
  },
  name: {
    fontSize: FONTS.sizes.md,
    fontFamily: FONTS.heading,
    color: c.text,
    flexShrink: 1,
  },
  pill: {
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: 9999,
  },
  pillPremium: {
    backgroundColor: 'rgba(56, 189, 248, 0.15)',
  },
  pillFree: {
    backgroundColor: c.surfaceHigh,
  },
  pillText: {
    fontSize: 10,
    fontFamily: FONTS.bodyBold,
    letterSpacing: 0.5,
  },
  pillTextPremium: {
    color: c.primaryLight,
  },
  pillTextFree: {
    color: c.textMuted,
  },
  subLine: {
    fontSize: FONTS.sizes.sm,
    fontFamily: FONTS.body,
    color: c.textMuted,
  },
  divider: {
    height: 1,
    backgroundColor: c.border,
    marginLeft: 76,
  },
});
