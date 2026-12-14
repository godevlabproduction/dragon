/**
 * ChatMediaBar · attach (image/video) + record (voice note) buttons for a
 * chat composer. Picks/records, uploads to the private chat-media bucket, and
 * calls onSend with the resulting media. Shared by coach chat + friend DMs.
 */

import React, { useEffect, useRef, useState } from 'react';
import { View, Text, TouchableOpacity, Pressable, StyleSheet, ActivityIndicator, Alert } from 'react-native';
import * as ImagePicker from 'expo-image-picker';
import {
  useAudioRecorder,
  useAudioPlayer,
  useAudioPlayerStatus,
  RecordingPresets,
  AudioModule,
  setAudioModeAsync,
} from 'expo-audio';
import { Paperclip, Mic, Square, Play, Pause, Trash2, Send } from 'lucide-react-native';
import { SPACING, FONTS } from '../../utils/constants';
import { useTheme } from '../../theme/ThemeContext';
import { uploadChatMedia, type ChatMediaResult, type ChatMediaType } from '../../services/chatMedia';

const fmt = (seconds: number): string => {
  const total = Math.max(0, Math.round(seconds || 0));
  const m = Math.floor(total / 60);
  const s = total % 60;
  return `${m}:${String(s).padStart(2, '0')}`;
};

/** Leave recording mode. While it is on, iOS plays every sound (voice notes,
 * videos) through the quiet earpiece instead of the speaker. */
const endRecordingMode = () =>
  setAudioModeAsync({ allowsRecording: false, playsInSilentMode: true }).catch((e) =>
    console.log('❌ [ChatMediaBar] endRecordingMode error:', e?.message),
  );

/** Play/pause + duration for a not-yet-sent recording, so the trainer can
 * listen back before deciding to send or discard it. */
const RecordingPreview: React.FC<{
  uri: string;
  durationMs: number;
  onDiscard: () => void;
  onSend: () => void;
}> = ({ uri, durationMs, onDiscard, onSend }) => {
  const { colors } = useTheme();
  const player = useAudioPlayer({ uri });
  const status = useAudioPlayerStatus(player);
  const total = status.duration || durationMs / 1000;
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
    <View style={styles.previewRow}>
      <TouchableOpacity
        onPress={onDiscard}
        style={styles.previewIconBtn}
        accessibilityRole="button"
        accessibilityLabel="Избриши снимка"
      >
        <Trash2 size={18} color={colors.error} />
      </TouchableOpacity>

      <Pressable
        onPress={toggle}
        style={[styles.previewPlayBtn, { borderColor: colors.primary }]}
        accessibilityRole="button"
        accessibilityLabel={status.playing ? 'Паузирај' : 'Пушти'}
      >
        {status.playing ? <Pause size={16} color={colors.primary} /> : <Play size={16} color={colors.primary} />}
      </Pressable>

      <View style={styles.previewBarWrap}>
        <View style={[styles.previewBar, { backgroundColor: colors.border }]}>
          <View style={[styles.previewBarFill, { backgroundColor: colors.primary, width: `${progress * 100}%` }]} />
        </View>
        <Text style={[styles.previewTime, { color: colors.textMuted }]}>
          {status.playing || current > 0 ? `${fmt(current)} / ${fmt(total)}` : fmt(total)}
        </Text>
      </View>

      <TouchableOpacity
        onPress={onSend}
        style={[styles.previewSendBtn, { backgroundColor: colors.primary }]}
        accessibilityRole="button"
        accessibilityLabel="Испрати гласовна порака"
      >
        <Send size={16} color={colors.onPrimary} />
      </TouchableOpacity>
    </View>
  );
};

export const ChatMediaBar: React.FC<{
  userId: string;
  onSend: (media: ChatMediaResult) => void | Promise<void>;
  disabled?: boolean;
  /** Fires true while the listen-back preview is showing (needs the full
   * composer width), false once it's dismissed · lets the parent hide the
   * text input/send button instead of squeezing everything into one row. */
  onPreviewActiveChange?: (active: boolean) => void;
}> = ({ userId, onSend, disabled, onPreviewActiveChange }) => {
  const { colors } = useTheme();
  const [busy, setBusy] = useState(false);
  const [pct, setPct] = useState(0);
  const [recording, setRecording] = useState(false);
  // Set once recording stops · shows the listen-back preview instead of
  // sending immediately. Cleared on discard or after a successful send.
  const [preview, setPreviewState] = useState<{ uri: string; durationMs: number } | null>(null);
  const setPreview = (next: { uri: string; durationMs: number } | null) => {
    setPreviewState(next);
    onPreviewActiveChange?.(next !== null);
  };
  const recorder = useAudioRecorder(RecordingPresets.HIGH_QUALITY);
  const recStartRef = useRef(0);
  const recordingModeRef = useRef(false);

  const leaveRecordingMode = async () => {
    if (!recordingModeRef.current) return;
    recordingModeRef.current = false;
    await endRecordingMode();
  };

  // Leaving the chat mid-recording: the recorder stops itself on unmount,
  // the audio mode does not.
  useEffect(
    () => () => {
      void leaveRecordingMode();
    },
    [],
  );

  const upload = async (
    uri: string,
    type: ChatMediaType,
    opts?: { mime?: string; durationMs?: number; width?: number; height?: number },
  ) => {
    console.log('🎬 [ChatMediaBar] upload()', { type, opts });
    setBusy(true);
    setPct(0);
    const res = await uploadChatMedia(uri, userId, type, {
      ...opts,
      onProgress: setPct,
    });
    setBusy(false);
    console.log('🎬 [ChatMediaBar] upload() result', { success: res.success, error: res.error });
    if (res.success && res.media) {
      await onSend(res.media);
    } else {
      Alert.alert('Грешка', res.error ?? 'Прикачувањето не успеа.');
    }
  };

  const pickMedia = async () => {
    if (busy || recording) return;
    console.log('🎬 [ChatMediaBar] pickMedia: requesting permission…');
    const perm = await ImagePicker.requestMediaLibraryPermissionsAsync();
    console.log('🎬 [ChatMediaBar] permission granted=', perm.granted);
    if (!perm.granted) {
      Alert.alert('Дозвола', 'Дозволете пристап до галеријата за да испратите слика или видео.');
      return;
    }
    const result = await ImagePicker.launchImageLibraryAsync({
      mediaTypes: ['images', 'videos'],
      quality: 0.7,
      videoMaxDuration: 60,
    });
    console.log('🎬 [ChatMediaBar] picker canceled=', result.canceled, 'n=', result.assets?.length);
    if (result.canceled || !result.assets?.length) return;
    const a = result.assets[0];
    console.log('🎬 [ChatMediaBar] asset', {
      type: a.type,
      mime: a.mimeType,
      fileSize: (a as any).fileSize,
      duration: a.duration,
    });
    const type: ChatMediaType = a.type === 'video' ? 'video' : 'image';
    await upload(a.uri, type, {
      mime: a.mimeType,
      width: a.width,
      height: a.height,
      durationMs: a.duration ? Math.round(a.duration) : undefined,
    });
  };

  const startRecording = async () => {
    if (busy) return;
    try {
      console.log('🎤 [ChatMediaBar] requesting mic permission…');
      const perm = await AudioModule.requestRecordingPermissionsAsync();
      console.log('🎤 [ChatMediaBar] mic granted=', perm.granted);
      if (!perm.granted) {
        Alert.alert('Дозвола', 'Дозволете пристап до микрофонот за да снимите гласовна порака.');
        return;
      }
      recordingModeRef.current = true;
      await setAudioModeAsync({ allowsRecording: true, playsInSilentMode: true });
      await recorder.prepareToRecordAsync();
      recorder.record();
      recStartRef.current = Date.now();
      setRecording(true);
      console.log('🎤 [ChatMediaBar] recording started');
    } catch (e: any) {
      console.log('❌ [ChatMediaBar] startRecording error:', e?.name, e?.message);
      await leaveRecordingMode();
      Alert.alert('Грешка', 'Не може да се пристапи до микрофонот.');
    }
  };

  const stopRecording = async () => {
    try {
      await recorder.stop();
      setRecording(false);
      // Before the listen-back preview, so it already plays on the speaker.
      await leaveRecordingMode();
      const durationMs = Date.now() - recStartRef.current;
      const uri = recorder.uri;
      console.log('🎤 [ChatMediaBar] recording stopped, uri=', uri?.slice(0, 60), 'durMs=', durationMs);
      if (uri) setPreview({ uri, durationMs });
      else Alert.alert('Грешка', 'Снимката е празна.');
    } catch (e: any) {
      console.log('❌ [ChatMediaBar] stopRecording error:', e?.name, e?.message);
      setRecording(false);
      await leaveRecordingMode();
      Alert.alert('Грешка', 'Снимањето не успеа.');
    }
  };

  const discardPreview = () => setPreview(null);

  const sendPreview = async () => {
    if (!preview) return;
    const { uri, durationMs } = preview;
    setPreview(null);
    await upload(uri, 'audio', { mime: 'audio/m4a', durationMs });
  };

  if (busy) {
    return (
      <View style={styles.uploadingPill}>
        <ActivityIndicator size="small" color={colors.primary} />
        <Text style={[styles.uploadingText, { color: colors.primary }]}>{pct}%</Text>
      </View>
    );
  }

  if (preview) {
    return (
      <RecordingPreview
        uri={preview.uri}
        durationMs={preview.durationMs}
        onDiscard={discardPreview}
        onSend={sendPreview}
      />
    );
  }

  return (
    <View style={styles.row}>
      <TouchableOpacity
        style={styles.btn}
        onPress={pickMedia}
        disabled={disabled || recording}
        activeOpacity={0.7}
        accessibilityLabel="Прикачи слика или видео"
      >
        <Paperclip size={20} color={colors.gray} />
      </TouchableOpacity>

      <TouchableOpacity
        style={[styles.btn, recording && { backgroundColor: colors.error, borderRadius: 18 }]}
        onPress={recording ? stopRecording : startRecording}
        activeOpacity={0.7}
        accessibilityLabel={recording ? 'Запри снимање' : 'Сними гласовна порака'}
      >
        {recording ? (
          <Square size={18} color={colors.onPrimary} />
        ) : (
          <Mic size={20} color={colors.gray} />
        )}
      </TouchableOpacity>
    </View>
  );
};

const styles = StyleSheet.create({
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: SPACING.xs,
  },
  btn: {
    width: 36,
    height: 36,
    alignItems: 'center',
    justifyContent: 'center',
  },
  uploadingPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: SPACING.xs,
    paddingHorizontal: SPACING.sm,
    height: 36,
  },
  uploadingText: {
    fontFamily: FONTS.bodyMedium,
    fontSize: FONTS.sizes.sm,
    minWidth: 34,
  },
  previewRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: SPACING.xs,
    flex: 1,
  },
  previewIconBtn: {
    width: 32,
    height: 32,
    alignItems: 'center',
    justifyContent: 'center',
  },
  previewPlayBtn: {
    width: 30,
    height: 30,
    borderRadius: 15,
    borderWidth: 1.5,
    alignItems: 'center',
    justifyContent: 'center',
  },
  previewBarWrap: {
    flex: 1,
    minWidth: 60,
    gap: 4,
  },
  previewBar: {
    height: 4,
    borderRadius: 2,
    overflow: 'hidden',
  },
  previewBarFill: {
    height: '100%',
    borderRadius: 2,
  },
  previewTime: {
    fontFamily: FONTS.body,
    fontSize: FONTS.sizes.xs,
    fontVariant: ['tabular-nums'],
  },
  previewSendBtn: {
    width: 32,
    height: 32,
    borderRadius: 16,
    alignItems: 'center',
    justifyContent: 'center',
  },
});

export default ChatMediaBar;
