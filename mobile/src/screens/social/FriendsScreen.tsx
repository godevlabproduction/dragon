/**
 * FriendsScreen — two segments (DM threads live in MessagesScreen):
 *   Пријатели — accepted friends + user search
 *   Барања    — incoming (accept/decline) and outgoing (cancel) requests
 */

import React, { useCallback, useState } from 'react';
import { View, Text, StyleSheet, FlatList, TouchableOpacity } from 'react-native';
import { useNavigation, useFocusEffect } from '@react-navigation/native';
import { ArrowLeft, MessageCircle, Check, X, UserPlus, Clock } from 'lucide-react-native';
import { ScreenContainer, ScreenErrorBoundary, ChipTabs, SearchBar } from '../../components/ui';
import Avatar from '../../components/common/Avatar';
import { useFriends } from '../../hooks/useFriends';
import { PublicProfile } from '../../types/social';
import { FONTS } from '../../utils/constants';
import { useTheme } from '../../theme/ThemeContext';
import type { AppColors } from '../../theme/palettes';

const SEGMENTS = ['Пријатели', 'Барања'];

const displayName = (p?: PublicProfile) => p?.full_name || p?.username || 'Корисник';
const initialsOf = (p?: PublicProfile) =>
  displayName(p)
    .split(' ')
    .map(w => w[0])
    .join('')
    .slice(0, 2)
    .toUpperCase();

const FriendsContent: React.FC = () => {
  const navigation = useNavigation<any>();
  const [segment, setSegment] = useState('Пријатели');
  const {
    friends,
    incoming,
    outgoing,
    loading,
    refetch,
    searchUsers,
    sendRequest,
    acceptRequest,
    removeFriendship,
  } = useFriends();
  const [query, setQuery] = useState('');
  const [results, setResults] = useState<PublicProfile[]>([]);
  const [requestedIds, setRequestedIds] = useState<Set<string>>(new Set());
  const { colors } = useTheme();
  const styles = React.useMemo(() => makeStyles(colors), [colors]);

  useFocusEffect(
    useCallback(() => {
      refetch();
    }, [refetch])
  );

  const handleSearch = async (q: string) => {
    setQuery(q);
    if (q.trim().length >= 2) {
      setResults(await searchUsers(q));
    } else {
      setResults([]);
    }
  };

  const handleSendRequest = async (userId: string) => {
    const result = await sendRequest(userId);
    if (result.success) {
      setRequestedIds(prev => new Set(prev).add(userId));
    }
  };

  const friendIds = new Set(friends.map(f => f.profile?.id));
  const pendingIds = new Set(
    [...incoming, ...outgoing].map(f => f.profile?.id)
  );

  const renderFriends = () => (
    <FlatList
      data={query.trim().length >= 2 ? results : friends.map(f => f.profile!).filter(Boolean)}
      keyExtractor={item => item.id}
      keyboardShouldPersistTaps="handled"
      showsVerticalScrollIndicator={false}
      contentContainerStyle={styles.listContent}
      ListHeaderComponent={
        <SearchBar
          placeholder="Пребарај корисници..."
          value={query}
          onChangeText={handleSearch}
          autoCapitalize="none"
        />
      }
      ListEmptyComponent={
        <View style={styles.empty}>
          <UserPlus size={28} color={colors.textMuted} />
          <Text style={styles.emptyTitle}>
            {query.trim().length >= 2
              ? 'Нема резултати'
              : loading
                ? 'Вчитување...'
                : 'Сè уште немате пријатели'}
          </Text>
          <Text style={styles.emptySubtitle}>
            Пребарајте корисници по корисничко име и испратете барање.
          </Text>
        </View>
      }
      renderItem={({ item }) => {
        const isSearch = query.trim().length >= 2;
        const isFriend = friendIds.has(item.id);
        const isPending = pendingIds.has(item.id) || requestedIds.has(item.id);
        return (
          <TouchableOpacity
            style={styles.row}
            activeOpacity={0.75}
            onPress={() => navigation.navigate('MiniProfile', { userId: item.id })}
          >
            <Avatar imageUrl={item.avatar_url} initials={initialsOf(item)} size={46} />
            <View style={styles.rowText}>
              <Text style={styles.rowName} numberOfLines={1}>
                {displayName(item)}
              </Text>
              <Text style={styles.rowSub} numberOfLines={1}>
                @{item.username}
              </Text>
            </View>
            {isSearch ? (
              isFriend ? (
                <Text style={styles.statusLabel}>Пријатели</Text>
              ) : isPending ? (
                <View style={styles.pendingChip}>
                  <Clock size={13} color={colors.textMuted} />
                  <Text style={styles.pendingText}>Испратено</Text>
                </View>
              ) : (
                <TouchableOpacity
                  style={styles.addButton}
                  onPress={() => handleSendRequest(item.id)}
                  hitSlop={6}
                >
                  <UserPlus size={16} color={colors.primaryLight} />
                  <Text style={styles.addButtonText}>Додади</Text>
                </TouchableOpacity>
              )
            ) : (
              <TouchableOpacity
                style={styles.messageButton}
                onPress={() =>
                  navigation.navigate('DmChat', {
                    otherUserId: item.id,
                    otherName: displayName(item),
                  })
                }
                hitSlop={6}
              >
                <MessageCircle size={18} color={colors.primary} />
              </TouchableOpacity>
            )}
          </TouchableOpacity>
        );
      }}
    />
  );

  const renderRequests = () => (
    <FlatList
      data={[
        ...incoming.map(f => ({ ...f, direction: 'incoming' as const })),
        ...outgoing.map(f => ({ ...f, direction: 'outgoing' as const })),
      ]}
      keyExtractor={item => item.id}
      showsVerticalScrollIndicator={false}
      contentContainerStyle={styles.listContent}
      ListEmptyComponent={
        <View style={styles.empty}>
          <Clock size={28} color={colors.textMuted} />
          <Text style={styles.emptyTitle}>Нема барања</Text>
          <Text style={styles.emptySubtitle}>
            Барањата за пријателство ќе се појават тука.
          </Text>
        </View>
      }
      renderItem={({ item }) => (
        <TouchableOpacity
          style={styles.row}
          activeOpacity={0.75}
          onPress={() => navigation.navigate('MiniProfile', { userId: item.profile?.id })}
        >
          <Avatar imageUrl={item.profile?.avatar_url} initials={initialsOf(item.profile)} size={46} />
          <View style={styles.rowText}>
            <Text style={styles.rowName} numberOfLines={1}>
              {displayName(item.profile)}
            </Text>
            <Text style={styles.rowSub}>
              {item.direction === 'incoming' ? 'Ви испрати барање' : 'Чека одговор'}
            </Text>
          </View>
          {item.direction === 'incoming' ? (
            <View style={styles.requestActions}>
              <TouchableOpacity
                style={styles.acceptButton}
                onPress={() => acceptRequest(item.id)}
                hitSlop={6}
              >
                <Check size={18} color={colors.onPrimary} />
              </TouchableOpacity>
              <TouchableOpacity
                style={styles.declineButton}
                onPress={() => removeFriendship(item.id)}
                hitSlop={6}
              >
                <X size={18} color={colors.textSecondary} />
              </TouchableOpacity>
            </View>
          ) : (
            <TouchableOpacity
              style={styles.declineButton}
              onPress={() => removeFriendship(item.id)}
              hitSlop={6}
            >
              <X size={18} color={colors.textSecondary} />
            </TouchableOpacity>
          )}
        </TouchableOpacity>
      )}
    />
  );

  return (
    <ScreenContainer scrollable={false} hasDock={false}>
      <View style={styles.headerRow}>
        <TouchableOpacity onPress={() => navigation.goBack()} hitSlop={8} style={styles.backButton}>
          <ArrowLeft size={22} color={colors.text} />
        </TouchableOpacity>
        <Text style={styles.header}>Пријатели</Text>
        {incoming.length > 0 && (
          <View style={styles.headerBadge}>
            <Text style={styles.headerBadgeText}>{incoming.length}</Text>
          </View>
        )}
      </View>

      <View style={styles.segmentWrap}>
        <ChipTabs options={SEGMENTS} active={segment} onChange={setSegment} />
      </View>

      {segment === 'Пријатели' && renderFriends()}
      {segment === 'Барања' && renderRequests()}
    </ScreenContainer>
  );
};

const FriendsScreen: React.FC = () => (
  <ScreenErrorBoundary>
    <FriendsContent />
  </ScreenErrorBoundary>
);

export default FriendsScreen;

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
  headerBadge: {
    marginLeft: 8,
    minWidth: 20,
    height: 20,
    borderRadius: 10,
    backgroundColor: c.primary,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 5,
  },
  headerBadgeText: {
    fontFamily: FONTS.bodyBold,
    fontSize: 11,
    color: c.onPrimary,
  },
  segmentWrap: {
    paddingHorizontal: 20,
  },
  listContent: {
    paddingHorizontal: 20,
    paddingBottom: 40,
    flexGrow: 1,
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
  statusLabel: {
    fontFamily: FONTS.bodyMedium,
    fontSize: FONTS.sizes.xs,
    color: c.textMuted,
  },
  pendingChip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
  },
  pendingText: {
    fontFamily: FONTS.bodyMedium,
    fontSize: FONTS.sizes.xs,
    color: c.textMuted,
  },
  addButton: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingHorizontal: 12,
    paddingVertical: 7,
    borderRadius: 999,
    backgroundColor: 'rgba(56,189,248,0.12)',
    borderWidth: 1,
    borderColor: 'rgba(56,189,248,0.30)',
  },
  addButtonText: {
    fontFamily: FONTS.bodyMedium,
    fontSize: FONTS.sizes.xs,
    color: c.primaryLight,
  },
  messageButton: {
    padding: 8,
  },
  requestActions: {
    flexDirection: 'row',
    gap: 8,
  },
  acceptButton: {
    width: 36,
    height: 36,
    borderRadius: 18,
    backgroundColor: c.primary,
    alignItems: 'center',
    justifyContent: 'center',
  },
  declineButton: {
    width: 36,
    height: 36,
    borderRadius: 18,
    backgroundColor: c.surfaceHigh,
    borderWidth: 1,
    borderColor: c.border,
    alignItems: 'center',
    justifyContent: 'center',
  },
  empty: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: 60,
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
});
