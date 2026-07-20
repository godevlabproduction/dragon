/**
 * ErrorMessage Component
 *
 * Display error messages with retry option
 */

import React from 'react';
import { View, Text, StyleSheet, TouchableOpacity, ViewStyle } from 'react-native';
import { FONTS, SPACING, BORDER_RADIUS } from '../../utils/constants';
import { useTheme } from '../../theme/ThemeContext';
import type { AppColors } from '../../theme/palettes';

interface ErrorMessageProps {
  message: string;
  onRetry?: () => void;
  style?: ViewStyle;
}

const ErrorMessage: React.FC<ErrorMessageProps> = ({
  message,
  onRetry,
  style,
}) => {
  const { colors } = useTheme();
  const styles = React.useMemo(() => makeStyles(colors), [colors]);
  return (
    <View style={[styles.container, style]}>
      
      <Text style={styles.message}>{message}</Text>
      {onRetry && (
        <TouchableOpacity style={styles.retryButton} onPress={onRetry}>
          <Text style={styles.retryText}>Обиди се повторно</Text>
        </TouchableOpacity>
      )}
    </View>
  );
};

const makeStyles = (c: AppColors) => StyleSheet.create({
  container: {
    backgroundColor: c.surfaceHigh,
    borderWidth: 1,
    borderColor: c.error,
    borderRadius: BORDER_RADIUS.md,
    padding: SPACING.md,
    marginVertical: SPACING.md,
    alignItems: 'center',
  },
  icon: {
    fontSize: 32,
    marginBottom: SPACING.sm,
  },
  message: {
    fontSize: FONTS.sizes.sm,
    color: c.error,
    textAlign: 'center',
    marginBottom: SPACING.sm,
  },
  retryButton: {
    marginTop: SPACING.xs,
    paddingVertical: SPACING.xs,
    paddingHorizontal: SPACING.md,
  },
  retryText: {
    fontSize: FONTS.sizes.sm,
    fontWeight: FONTS.weights.semibold as any,
    color: c.primary,
  },
});

export default ErrorMessage;
