/**
 * SocialButton Component
 *
 * Button for social authentication (Google, Apple)
 */

import React from 'react';
import { TouchableOpacity, Text, StyleSheet, View, Alert } from 'react-native';
import { Chrome, Apple } from 'lucide-react-native';
import { FONTS, SPACING, SHADOWS } from '../../utils/constants';
import { useTheme } from '../../theme/ThemeContext';
import type { AppColors } from '../../theme/palettes';

interface SocialButtonProps {
  provider: 'google' | 'apple';
  onPress?: () => void;
  disabled?: boolean;
}

const SocialButton: React.FC<SocialButtonProps> = ({
  provider,
  onPress,
  disabled = false,
}) => {
  const { colors } = useTheme();
  const styles = React.useMemo(() => makeStyles(colors), [colors]);
  const handlePress = () => {
    if (onPress) {
      onPress();
    } else {
      // Default behavior: show "Coming Soon" alert
      Alert.alert(
        'Наскоро',
        `Најава со ${provider === 'google' ? 'Google' : 'Apple'} ќе биде достапна наскоро.`,
        [{ text: 'Во ред' }]
      );
    }
  };

  const getIcon = () => {
    if (provider === 'google') {
      return <Chrome size={20} color={colors.text} />;
    } else {
      return <Apple size={20} color={colors.text} />;
    }
  };

  const getLabel = () => {
    return provider === 'google' ? 'Најави се со Google' : 'Најави се со Apple';
  };

  return (
    <TouchableOpacity
      style={[styles.button, disabled && styles.disabled]}
      onPress={handlePress}
      disabled={disabled}
      activeOpacity={0.7}
    >
      <View style={styles.iconContainer}>{getIcon()}</View>
      <Text style={styles.text}>{getLabel()}</Text>
    </TouchableOpacity>
  );
};

const makeStyles = (c: AppColors) => StyleSheet.create({
  button: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    width: '100%',
    minHeight: 48,
    paddingVertical: SPACING.md,
    paddingHorizontal: SPACING.xl,
    backgroundColor: c.surface,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: c.border,
    marginBottom: SPACING.sm,
    ...SHADOWS.small,
  },
  disabled: {
    opacity: 0.6,
  },
  iconContainer: {
    marginRight: SPACING.sm,
  },
  text: {
    fontSize: FONTS.sizes.md,
    fontWeight: FONTS.weights.medium as any,
    color: c.text,
  },
});

export default SocialButton;
