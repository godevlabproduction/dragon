/**
 * ChatMediaGallery · grid of every image/video shared in a conversation,
 * shared by coach chat and friend DMs. Queries the DB directly (not the
 * in-memory message list) so it covers the full history, not just what's
 * currently loaded/paginated in.
 */

import React, { useEffect, useState } from 'react';
import { Modal, View, Text, TouchableOpacity, FlatList, StyleSheet } from 'react-native';
import { Image } from 'expo-image';
import { X, Images, Play } from 'lucide-react-native';
import { supabase } from '../../services/supabase';
import { ImageViewerModal } from './ImageViewerModal';
import { VideoViewerModal } from './VideoViewerModal';
import { FONTS, SPACING } from '../../utils/constants';
import { useTheme } from '../../theme/ThemeContext';
import type { AppColors } from '../../theme/palettes';

interface MediaRow {
  id: string;
  media_url: string;
  media_type: 'image' | 'video';
  created_at: string;
}

interface ChatMediaGalleryProps {
  visible: boolean;
  onClose: () => void;
  table: 'messages' | 'dm_messages';
  conversationId: string | null;
}

const NUM_COLUMNS = 3;

export const ChatMediaGallery: React.FC<ChatMediaGalleryProps> = ({
  visible,
  onClose,
  table,
  conversationId,
}) => {
  const { colors } = useTheme();
  const styles = React.useMemo(() => makeStyles(colors), [colors]);
  const [rows, setRows] = useState<MediaRow[]>([]);
  const [loading, setLoading] = useState(false);
  const [viewerUri, setViewerUri] = useState<string | null>(null);
  const [videoUri, setVideoUri] = useState<string | null>(null);

  useEffect(() => {
    if (!visible || !conversationId) return;
    setLoading(true);
    supabase
      .from(table)
      .select('id, media_url, media_type, created_at')
      .eq('conversation_id', conversationId)
      .in('media_type', ['image', 'video'])
      .order('created_at', { ascending: false })
      .limit(200)
      .then(({ data, error }) => {
        setLoading(false);
        if (error) {
          console.error('❌ Error loading media gallery:', error);
          return;
        }
        setRows((data as MediaRow[]) || []);
      });
  }, [visible, conversationId, table]);

  return (
    <Modal visible={visible} animationType="slide" onRequestClose={onClose}>
      <View style={styles.root}>
        <View style={styles.header}>
          <Text style={styles.title}>Медиуми</Text>
          <TouchableOpacity onPress={onClose} hitSlop={8} accessibilityRole="button" accessibilityLabel="Затвори">
            <X size={22} color={colors.text} />
          </TouchableOpacity>
        </View>

        <FlatList
          data={rows}
          keyExtractor={r => r.id}
          numColumns={NUM_COLUMNS}
          contentContainerStyle={styles.listContent}
          columnWrapperStyle={styles.column}
          ListEmptyComponent={
            !loading ? (
              <View style={styles.empty}>
                <Images size={32} color={colors.textMuted} />
                <Text style={styles.emptyText}>Нема споделени фотографии или видеа.</Text>
              </View>
            ) : null
          }
          renderItem={({ item }) => (
            <TouchableOpacity
              style={styles.cell}
              activeOpacity={0.85}
              onPress={() =>
                item.media_type === 'video' ? setVideoUri(item.media_url) : setViewerUri(item.media_url)
              }
              accessibilityRole="imagebutton"
              accessibilityLabel={item.media_type === 'video' ? 'Пушти видео' : 'Отвори слика'}
            >
              {item.media_type === 'video' ? (
                <View style={[styles.cellImage, styles.cellVideo]}>
                  <Play size={26} color={colors.text} />
                  <Text style={styles.cellVideoText}>Видео</Text>
                </View>
              ) : (
                <Image
                  source={{ uri: item.media_url }}
                  style={styles.cellImage}
                  contentFit="cover"
                  cachePolicy="memory-disk"
                  recyclingKey={item.id}
                />
              )}
            </TouchableOpacity>
          )}
        />
      </View>

      <ImageViewerModal uri={viewerUri || ''} visible={viewerUri !== null} onClose={() => setViewerUri(null)} />
      {videoUri ? <VideoViewerModal uri={videoUri} onClose={() => setVideoUri(null)} /> : null}
    </Modal>
  );
};

const CELL_GAP = 2;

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
      justifyContent: 'space-between',
      paddingHorizontal: SPACING.md,
      paddingBottom: SPACING.sm,
    },
    title: {
      fontFamily: FONTS.heading,
      fontSize: FONTS.sizes.lg,
      color: c.text,
    },
    listContent: {
      paddingHorizontal: CELL_GAP,
    },
    column: {
      gap: CELL_GAP,
    },
    cell: {
      flex: 1 / NUM_COLUMNS,
      aspectRatio: 1,
      marginBottom: CELL_GAP,
    },
    cellImage: {
      width: '100%',
      height: '100%',
      backgroundColor: c.surfaceHigh,
    },
    cellVideo: {
      alignItems: 'center',
      justifyContent: 'center',
      gap: 4,
    },
    cellVideoText: {
      fontFamily: FONTS.bodyMedium,
      fontSize: FONTS.sizes.xs,
      color: c.textSecondary,
    },
    empty: {
      alignItems: 'center',
      justifyContent: 'center',
      gap: SPACING.sm,
      paddingTop: 80,
    },
    emptyText: {
      fontFamily: FONTS.body,
      fontSize: FONTS.sizes.sm,
      color: c.textMuted,
    },
  });

export default ChatMediaGallery;
