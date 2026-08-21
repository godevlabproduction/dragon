/**
 * ChatMediaContent · renders an image / audio / video attachment inside a chat
 * bubble. Images open full-screen (pinch-zoom + swipe-to-close); videos play
 * inline with native controls at their true aspect ratio; voice notes get a
 * play/pause + scrubbable progress + elapsed / total time.
 *
 * Each media kind is its own component so the expo-video / expo-audio hooks are
 * always called unconditionally.
 */

import React, { useState } from 'react';
import { View, Text, StyleSheet, Pressable } from 'react-native';
import { Image } from 'expo-image';
import ImageViewerModal from './ImageViewerModal';
import { useVideoPlayer, VideoView } from 'expo-video';
import { useAudioPlayer, useAudioPlayerStatus } from 'expo-audio';
import { Play, Pause } from 'lucide-react-native';
import { FONTS, SPACING } from '../../utils/constants';
import { useTheme } from '../../theme/ThemeContext';
import type { AppColors } from '../../theme/palettes';

type MediaType = 'image' | 'audio' | 'video';

const MAX_W = 244;

const fmt = (seconds: number): string => {
  const total = Math.max(0, Math.round(seconds || 0));
  const m = Math.floor(total / 60);
  const s = total % 60;
  return `${m}:${String(s).padStart(2, '0')}`;
};

/** Size a media box to MAX_W keeping aspect ratio, clamped to sane bounds. */
const boxFor = (meta?: Record<string, unknown> | null) => {
  const w = typeof meta?.width === 'number' ? (meta.width as number) : 0;
  const h = typeof meta?.height === 'number' ? (meta.height as number) : 0;
  const aspect = w > 0 && h > 0 ? w / h : 4 / 3;
  const width = MAX_W;
  const height = Math.round(Math.min(320, Math.max(120, width / aspect)));
  return { width, height };
};

function ImageBubble({ uri, meta }: { uri: string; meta?: Record<string, unknown> | null }) {
  const [open, setOpen] = useState(false);
  const box = boxFor(meta);
  return (
    <>
      <Pressable
        onPress={() => setOpen(true)}
        style={({ pressed }) => [styles.imageWrap, box, pressed && styles.pressed]}
        accessibilityRole="imagebutton"
        accessibilityLabel="Отвори слика"
      >
        <Image source={{ uri }} style={StyleSheet.absoluteFill} contentFit="cover" transition={160} cachePolicy="memory-disk" recyclingKey={uri} />
      </Pressable>
      <ImageViewerModal uri={uri} visible={open} onClose={() => setOpen(false)} />
    </>
  );
}

function VideoBubble({ uri, meta }: { uri: string; meta?: Record<string, unknown> | null }) {
  const box = boxFor(meta);
  const player = useVideoPlayer(uri, (p) => {
    p.loop = false;
  });
  return (
    <View style={[styles.videoWrap, box]}>
      <VideoView
        style={StyleSheet.absoluteFill}
        player={player}
        nativeControls
        contentFit="cover"
        allowsFullscreen
      />
    </View>
  );
}

function AudioBubble({
  uri,
  durationMs,
  isOwn,
  colors,
}: {
  uri: string;
  durationMs?: number;
  isOwn: boolean;
  colors: AppColors;
}) {
  const player = useAudioPlayer({ uri });
  const status = useAudioPlayerStatus(player);
  const tint = isOwn ? colors.onPrimary : colors.primary;
  const track = isOwn ? 'rgba(255,255,255,0.32)' : colors.border;

  const total = status.duration || (durationMs ? durationMs / 1000 : 0);
  const current = status.currentTime || 0;
  const progress = total > 0 ? Math.min(1, current / total) : 0;

  const toggle = () => {
    if (status.playing) {
      player.pause();
    } else {
      if (status.didJustFinish || (total > 0 && current >= total - 0.05)) player.seekTo(0);
      player.play();
    }
  };

  return (
    <View style={styles.audioRow}>
      <Pressable onPress={toggle} style={[styles.audioBtn, { borderColor: tint }]} hitSlop={8}>
        {status.playing ? <Pause size={16} color={tint} /> : <Play size={16} color={tint} />}
      </Pressable>
      <View style={styles.audioMain}>
        <View style={[styles.audioBar, { backgroundColor: track }]}>
          <View style={[styles.audioBarFill, { backgroundColor: tint, width: `${progress * 100}%` }]} />
        </View>
        <Text style={[styles.audioTime, { color: tint }]}>
          {status.playing || current > 0 ? `${fmt(current)} / ${fmt(total)}` : fmt(total)}
        </Text>
      </View>
    </View>
  );
}

export const ChatMediaContent: React.FC<{
  mediaUrl: string;
  mediaType: MediaType;
  mediaMeta?: Record<string, unknown> | null;
  isOwn: boolean;
}> = ({ mediaUrl, mediaType, mediaMeta, isOwn }) => {
  const { colors } = useTheme();
  const durationMs =
    typeof mediaMeta?.duration_ms === 'number' ? (mediaMeta.duration_ms as number) : undefined;

  if (mediaType === 'image') return <ImageBubble uri={mediaUrl} meta={mediaMeta} />;
  if (mediaType === 'video') return <VideoBubble uri={mediaUrl} meta={mediaMeta} />;
  return <AudioBubble uri={mediaUrl} durationMs={durationMs} isOwn={isOwn} colors={colors} />;
};

const styles = StyleSheet.create({
  imageWrap: {
    borderRadius: 14,
    overflow: 'hidden',
    backgroundColor: 'rgba(0,0,0,0.06)',
    maxWidth: '100%',
  },
  pressed: {
    opacity: 0.85,
  },
  videoWrap: {
    borderRadius: 14,
    overflow: 'hidden',
    backgroundColor: '#000',
    maxWidth: '100%',
  },
  audioRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: SPACING.sm,
    minWidth: 210,
    paddingVertical: 2,
  },
  audioBtn: {
    width: 34,
    height: 34,
    borderRadius: 17,
    borderWidth: 1.5,
    alignItems: 'center',
    justifyContent: 'center',
  },
  audioMain: {
    flex: 1,
    justifyContent: 'center',
    gap: 5,
  },
  audioBar: {
    height: 4,
    borderRadius: 2,
    overflow: 'hidden',
  },
  audioBarFill: {
    height: '100%',
    borderRadius: 2,
  },
  audioTime: {
    fontFamily: FONTS.body,
    fontSize: FONTS.sizes.xs,
    fontVariant: ['tabular-nums'],
  },
});

export default ChatMediaContent;
