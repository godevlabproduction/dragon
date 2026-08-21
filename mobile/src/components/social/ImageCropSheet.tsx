/**
 * ImageCropSheet · full-screen interactive crop: pinch to zoom, drag to
 * reposition the photo behind a fixed crop window at the target aspect
 * ratio. The user decides exactly where the frame sits, then "Готово"
 * bakes it via expo-image-manipulator using the live pan/zoom transform.
 */

import React, { useState } from 'react';
import { Modal, View, Text, StyleSheet, useWindowDimensions } from 'react-native';
import { Image } from 'expo-image';
import * as ImageManipulator from 'expo-image-manipulator';
import { X, Check } from 'lucide-react-native';
import { Gesture, GestureDetector, GestureHandlerRootView } from 'react-native-gesture-handler';
import Reanimated, {
  useAnimatedStyle,
  useSharedValue,
  withSpring,
} from 'react-native-reanimated';
import IconButton from '../common/IconButton';
import { useTheme } from '../../theme/ThemeContext';

const SPRING = { damping: 20, stiffness: 200 };
const MAX_ZOOM = 4;

interface ImageCropSheetProps {
  visible: boolean;
  uri: string;
  imageWidth: number;
  imageHeight: number;
  /** width / height of the target crop window. */
  ratio: number;
  onCancel: () => void;
  onConfirm: (croppedUri: string) => void;
}

export const ImageCropSheet: React.FC<ImageCropSheetProps> = ({
  visible,
  uri,
  imageWidth,
  imageHeight,
  ratio,
  onCancel,
  onConfirm,
}) => {
  const { colors } = useTheme();
  const { width: screenW, height: screenH } = useWindowDimensions();
  const [processing, setProcessing] = useState(false);

  // Crop window: as wide as the screen allows (with margin), height derived
  // from the target ratio, capped so it never exceeds the visible area.
  const cropW = screenW - 32;
  const cropH = Math.min(cropW / ratio, screenH * 0.62);
  const winLeft = (screenW - cropW) / 2;
  const winTop = (screenH - cropH) / 2;

  // "Cover" scale · the smallest scale at which the image fully fills the
  // crop window with no gaps, before the user pinches in any further.
  const coverScale = Math.max(cropW / imageWidth, cropH / imageHeight);
  const dispW0 = imageWidth * coverScale;
  const dispH0 = imageHeight * coverScale;

  const scale = useSharedValue(1);
  const savedScale = useSharedValue(1);
  const tx = useSharedValue(0);
  const ty = useSharedValue(0);
  const savedTx = useSharedValue(0);
  const savedTy = useSharedValue(0);

  // Must be a worklet itself · called from inside the pan/pinch gesture
  // worklets below, and a plain (non-worklet) function invoked from a
  // worklet crashes the whole native runtime, not just this component.
  const clamp = (v: number, min: number, max: number) => {
    'worklet';
    return Math.min(max, Math.max(min, v));
  };

  // Keep the crop window fully covered by the image at all times · bounds
  // recompute on every gesture frame using the CURRENT scale.
  const clampTranslate = () => {
    'worklet';
    const dispW = dispW0 * scale.value;
    const dispH = dispH0 * scale.value;
    const maxTx = Math.max(0, (dispW - cropW) / 2);
    const maxTy = Math.max(0, (dispH - cropH) / 2);
    tx.value = clamp(tx.value, -maxTx, maxTx);
    ty.value = clamp(ty.value, -maxTy, maxTy);
  };

  const pinch = Gesture.Pinch()
    .onUpdate(e => {
      scale.value = clamp(savedScale.value * e.scale, 1, MAX_ZOOM);
      clampTranslate();
    })
    .onEnd(() => {
      savedScale.value = scale.value;
      savedTx.value = tx.value;
      savedTy.value = ty.value;
    });

  const pan = Gesture.Pan()
    .onUpdate(e => {
      tx.value = savedTx.value + e.translationX;
      ty.value = savedTy.value + e.translationY;
      clampTranslate();
    })
    .onEnd(() => {
      savedTx.value = tx.value;
      savedTy.value = ty.value;
    });

  const composed = Gesture.Simultaneous(pinch, pan);

  const imageStyle = useAnimatedStyle(() => ({
    width: dispW0,
    height: dispH0,
    transform: [{ translateX: tx.value }, { translateY: ty.value }, { scale: scale.value }],
  }));

  const reset = () => {
    scale.value = withSpring(1, SPRING);
    tx.value = withSpring(0, SPRING);
    ty.value = withSpring(0, SPRING);
    savedScale.value = 1;
    savedTx.value = 0;
    savedTy.value = 0;
  };

  const handleCancel = () => {
    reset();
    onCancel();
  };

  const handleConfirm = async () => {
    setProcessing(true);
    try {
      const dispScale = coverScale * scale.value;
      const imageLeft = screenW / 2 + tx.value - dispW0 * scale.value / 2;
      const imageTop = screenH / 2 + ty.value - dispH0 * scale.value / 2;

      let originX = (winLeft - imageLeft) / dispScale;
      let originY = (winTop - imageTop) / dispScale;
      let width = cropW / dispScale;
      let height = cropH / dispScale;

      originX = clamp(originX, 0, Math.max(0, imageWidth - width));
      originY = clamp(originY, 0, Math.max(0, imageHeight - height));
      width = Math.min(width, imageWidth - originX);
      height = Math.min(height, imageHeight - originY);

      const result = await ImageManipulator.manipulateAsync(
        uri,
        [
          {
            crop: {
              originX: Math.round(originX),
              originY: Math.round(originY),
              width: Math.round(width),
              height: Math.round(height),
            },
          },
        ],
        { compress: 0.9, format: ImageManipulator.SaveFormat.JPEG }
      );
      reset();
      onConfirm(result.uri);
    } catch (err) {
      console.error('❌ Error cropping image:', err);
      handleCancel();
    } finally {
      setProcessing(false);
    }
  };

  return (
    <Modal visible={visible} animationType="fade" onRequestClose={handleCancel}>
      <GestureHandlerRootView style={styles.root}>
        <View style={styles.cropWindow}>
          <GestureDetector gesture={composed}>
            <View style={[StyleSheet.absoluteFillObject, styles.imageClip]}>
              <Reanimated.View style={imageStyle}>
                <Image source={{ uri }} style={StyleSheet.absoluteFillObject} contentFit="cover" />
              </Reanimated.View>
            </View>
          </GestureDetector>
        </View>

        {/* Mask everything outside the crop window. */}
        <View pointerEvents="none" style={[styles.mask, { top: 0, left: 0, right: 0, height: winTop }]} />
        <View pointerEvents="none" style={[styles.mask, { bottom: 0, left: 0, right: 0, top: winTop + cropH }]} />
        <View pointerEvents="none" style={[styles.mask, { top: winTop, left: 0, width: winLeft, height: cropH }]} />
        <View pointerEvents="none" style={[styles.mask, { top: winTop, right: 0, width: winLeft, height: cropH }]} />
        <View pointerEvents="none" style={[styles.windowBorder, { top: winTop, left: winLeft, width: cropW, height: cropH }]} />

        <View style={styles.header}>
          <IconButton label="Откажи" onPress={handleCancel}>
            <X size={22} color="#fff" />
          </IconButton>
          <Text style={styles.hint}>Помести и зумирај</Text>
          <IconButton label="Готово" onPress={handleConfirm} disabled={processing}>
            <Check size={22} color={processing ? 'rgba(255,255,255,0.4)' : colors.primary} />
          </IconButton>
        </View>
      </GestureHandlerRootView>
    </Modal>
  );
};

const styles = StyleSheet.create({
  root: {
    flex: 1,
    backgroundColor: '#000',
  },
  cropWindow: {
    ...StyleSheet.absoluteFillObject,
  },
  imageClip: {
    overflow: 'hidden',
    alignItems: 'center',
    justifyContent: 'center',
  },
  mask: {
    position: 'absolute',
    backgroundColor: 'rgba(0,0,0,0.72)',
  },
  windowBorder: {
    position: 'absolute',
    borderWidth: 2,
    borderColor: 'rgba(255,255,255,0.9)',
    borderRadius: 4,
  },
  header: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingTop: 54,
    paddingHorizontal: 16,
  },
  hint: {
    color: '#fff',
    fontSize: 13,
    fontWeight: '600',
  },
});

export default ImageCropSheet;
