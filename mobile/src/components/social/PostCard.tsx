/**
 * PostCard — one feed post: author row, text, image, like/comment actions.
 */

import React from 'react';
import { View, Text, StyleSheet, TouchableOpacity, Alert } from 'react-native';
import { Image } from 'expo-image';
import { Heart, MessageCircle, Trash2, BadgeCheck } from 'lucide-react-native';
import Avatar from '../common/Avatar';
import { Post } from '../../types/social';
import { hapticImpact } from '../../utils/haptics';
import { FONTS } from '../../utils/constants';
import { useTheme } from '../../theme/ThemeContext';
import type { AppColors } from '../../theme/palettes';
import { ShareCardView } from './ShareCardView';

interface PostCardProps {
  post: Post;
  canDelete: boolean;
  onToggleLike: () => void;
  onOpenComments: () => void;
  onOpenProfile: () => void;
  onDelete: () => void;
}

export const timeAgoMk = (iso: string): string => {
  const diffMs = Date.now() - new Date(iso).getTime();
  const mins = Math.floor(diffMs / 60000);
  if (mins < 1) return 'сега';
  if (mins < 60) return `пред ${mins} мин`;
  const hours = Math.floor(mins / 60);
  if (hours < 24) return `пред ${hours} ч`;
  const days = Math.floor(hours / 24);
  if (days < 7) return `пред ${days} ${days === 1 ? 'ден' : 'дена'}`;
  return new Date(iso).toLocaleDateString('mk-MK', { day: 'numeric', month: 'short' });
};

export const PostCard: React.FC<PostCardProps> = React.memo(
  ({ post, canDelete, onToggleLike, onOpenComments, onOpenProfile, onDelete }) => {
    const { colors } = useTheme();
    const styles = React.useMemo(() => makeStyles(colors), [colors]);
    const authorName = post.author?.full_name || post.author?.username || 'Корисник';
    const initials = authorName
      .split(' ')
      .map(w => w[0])
      .join('')
      .slice(0, 2)
      .toUpperCase();

    const confirmDelete = () => {
      Alert.alert('Избриши објава', 'Дали сте сигурни?', [
        { text: 'Откажи', style: 'cancel' },
        { text: 'Избриши', style: 'destructive', onPress: onDelete },
      ]);
    };

    return (
      <View style={styles.card}>
        <View style={styles.headerRow}>
          <TouchableOpacity style={styles.authorTap} onPress={onOpenProfile} activeOpacity={0.7}>
            <Avatar imageUrl={post.author?.avatar_url} initials={initials} size={38} />
            <View style={styles.authorText}>
              <View style={styles.nameRow}>
                <Text style={styles.authorName} numberOfLines={1}>
                  {authorName}
                </Text>
                {post.author?.is_trainer && (
                  <BadgeCheck size={14} color={colors.primary} style={styles.badge} />
                )}
              </View>
              <Text style={styles.meta} numberOfLines={1}>
                {timeAgoMk(post.created_at)}
                {post.group_name ? `  ·  ${post.group_name}` : ''}
              </Text>
            </View>
          </TouchableOpacity>
          {canDelete && (
            <TouchableOpacity onPress={confirmDelete} hitSlop={10} style={styles.deleteButton}>
              <Trash2 size={16} color={colors.textMuted} />
            </TouchableOpacity>
          )}
        </View>

        {post.content ? <Text style={styles.content}>{post.content}</Text> : null}

        {post.card ? <ShareCardView card={post.card} /> : null}

        {post.image_url && (
          <Image source={{ uri: post.image_url }} style={styles.image} contentFit="cover" />
        )}

        <View style={styles.actionsRow}>
          <TouchableOpacity style={styles.action} onPress={() => { hapticImpact(); onToggleLike(); }} activeOpacity={0.7} hitSlop={8} accessibilityLabel="Лајк">
            <Heart
              size={20}
              color={post.liked_by_me ? colors.primary : colors.textMuted}
              fill={post.liked_by_me ? colors.primary : 'transparent'}
            />
            <Text style={[styles.actionText, post.liked_by_me && styles.actionTextActive]}>
              {post.like_count}
            </Text>
          </TouchableOpacity>
          <TouchableOpacity style={styles.action} onPress={onOpenComments} activeOpacity={0.7} hitSlop={8} accessibilityLabel="Коментари">
            <MessageCircle size={19} color={colors.textMuted} />
            <Text style={styles.actionText}>{post.comment_count}</Text>
          </TouchableOpacity>
        </View>
      </View>
    );
  }
);

PostCard.displayName = 'PostCard';

const makeStyles = (c: AppColors) => StyleSheet.create({
  card: {
    backgroundColor: c.surface,
    borderWidth: 1,
    borderColor: c.border,
    borderRadius: 24,
    padding: 16,
    marginBottom: 14,
  },
  headerRow: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  authorTap: {
    flexDirection: 'row',
    alignItems: 'center',
    flex: 1,
    minWidth: 0,
  },
  authorText: {
    marginLeft: 10,
    flex: 1,
    minWidth: 0,
  },
  nameRow: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  authorName: {
    fontFamily: FONTS.bodySemiBold,
    fontSize: FONTS.sizes.md,
    color: c.text,
    flexShrink: 1,
  },
  badge: {
    marginLeft: 4,
  },
  meta: {
    fontFamily: FONTS.body,
    fontSize: FONTS.sizes.xs,
    color: c.textMuted,
    marginTop: 1,
  },
  deleteButton: {
    padding: 4,
  },
  content: {
    fontFamily: FONTS.body,
    fontSize: FONTS.sizes.md,
    lineHeight: 21,
    color: c.textSecondary,
    marginTop: 12,
  },
  image: {
    width: '100%',
    aspectRatio: 4 / 3,
    borderRadius: 16,
    marginTop: 12,
    backgroundColor: c.surfaceHigh,
  },
  actionsRow: {
    flexDirection: 'row',
    alignItems: 'center',
    marginTop: 12,
    gap: 22,
  },
  action: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  actionText: {
    fontFamily: FONTS.bodyMedium,
    fontSize: FONTS.sizes.sm,
    color: c.textMuted,
  },
  actionTextActive: {
    color: c.primary,
  },
});
