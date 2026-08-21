/**
 * GroupManageScreen (trainer) · add/remove group members from the client list.
 */

import React, { useCallback, useEffect, useState } from 'react';
import { View, Text, StyleSheet, FlatList, TouchableOpacity } from 'react-native';
import { useNavigation, useRoute, RouteProp } from '@react-navigation/native';
import { ArrowLeft, Plus, Minus, Users } from 'lucide-react-native';
import { ScreenContainer, ScreenErrorBoundary, SearchBar, SkeletonRows } from '../../components/ui';
import Avatar from '../../components/common/Avatar';
import EmptyState from '../../components/common/EmptyState';
import { useToast } from '../../components/common';
import { supabase } from '../../services/supabase';
import { useGroups } from '../../hooks/useFeed';
import { PublicProfile } from '../../types/social';
import { RootStackParamList } from '../../navigation/types';
import { FONTS, SPACING } from '../../utils/constants';
import { useTheme } from '../../theme/ThemeContext';
import type { AppColors } from '../../theme/palettes';

const GroupManageContent: React.FC = () => {
  const navigation = useNavigation<any>();
  const { colors } = useTheme();
  const styles = React.useMemo(() => makeStyles(colors), [colors]);
  const route = useRoute<RouteProp<RootStackParamList, 'GroupManage'>>();
  const { groupId, groupName } = route.params;
  const { fetchMembers, addMember, removeMember } = useGroups();
  const [clients, setClients] = useState<PublicProfile[]>([]);
  const [memberIds, setMemberIds] = useState<Set<string>>(new Set());
  const [loading, setLoading] = useState(true);
  const [query, setQuery] = useState('');
  const toast = useToast();

  const load = useCallback(async () => {
    try {
      const [{ data: clientRows }, members] = await Promise.all([
        supabase
          .from('profiles')
          .select('id, username, full_name, avatar_url, is_trainer')
          .eq('is_trainer', false)
          .order('full_name'),
        fetchMembers(groupId),
      ]);
      setClients((clientRows || []) as PublicProfile[]);
      setMemberIds(new Set(members.map(m => m.id)));
      console.log('👥 Group manage loaded:', clientRows?.length, 'clients,', members.length, 'members');
    } catch (err) {
      console.error('❌ Error loading group manage:', err);
      toast.error('Вчитувањето не успеа. Обидете се повторно.');
    } finally {
      setLoading(false);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [groupId]);

  useEffect(() => {
    load();
  }, [load]);

  const toggleMember = async (clientId: string) => {
    const isMember = memberIds.has(clientId);
    // optimistic
    setMemberIds(prev => {
      const next = new Set(prev);
      isMember ? next.delete(clientId) : next.add(clientId);
      return next;
    });
    const result = isMember
      ? await removeMember(groupId, clientId)
      : await addMember(groupId, clientId);
    if (!result.success) {
      // revert
      setMemberIds(prev => {
        const next = new Set(prev);
        isMember ? next.add(clientId) : next.delete(clientId);
        return next;
      });
      toast.error('Промената не успеа. Обидете се повторно.');
    }
  };

  const visible = query.trim()
    ? clients.filter(c =>
        `${c.full_name || ''} ${c.username}`.toLowerCase().includes(query.trim().toLowerCase())
      )
    : clients;

  return (
    <ScreenContainer scrollable={false} hasDock={false}>
      <View style={styles.headerRow}>
        <TouchableOpacity onPress={() => navigation.goBack()} hitSlop={8} style={styles.backButton}>
          <ArrowLeft size={22} color={colors.text} />
        </TouchableOpacity>
        <View style={styles.headerText}>
          <Text style={styles.header} numberOfLines={1}>
            {groupName}
          </Text>
          <Text style={styles.subtitle}>{memberIds.size} члена во групата</Text>
        </View>
      </View>

      <FlatList
        data={visible}
        keyExtractor={item => item.id}
        keyboardShouldPersistTaps="handled"
        showsVerticalScrollIndicator={false}
        contentContainerStyle={styles.listContent}
        ListHeaderComponent={
          <SearchBar
            placeholder="Пребарај клиенти..."
            value={query}
            onChangeText={setQuery}
            autoCapitalize="none"
          />
        }
        ListEmptyComponent={
          loading ? (
            <SkeletonRows count={6} />
          ) : (
            <EmptyState
              iconElement={<Users size={30} color={colors.textMuted} />}
              title="Нема клиенти"
              description="Кога ќе имате клиенти ќе можете да ги додавате во групата."
            />
          )
        }
        renderItem={({ item }) => {
          const isMember = memberIds.has(item.id);
          const name = item.full_name || item.username;
          return (
            <View style={styles.row}>
              <Avatar
                imageUrl={item.avatar_url}
                initials={name[0]?.toUpperCase() || '?'}
                size={44}
              />
              <View style={styles.rowText}>
                <Text style={styles.rowName} numberOfLines={1}>
                  {name}
                </Text>
                <Text style={styles.rowSub}>@{item.username}</Text>
              </View>
              <TouchableOpacity
                style={[styles.toggleButton, isMember ? styles.toggleRemove : styles.toggleAdd]}
                onPress={() => toggleMember(item.id)}
                activeOpacity={0.8}
                hitSlop={6}
              >
                {isMember ? (
                  <>
                    <Minus size={14} color={colors.textSecondary} />
                    <Text style={styles.toggleRemoveText}>Отстрани</Text>
                  </>
                ) : (
                  <>
                    <Plus size={14} color={colors.onPrimary} />
                    <Text style={styles.toggleAddText}>Додади</Text>
                  </>
                )}
              </TouchableOpacity>
            </View>
          );
        }}
      />
    </ScreenContainer>
  );
};

const GroupManageScreen: React.FC = () => (
  <ScreenErrorBoundary>
    <GroupManageContent />
  </ScreenErrorBoundary>
);

export default GroupManageScreen;

const makeStyles = (c: AppColors) => StyleSheet.create({
  headerRow: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 20,
    paddingTop: SPACING.md,
    paddingBottom: 12,
  },
  backButton: {
    marginRight: 12,
    padding: 2,
  },
  headerText: {
    flex: 1,
    minWidth: 0,
  },
  header: {
    fontFamily: FONTS.heading,
    fontSize: FONTS.sizes.xl,
    color: c.text,
  },
  subtitle: {
    fontFamily: FONTS.body,
    fontSize: FONTS.sizes.xs,
    color: c.textMuted,
    marginTop: 1,
  },
  listContent: {
    paddingHorizontal: 20,
    paddingBottom: 40,
    flexGrow: 1,
  },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingVertical: 9,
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
  },
  rowSub: {
    fontFamily: FONTS.body,
    fontSize: FONTS.sizes.sm,
    color: c.textMuted,
    marginTop: 1,
  },
  toggleButton: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    paddingHorizontal: 13,
    paddingVertical: SPACING.sm,
    borderRadius: 999,
  },
  toggleAdd: {
    backgroundColor: c.primary,
  },
  toggleAddText: {
    fontFamily: FONTS.bodyMedium,
    fontSize: FONTS.sizes.xs,
    color: c.onPrimary,
  },
  toggleRemove: {
    backgroundColor: c.surface,
    borderWidth: 1,
    borderColor: c.surfaceHighest,
  },
  toggleRemoveText: {
    fontFamily: FONTS.bodyMedium,
    fontSize: FONTS.sizes.xs,
    color: c.textSecondary,
  },
  empty: {
    alignItems: 'center',
    paddingVertical: 40,
  },
  emptyText: {
    fontFamily: FONTS.body,
    fontSize: FONTS.sizes.sm,
    color: c.textMuted,
  },
});
