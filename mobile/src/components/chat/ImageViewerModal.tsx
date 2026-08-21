/**
 * ImageViewerModal · full-screen image viewer with pinch-zoom, pan,
 * double-tap zoom, and swipe-down to close. Built on react-native-gesture-
 * handler + Reanimated worklets so every gesture runs on the UI thread (P33),
 * replacing react-native-image-viewing (JS Animated + PanResponder).
 */

import React from 'react';
import { Modal, StyleSheet, useWindowDimensions, View } from 'react-native';
import { Image } from 'expo-image';
import { X } from 'lucide-react-native';
import { Gesture, GestureDetector, GestureHandlerRootView } from 'react-native-gesture-handler';
import Reanimated, {
  runOnJS,
  useAnimatedStyle,
  useSharedValue,
  withSpring,
  withTiming,
} from 'react-native-reanimated';
import IconButton from '../common/IconButton';

const SPRING = { damping: 20, stiffness: 200 };

export const ImageViewerModal: React.FC<{
  uri: string;
  visible: boolean;
  onClose: () => void;
}> = ({ uri, visible, onClose }) => {
  const { width, height } = useWindowDimensions();

  const scale = useSharedValue(1);
  const savedScale = useSharedValue(1);
  const tx = useSharedValue(0);
  const ty = useSharedValue(0);
  const savedTx = useSharedValue(0);
  const savedTy = useSharedValue(0);
  const bgOpacity = useSharedValue(1);

  const reset = () => {
    'worklet';
    scale.value = withSpring(1, SPRING);
    tx.value = withSpring(0, SPRING);
    ty.value = withSpring(0, SPRING);
    savedScale.value = 1;
    savedTx.value = 0;
    savedTy.value = 0;
    bgOpacity.value = withTiming(1);
  };

  const pinch = Gesture.Pinch()
    .onUpdate(e => {
      scale.value = Math.min(6, Math.max(0.8, savedScale.value * e.scale));
    })
    .onEnd(() => {
      if (scale.value < 1) reset();
      else savedScale.value = scale.value;
    });

  const pan = Gesture.Pan()
    .onUpdate(e => {
      tx.value = savedTx.value + e.translationX;
      ty.value = savedTy.value + e.translationY;
      if (savedScale.value <= 1) {
        // At rest scale, vertical drag is the dismiss gesture · fade the scrim.
        bgOpacity.value = Math.max(0.35, 1 - Math.abs(e.translationY) / (height * 0.6));
      }
    })
    .onEnd(e => {
      if (savedScale.value <= 1) {
        if (Math.abs(e.translationY) > 120 || Math.abs(e.velocityY) > 900) {
          runOnJS(onClose)();
          reset();
        } else {
          reset();
        }
        return;
      }
      savedTx.value = tx.value;
      savedTy.value = ty.value;
    });

  const doubleTap = Gesture.Tap()
    .numberOfTaps(2)
    .onEnd(() => {
      if (savedScale.value > 1) {
        reset();
      } else {
        scale.value = withSpring(2.4, SPRING);
        savedScale.value = 2.4;
      }
    });

  const composed = Gesture.Simultaneous(pinch, pan, doubleTap);

  const imgStyle = useAnimatedStyle(() => ({
    transform: [{ translateX: tx.value }, { translateY: ty.value }, { scale: scale.value }],
  }));
  const bgStyle = useAnimatedStyle(() => ({ opacity: bgOpacity.value }));

  return (
    <Modal visible={visible} transparent animationType="fade" onRequestClose={onClose}>
      <GestureHandlerRootView style={styles.flex}>
        <Reanimated.View style={[styles.backdrop, bgStyle]} />
        <GestureDetector gesture={composed}>
          <View style={styles.stage}>
            <Reanimated.View style={imgStyle}>
              <Image
                source={{ uri }}
                style={{ width, height: height * 0.82 }}
                contentFit="contain"
                cachePolicy="memory-disk"
              />
            </Reanimated.View>
          </View>
        </GestureDetector>
        <View style={styles.close}>
          <IconButton label="Затвори" onPress={onClose} size={40}>
            <X size={24} color="#FFFFFF" />
          </IconButton>
        </View>
      </GestureHandlerRootView>
    </Modal>
  );
};

const styles = StyleSheet.create({
  flex: { flex: 1 },
  backdrop: {
    ...StyleSheet.absoluteFillObject,
    backgroundColor: '#000',
  },
  stage: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  close: {
    position: 'absolute',
    top: 54,
    right: 18,
  },
});

export default ImageViewerModal;
