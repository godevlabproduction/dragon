/**
 * Global ErrorBoundary · the app-level last line of defense.
 *
 * Wraps the navigator (inside all providers) so an uncaught render error
 * shows a themed fallback instead of a white screen. "Обиди се повторно"
 * clears the error AND remounts the whole subtree via a fresh key, so
 * whatever state produced the crash is rebuilt from scratch.
 *
 * Also exports installUnhandledRejectionHandler(): on Hermes, unhandled
 * promise rejections are logged as warnings instead of surfacing as
 * red-box crashes in release builds. No-op on engines without the tracker.
 */

import React from 'react';
import { View, Text, StyleSheet, TouchableOpacity } from 'react-native';
import { AlertTriangle } from 'lucide-react-native';
import { AmbientBackground } from './ui/Glass';
import { FONTS, SPACING, BORDER_RADIUS } from '../utils/constants';
import { useTheme } from '../theme/ThemeContext';
import type { AppColors } from '../theme/palettes';
import { captureException } from '../services/errorReporting';

let rejectionHandlerInstalled = false;

/** Hermes-only: route unhandled promise rejections to console.warn. */
export const installUnhandledRejectionHandler = (): void => {
  if (rejectionHandlerInstalled) return;
  rejectionHandlerInstalled = true;
  const hermes = (globalThis as any)?.HermesInternal;
  if (typeof hermes?.enablePromiseRejectionTracker !== 'function') return;
  try {
    hermes.enablePromiseRejectionTracker({
      allRejections: true,
      onUnhandled: (_id: number, rejection: unknown) => {
        console.warn('⚠️ Unhandled promise rejection:', rejection);
        captureException(rejection);
      },
      onHandled: () => {},
    });
  } catch {
    // Tracker unsupported on this engine version · silently keep defaults.
  }
};

/** Hook-friendly fallback (the boundary itself must be a class). */
const ErrorFallback: React.FC<{ onReset: () => void }> = ({ onReset }) => {
  const { colors } = useTheme();
  const styles = React.useMemo(() => makeStyles(colors), [colors]);
  return (
    <View style={styles.root}>
      <AmbientBackground />
      <View style={styles.content}>
        <View style={styles.iconWrap}>
          <AlertTriangle size={30} color={colors.warning} />
        </View>
        <Text style={styles.title}>Нешто тргна наопаку</Text>
        <Text style={styles.message}>
          Се појави неочекувана грешка. Обидете се повторно, а ако продолжи, рестартирајте ја
          апликацијата.
        </Text>
        <TouchableOpacity
          style={styles.button}
          onPress={onReset}
          activeOpacity={0.85}
          accessibilityRole="button"
          accessibilityLabel="Обиди се повторно"
        >
          <Text style={styles.buttonText}>Обиди се повторно</Text>
        </TouchableOpacity>
      </View>
    </View>
  );
};

interface ErrorBoundaryProps {
  children: React.ReactNode;
}

interface ErrorBoundaryState {
  error: Error | null;
  /** Bumped on reset so children fully remount (fresh state). */
  resetKey: number;
}

export class ErrorBoundary extends React.Component<ErrorBoundaryProps, ErrorBoundaryState> {
  state: ErrorBoundaryState = { error: null, resetKey: 0 };

  static getDerivedStateFromError(error: Error): Partial<ErrorBoundaryState> {
    return { error };
  }

  componentDidCatch(error: Error, info: React.ErrorInfo) {
    console.error('❌ Global error boundary:', error, info.componentStack);
    captureException(error, { componentStack: info.componentStack });
  }

  handleReset = () => {
    this.setState(prev => ({ error: null, resetKey: prev.resetKey + 1 }));
  };

  render() {
    if (this.state.error) {
      return <ErrorFallback onReset={this.handleReset} />;
    }
    return <React.Fragment key={this.state.resetKey}>{this.props.children}</React.Fragment>;
  }
}

const makeStyles = (c: AppColors) => StyleSheet.create({
  root: {
    flex: 1,
    backgroundColor: c.background,
  },
  content: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    padding: SPACING.xl,
  },
  iconWrap: {
    width: 64,
    height: 64,
    borderRadius: 32,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: c.surfaceHigh,
    borderWidth: 1,
    borderColor: c.border,
    marginBottom: SPACING.md,
  },
  title: {
    fontFamily: FONTS.heading,
    fontSize: FONTS.sizes.xl,
    color: c.text,
    textAlign: 'center',
  },
  message: {
    fontFamily: FONTS.body,
    fontSize: FONTS.sizes.sm,
    color: c.textMuted,
    textAlign: 'center',
    marginTop: SPACING.sm,
    lineHeight: 20,
  },
  button: {
    marginTop: SPACING.lg,
    paddingHorizontal: SPACING.xl,
    paddingVertical: 12,
    borderRadius: BORDER_RADIUS.full,
    backgroundColor: c.primary,
  },
  buttonText: {
    fontFamily: FONTS.bodyBold,
    fontSize: FONTS.sizes.md,
    color: c.onPrimary,
  },
});

export default ErrorBoundary;
