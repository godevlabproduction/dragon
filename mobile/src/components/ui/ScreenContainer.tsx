import React, { ReactNode, useMemo, useState } from 'react';
import {
  Platform,
  StyleSheet,
  View,
  ActivityIndicator,
  Text,
  TouchableOpacity,
} from 'react-native';
import { KeyboardAvoidingView } from './KeyboardAvoidingView';
import { SafeAreaView, useSafeAreaInsets } from 'react-native-safe-area-context';
import Reanimated, {
  useSharedValue,
  useAnimatedScrollHandler,
  useAnimatedStyle,
  interpolate,
  Extrapolation,
} from 'react-native-reanimated';
import { BlurView } from 'expo-blur';
import { AmbientBackground } from './Glass';
import { AppHeader } from './AppHeader';
import { StackHeader } from './StackHeader';
import { DOCK_CLEARANCE } from '../navigation/BottomBar';
import { FONTS } from '../../utils/constants';
import { useTheme } from '../../theme/ThemeContext';
import type { AppColors } from '../../theme/palettes';

/** Fallback until the real header height is measured (onLayout). */
const HEADER_HEIGHT_FALLBACK = 56;

/** Fade the header glass in over this much scroll (px). */
const GLASS_FADE_DISTANCE = 44;

// Android's Dimezis live blur re-captures the hierarchy every frame · visible
// jank + a shifting blue wash on the frost band. Android skips the BlurView
// and relies on the (now stronger) solid header tint; iOS keeps real blur.
const IS_ANDROID = Platform.OS === 'android';

/**
 * Passed to a render-prop child so a screen's own list can (a) pad its first
 * item below the header and (b) drive the seamless→glass header transition
 * from its scroll position.
 */
export interface HeaderScroll {
  headerInset: number;
  onScroll: (e: any) => void;
  scrollEventThrottle: number;
}

interface ScreenContainerProps {
  /** Plain content, OR a render-prop receiving header/scroll wiring so an own
   *  FlatList scrolls UNDER the header and animates it. */
  children: ReactNode | ((h: HeaderScroll) => ReactNode);
  loading?: boolean;
  error?: string | null;
  onRetry?: () => void;
  scrollable?: boolean;
  /** Tab screens scroll under the floating dock and need bottom clearance;
   *  stack screens (no dock) should pass false. */
  hasDock?: boolean;
  /** Tab screens render the shared AppHeader (fixed above the scroll). */
  withHeader?: boolean;
  /** Detail/stack screens: render the shared StackHeader (back arrow + this
   *  title) as the fixed header; content scrolls under it. */
  stackTitle?: string;
  /** Optional right-side node for the StackHeader (e.g. an action icon). */
  headerRight?: ReactNode;
  /** Pull-to-refresh control for scrollable screens (U38). */
  refreshControl?: React.ReactElement;
}

export const ScreenContainer: React.FC<ScreenContainerProps> = ({
  children,
  loading,
  error,
  onRetry,
  scrollable = true,
  hasDock = true,
  withHeader = false,
  stackTitle,
  headerRight,
  refreshControl,
}) => {
  const { colors, isDark } = useTheme();
  const styles = useMemo(() => makeStyles(colors, isDark), [colors, isDark]);
  const hasGlassHeader = withHeader || stackTitle != null;
  const usesRenderProp = typeof children === 'function';
  const ContentWrapper: any = scrollable ? Reanimated.ScrollView : View;
  const insets = useSafeAreaInsets();
  // Measured height of the header (includes the status-bar inset). Content is
  // padded by the measured value so it can never overlap, at any font scale.
  const [headerHeight, setHeaderHeight] = useState(HEADER_HEIGHT_FALLBACK + insets.top);
  const contentOffset = Math.max(headerHeight - insets.top, 0);
  const headerInset = hasGlassHeader ? contentOffset + 6 : 0;

  // Seamless at rest, glass on scroll. Runs entirely on the UI thread via a
  // Reanimated worklet · the old JS-thread Animated.event (useNativeDriver:
  // false) paid a bridge hop ~60×/sec on every screen (P32).
  const scrollY = useSharedValue(0);
  const onScroll = useAnimatedScrollHandler(e => {
    scrollY.value = e.contentOffset.y;
  });
  // Render-prop children attach scrolling to their OWN (plain) FlatList · a
  // worklet handler there is not callable in release ("Object is not a
  // function" on the first scroll event). Hand them a plain JS handler that
  // writes the same shared value instead.
  const onScrollJS = React.useCallback(
    (e: any) => {
      scrollY.value = e.nativeEvent.contentOffset.y;
    },
    [scrollY]
  );
  const glassStyle = useAnimatedStyle(() => ({
    opacity: interpolate(scrollY.value, [0, GLASS_FADE_DISTANCE], [0, 1], Extrapolation.CLAMP),
  }));

  const scrollProps =
    scrollable && hasGlassHeader ? { onScroll, scrollEventThrottle: 16 } : {};

  return (
    <View style={styles.root}>
      <AmbientBackground />
      <SafeAreaView style={styles.safe} edges={['top', 'left', 'right']}>
        <KeyboardAvoidingView style={styles.flex} behavior={Platform.OS === 'ios' ? 'padding' : 'height'}>
        <ContentWrapper
          {...scrollProps}
          {...(scrollable && refreshControl ? { refreshControl } : {})}
          style={[
            styles.content,
            hasGlassHeader && !scrollable && !usesRenderProp && { paddingTop: contentOffset },
          ]}
          contentContainerStyle={
            scrollable
              ? [
                  styles.scrollContent,
                  hasGlassHeader && { paddingTop: headerInset },
                  hasDock && { paddingBottom: DOCK_CLEARANCE },
                ]
              : undefined
          }
        >
          {loading ? (
            <View style={styles.stateWrapper}>
              <ActivityIndicator size="large" color={colors.primary} />
              <Text style={styles.stateText}>Вчитување...</Text>
            </View>
          ) : error ? (
            <View style={styles.stateWrapper}>
              <Text style={styles.stateText}>Се случи грешка</Text>
              <Text style={styles.errorMessage}>{error}</Text>
              {onRetry && (
                <TouchableOpacity onPress={onRetry} style={styles.retryButton}>
                  <Text style={styles.retryText}>Обиди се повторно</Text>
                </TouchableOpacity>
              )}
            </View>
          ) : usesRenderProp ? (
            (children as (h: HeaderScroll) => ReactNode)({
              headerInset,
              onScroll: onScrollJS,
              scrollEventThrottle: 16,
            })
          ) : (
            children
          )}
        </ContentWrapper>
        </KeyboardAvoidingView>

        {hasGlassHeader && (
          <View
            style={styles.headerOverlay}
            pointerEvents="box-none"
            onLayout={e => setHeaderHeight(e.nativeEvent.layout.height)}
          >
            {/* Frosted blue-glass band · invisible at rest, fades in on scroll. */}
            <Reanimated.View
              style={[StyleSheet.absoluteFill, glassStyle]}
              pointerEvents="none"
            >
              {!IS_ANDROID && (
                <BlurView tint={isDark ? 'dark' : 'light'} intensity={65} style={StyleSheet.absoluteFill} />
              )}
              <View style={[StyleSheet.absoluteFill, styles.headerTint]} />
              <View style={styles.headerHairline} />
            </Reanimated.View>
            {/* Header content sits on the gradient at rest, on the glass when scrolled. */}
            <View style={{ paddingTop: insets.top }}>
              {withHeader ? <AppHeader /> : <StackHeader title={stackTitle!} right={headerRight} />}
            </View>
          </View>
        )}
      </SafeAreaView>
    </View>
  );
};

const makeStyles = (c: AppColors, isDark: boolean) => StyleSheet.create({
  root: {
    flex: 1,
    backgroundColor: c.background,
  },
  safe: {
    flex: 1,
    backgroundColor: 'transparent',
  },
  flex: {
    flex: 1,
  },
  content: {
    flex: 1,
  },
  scrollContent: {
    paddingHorizontal: 20,
    paddingVertical: 20,
  },
  headerOverlay: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
  },
  // Plain neutral glass frost (only visible once scrolled).
  headerTint: {
    // Android has no blur behind this, so the tint alone must carry legibility.
    backgroundColor: IS_ANDROID
      ? (isDark ? 'rgba(19, 22, 28, 0.92)' : 'rgba(238, 241, 246, 0.94)')
      : (isDark ? 'rgba(24, 28, 34, 0.5)' : 'rgba(238, 241, 246, 0.6)'),
  },
  headerHairline: {
    position: 'absolute',
    left: 0,
    right: 0,
    bottom: 0,
    height: StyleSheet.hairlineWidth,
    backgroundColor: c.border,
  },
  stateWrapper: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    padding: 20,
  },
  stateText: {
    marginTop: 16,
    fontSize: 16,
    fontFamily: FONTS.headingMedium,
    color: c.text,
  },
  errorMessage: {
    marginTop: 8,
    fontFamily: FONTS.body,
    color: c.textMuted,
    textAlign: 'center',
  },
  retryButton: {
    marginTop: 16,
    paddingHorizontal: 20,
    paddingVertical: 10,
    borderRadius: 999,
    backgroundColor: c.primary,
  },
  retryText: {
    color: c.onPrimary,
    fontFamily: FONTS.bodyBold,
  },
});
