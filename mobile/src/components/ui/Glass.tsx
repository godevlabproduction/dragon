/**
 * Glass primitives · the app's "liquid glass" material system.
 *
 * GlassSurface: real backdrop blur on iOS/web AND Android (via expo-blur's
 * Dimezis method). Falls back to a solid frosted tint when the OS refuses
 * blur · i.e. iOS "Reduce Transparency" is on (UIVisualEffectView blur is
 * disabled system-wide) · so those users get a clean card instead of a
 * near-invisible one. The 1px top-edge highlight is what visually sells
 * "glass" · do not remove it.
 *
 * AmbientBackground: a deep blue-black vertical gradient. Blur is invisible
 * over a flat color; every screen needs this behind it so glass surfaces
 * have tonal variation to refract.
 */

import React, { ReactNode, useEffect, useState } from 'react';
import {
  View,
  StyleSheet,
  Platform,
  ViewStyle,
  StyleProp,
  AccessibilityInfo,
} from 'react-native';
import { KeyboardAvoidingView } from './KeyboardAvoidingView';
import { BlurView } from 'expo-blur';
import { LinearGradient } from 'expo-linear-gradient';
import { useTheme } from '../../theme/ThemeContext';

// iOS disables UIVisualEffectView blur entirely when Reduce Transparency is
// on (Settings > Accessibility > Display & Text Size). expo-blur then renders
// nothing, so we must detect it and paint a solid fallback instead. iOS-only
// signal; Android/web resolve to false and use their own blur path.
const useReduceTransparency = (): boolean => {
  const [reduce, setReduce] = useState(false);
  useEffect(() => {
    let mounted = true;
    AccessibilityInfo.isReduceTransparencyEnabled?.().then((v) => {
      if (mounted) setReduce(v);
    });
    const sub = AccessibilityInfo.addEventListener('reduceTransparencyChanged', setReduce);
    return () => {
      mounted = false;
      sub?.remove();
    };
  }, []);
  return reduce;
};

// Real backdrop blur on Android needs expo-blur's Dimezis method; on iOS/web
// Blur tint follows the theme (dark ↔ light); no iOS system material · those
// carry a gray vibrancy veil we don't want. Intensity per call site controls
// how see-through it is.

interface GlassSurfaceProps {
  children?: ReactNode;
  style?: StyleProp<ViewStyle>;
  /** Blur strength on iOS/web. */
  intensity?: number;
  /** Skip the light-catch border (e.g. when the parent draws its own). */
  borderless?: boolean;
}

export const GlassSurface: React.FC<GlassSurfaceProps> = ({
  children,
  style,
  intensity = 50,
  borderless = false,
}) => {
  // Android's Dimezis live blur re-captures the view hierarchy every frame -
  // visible lag on mid-range devices and a shifting blue wash. Android gets
  // the fast solid frosted fallback; live blur is iOS/web only.
  const reduce = useReduceTransparency();
  const canBlur = Platform.OS !== 'android' && !reduce;
  const { isDark } = useTheme();

  return (
    <View
      style={[
        styles.surface,
        !borderless && (isDark ? styles.lightCatch : styles.lightCatchLight),
        style,
      ]}
    >
      {canBlur ? (
        <>
          <BlurView
            tint={isDark ? 'dark' : 'light'}
            intensity={intensity}
            style={StyleSheet.absoluteFill}
          />
          {/* Android's Dimezis blur is lighter than an iOS material, so it
              still needs a faint tint for depth + text legibility. iOS gets
              none · the system material already reads correctly. */}
          {Platform.OS === 'android' && (
            <View style={[StyleSheet.absoluteFill, isDark ? styles.innerTint : styles.innerTintLight]} />
          )}
        </>
      ) : (
        <View style={[StyleSheet.absoluteFill, isDark ? styles.solidFallback : styles.solidFallbackLight]} />
      )}
      {children}
    </View>
  );
};

/**
 * GlassSheet · blurred bottom-sheet material (modals/composers).
 * Always lives inside a Modal, so Android uses an opaque sheet: Dimezis blur
 * captures nothing across the separate modal window. iOS falls back to opaque
 * too when Reduce Transparency is on.
 */
export const GlassSheet: React.FC<{ children?: ReactNode; style?: StyleProp<ViewStyle> }> = ({
  children,
  style,
}) => {
  const canBlur = Platform.OS !== 'android' && !useReduceTransparency();
  const { isDark } = useTheme();
  const scrim = isDark
    ? canBlur
      ? 'rgba(14,18,25,0.35)'
      : '#181C22'
    : canBlur
      ? 'rgba(255,255,255,0.55)'
      : '#FFFFFF';
  return (
    // Keyboard handling for every sheet in the app: iOS needs the sheet padded
    // above the keyboard (Android resizes the window itself · default
    // softwareKeyboardLayoutMode "resize", KAV would double-shift there).
    <KeyboardAvoidingView
      behavior={Platform.OS === 'ios' ? 'padding' : 'height'}
      enabled={Platform.OS === 'ios'}
    >
      <View style={[isDark ? styles.sheet : styles.sheetLight, style]}>
        {canBlur && (
          <BlurView tint={isDark ? 'dark' : 'light'} intensity={80} style={StyleSheet.absoluteFill} />
        )}
        {/* Lighter scrim over the iOS material so it still reads as glass; opaque
            only when there's no blur (Android / Reduce Transparency). */}
        <View style={[StyleSheet.absoluteFill, { backgroundColor: scrim }]} />
        {children}
      </View>
    </KeyboardAvoidingView>
  );
};

export const AmbientBackground: React.FC = () => {
  const { isDark } = useTheme();
  return (
    <View style={StyleSheet.absoluteFill} pointerEvents="none">
      <LinearGradient
        colors={isDark ? ['#0C1523', '#10151B', '#131313'] : ['#EEF2F8', '#E9EDF4', '#E4E9F1']}
        locations={[0, 0.45, 1]}
        style={StyleSheet.absoluteFill}
      />
    </View>
  );
};

const styles = StyleSheet.create({
  surface: {
    overflow: 'hidden',
    backgroundColor: 'transparent',
  },
  lightCatch: {
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.08)',
    borderTopColor: 'rgba(255,255,255,0.20)',
  },
  lightCatchLight: {
    borderWidth: 1,
    borderColor: 'rgba(15,25,45,0.10)',
    borderTopColor: 'rgba(15,25,45,0.06)',
  },
  solidFallback: {
    backgroundColor: 'rgba(24,28,34,0.92)',
  },
  solidFallbackLight: {
    backgroundColor: 'rgba(255,255,255,0.92)',
  },
  innerTint: {
    backgroundColor: 'rgba(14,18,24,0.22)',
  },
  innerTintLight: {
    backgroundColor: 'rgba(255,255,255,0.28)',
  },
  sheet: {
    overflow: 'hidden',
    borderTopLeftRadius: 28,
    borderTopRightRadius: 28,
    borderWidth: 1,
    borderBottomWidth: 0,
    borderColor: 'rgba(255,255,255,0.09)',
    borderTopColor: 'rgba(255,255,255,0.22)',
  },
  sheetLight: {
    overflow: 'hidden',
    borderTopLeftRadius: 28,
    borderTopRightRadius: 28,
    borderWidth: 1,
    borderBottomWidth: 0,
    borderColor: 'rgba(15,25,45,0.10)',
    borderTopColor: 'rgba(15,25,45,0.06)',
  },
});
