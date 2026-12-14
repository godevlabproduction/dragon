/**
 * VideoViewerModal · full-screen player for a chat video opened from the
 * media gallery. Same scrim and close button as ImageViewerModal; the player
 * sits below the button so the native controls stay reachable.
 *
 * Mount it only while a video is open: the player is created (and starts
 * loading) with the component and is released when it unmounts.
 */

import React from 'react';
import { Modal, StyleSheet, View } from 'react-native';
import { useVideoPlayer, VideoView } from 'expo-video';
import { X } from 'lucide-react-native';
import IconButton from '../common/IconButton';

export const VideoViewerModal: React.FC<{ uri: string; onClose: () => void }> = ({ uri, onClose }) => {
  const player = useVideoPlayer(uri, (p) => {
    p.loop = false;
    p.play();
  });

  return (
    <Modal visible transparent animationType="fade" onRequestClose={onClose}>
      <View style={styles.root}>
        <VideoView style={styles.video} player={player} nativeControls contentFit="contain" />
        <View style={styles.close}>
          <IconButton label="Затвори" onPress={onClose} size={40}>
            <X size={24} color="#FFFFFF" />
          </IconButton>
        </View>
      </View>
    </Modal>
  );
};

const styles = StyleSheet.create({
  root: {
    flex: 1,
    backgroundColor: '#000',
    paddingTop: 104,
    paddingBottom: 40,
  },
  video: {
    flex: 1,
  },
  close: {
    position: 'absolute',
    top: 54,
    right: 18,
  },
});

export default VideoViewerModal;
