/**
 * EmptyState Component
 *
 * Display when list/data is empty with optional action
 */

import React from 'react';
import { View, Text, StyleSheet, ViewStyle } from 'react-native';
import { Inbox } from 'lucide-react-native';
import { FONTS, SPACING } from '../../utils/constants';
import { useTheme } from '../../theme/ThemeContext';
import type { AppColors } from '../../theme/palettes';
import Button from './Button';

interface EmptyStateProps {
  /** @deprecated legacy emoji · prefer iconElement (lucide). */
  icon?: string;
  /** Optional custom icon element (e.g. a lucide-react-native icon) rendered instead of the emoji `icon`. */
  iconElement?: React.ReactNode;
  title: string;
  description?: string;
  actionLabel?: string;
  onAction?: () => void;
  style?: ViewStyle;
}

const EmptyState: React.FC<EmptyStateProps> = ({
  icon,
  iconElement,
  title,
  description,
  actionLabel,
  onAction,
  style,
}) => {
  const { colors } = useTheme();
  const styles = React.useMemo(() => makeStyles(colors), [colors]);
  return (
    <View style={[styles.container, style]}>
      {iconElement ? (
        <View style={styles.iconElementWrapper}>{iconElement}</View>
      ) : icon ? (
        <Text style={styles.icon}>{icon}</Text>
      ) : (
        <View style={styles.iconElementWrapper}>
          <Inbox size={34} color={colors.textMuted} />
        </View>
      )}
      <Text style={styles.title}>{title}</Text>
      {description && <Text style={styles.description}>{description}</Text>}
      {actionLabel && onAction && (
        <Button
          title={actionLabel}
          onPress={onAction}
          variant="primary"
          style={styles.button}
        />
      )}
    </View>
  );
};

const makeStyles = (c: AppColors) => StyleSheet.create({
  container: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
    padding: SPACING.xl,
  },
  icon: {
    fontSize: 64,
    marginBottom: SPACING.md,
  },
  iconElementWrapper: {
    marginBottom: SPACING.md,
  },
  title: {
    fontSize: FONTS.sizes.lg,
    fontFamily: FONTS.heading,
    color: c.text,
    textAlign: 'center',
    marginBottom: SPACING.sm,
  },
  description: {
    fontSize: FONTS.sizes.sm,
    color: c.textLight,
    textAlign: 'center',
    marginBottom: SPACING.lg,
  },
  button: {
    marginTop: SPACING.md,
  },
});

export default EmptyState;
