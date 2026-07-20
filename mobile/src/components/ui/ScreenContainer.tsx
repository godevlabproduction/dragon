import React, { ReactNode, useMemo, useRef, useState } from 'react';
import {
  Animated,
  Platform,
  ScrollView,
  StyleSheet,
  View,
  ActivityIndicator,
  Text,
  TouchableOpacity,
} from 'react-native';
import { SafeAreaView, useSafeAreaInsets } from 'react-native-safe-area-context';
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

const androidBlur =
  Platform.OS === 'android' ? { experimentalBlurMethod: 'dimezisBlurView' as const } : {};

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
}) => {
  const { colors, isDark } = useTheme();
  const styles = useMemo(() => makeStyles(colors, isDark), [colors, isDark]);
  const hasGlassHeader = withHeader || stackTitle != null;
  const usesRenderProp = typeof children === 'function';
  const ContentWrapper = scrollable ? ScrollView : View;
  const insets = useSafeAreaInsets();
  // Measured height of the header (includes the status-bar inset). Content is
  // padded by the measured value so it can never overlap, at any font scale.
  const [headerHeight, setHeaderHeight] = useState(HEADER_HEIGHT_FALLBACK + insets.top);
  const contentOffset = Math.max(headerHeight - insets.top, 0);
  const headerInset = hasGlassHeader ? contentOffset + 6 : 0;

  // Seamless at rest, glass on scroll: the frosted band's opacity tracks the
  // scroll position (0 at top → 1 once content is under the header).
  const scrollY = useRef(new Animated.Value(0)).current;
  const onScroll = useMemo(
    () =>
      Animated.event([{ nativeEvent: { contentOffset: { y: scrollY } } }], {
        useNativeDriver: false,
      }),
    [scrollY]
  );
  const glassOpacity = scrollY.interpolate({
    inputRange: [0, GLASS_FADE_DISTANCE],
    outputRange: [0, 1],
    extrapolate: 'clamp',
  });

  const scrollProps =
    scrollable && hasGlassHeader ? { onScroll, scrollEventThrottle: 16 } : {};

  return (
    <View style={styles.root}>
      <AmbientBackground />
      <SafeAreaView style={styles.safe} edges={['top', 'left', 'right']}>
        <ContentWrapper
          {...scrollProps}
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
              onScroll,
              scrollEventThrottle: 16,
            })
          ) : (
            children
          )}
        </ContentWrapper>

        {hasGlassHeader && (
          <View
            style={styles.headerOverlay}
            pointerEvents="box-none"
            onLayout={e => setHeaderHeight(e.nativeEvent.layout.height)}
          >
            {/* Frosted blue-glass band — invisible at rest, fades in on scroll. */}
            <Animated.View
              style={[StyleSheet.absoluteFill, { opacity: glassOpacity }]}
              pointerEvents="none"
            >
              <BlurView tint={isDark ? 'dark' : 'light'} intensity={65} {...androidBlur} style={StyleSheet.absoluteFill} />
              <View style={[StyleSheet.absoluteFill, styles.headerTint]} />
              <View style={styles.headerHairline} />
            </Animated.View>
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
    backgroundColor: isDark ? 'rgba(24,28,34,0.5)' : 'rgba(238,241,246,0.6)',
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
