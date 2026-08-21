/**
 * Input Component
 *
 * Text input with validation and error states
 */

import React, { useState } from 'react';
import {
  View,
  TextInput,
  Text,
  StyleSheet,
  TextInputProps,
  ViewStyle,
  StyleProp,
  TouchableOpacity,
  Platform,
} from 'react-native';
import { Eye, EyeOff } from 'lucide-react-native';
import { FONTS, SPACING } from '../../utils/constants';
import { useTheme } from '../../theme/ThemeContext';
import type { AppColors } from '../../theme/palettes';

interface InputProps extends TextInputProps {
  label?: string;
  error?: string;
  containerStyle?: ViewStyle;
  required?: boolean;
  leftIcon?: React.ReactNode;
  rightIcon?: React.ReactNode;
}

const Input: React.FC<InputProps> = ({
  label,
  error,
  containerStyle,
  required = false,
  leftIcon,
  rightIcon,
  secureTextEntry,
  ...textInputProps
}) => {
  const { colors } = useTheme();
  const styles = React.useMemo(() => makeStyles(colors), [colors]);
  const [isFocused, setIsFocused] = useState(false);
  const [showPassword, setShowPassword] = useState(false);

  // Determine if we should show password toggle
  const shouldShowPasswordToggle = secureTextEntry && !rightIcon;

  // Get the actual secureTextEntry value
  const actualSecureTextEntry = secureTextEntry && !showPassword;

  // Get the right icon to display
  const actualRightIcon = shouldShowPasswordToggle ? (
    <TouchableOpacity onPress={() => setShowPassword(!showPassword)} activeOpacity={0.7}>
      {showPassword ? (
        <EyeOff size={20} color={colors.textSecondary} />
      ) : (
        <Eye size={20} color={colors.textSecondary} />
      )}
    </TouchableOpacity>
  ) : rightIcon;

  const inputContainerStyle: StyleProp<ViewStyle> = [
    styles.inputContainer,
    textInputProps.multiline ? styles.inputContainerMultiline : undefined,
    isFocused ? styles.inputContainerFocused : undefined,
    error ? styles.inputContainerError : undefined,
  ];

  const inputStyle: StyleProp<ViewStyle> = [
    styles.input,
    leftIcon ? styles.inputWithIcon : undefined,
    actualRightIcon ? styles.inputWithRightIcon : undefined,
    // Multiline TextInputs default to bottom/center-anchored content on
    // Android (no top alignment), so long text renders scrolled past its
    // start — cuts the opening lines off instead of the end.
    textInputProps.multiline
      ? ({
          textAlignVertical: 'top' as const,
          minHeight: 22 * (textInputProps.numberOfLines ?? 3) + SPACING.sm * 2,
        } as StyleProp<ViewStyle>)
      : undefined,
    ...(Platform.OS === 'web' ? [{ outlineStyle: 'none' as any }] : []),
  ];

  return (
    <View style={[styles.container, containerStyle]}>
      {label && (
        <Text style={styles.label}>
          {label}
          {required && <Text style={styles.required}> *</Text>}
        </Text>
      )}
      <View style={inputContainerStyle}>
        {leftIcon && <View style={styles.iconContainer}>{leftIcon}</View>}
        <TextInput
          style={inputStyle}
          placeholderTextColor={colors.textMuted}
          onFocus={() => setIsFocused(true)}
          onBlur={() => setIsFocused(false)}
          secureTextEntry={actualSecureTextEntry}
          {...textInputProps}
        />
        {actualRightIcon && <View style={styles.rightIconContainer}>{actualRightIcon}</View>}
      </View>
      {error && <Text style={styles.errorText}>{error}</Text>}
    </View>
  );
};

const makeStyles = (c: AppColors) => StyleSheet.create({
  container: {
    marginBottom: SPACING.md,
  },
  label: {
    fontSize: FONTS.sizes.sm,
    fontFamily: FONTS.bodyMedium,
    color: c.text,
    marginBottom: SPACING.xs,
  },
  required: {
    color: c.error,
  },
  inputContainer: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: c.surface,
    borderBottomWidth: 2,
    borderBottomColor: c.border,
    borderTopLeftRadius: 12,
    borderTopRightRadius: 12,
    minHeight: 48,
  },
  inputContainerFocused: {
    borderBottomColor: c.primary,
  },
  inputContainerMultiline: {
    alignItems: 'flex-start',
  },
  inputContainerError: {
    borderBottomColor: c.error,
  },
  iconContainer: {
    paddingLeft: SPACING.md,
    justifyContent: 'center',
    alignItems: 'center',
  },
  rightIconContainer: {
    paddingRight: SPACING.md,
    justifyContent: 'center',
    alignItems: 'center',
  },
  input: {
    flex: 1,
    paddingVertical: SPACING.sm,
    paddingHorizontal: SPACING.md,
    fontSize: FONTS.sizes.md,
    fontFamily: FONTS.body,
    color: c.text,
    backgroundColor: 'transparent',
  },
  inputWithIcon: {
    paddingLeft: SPACING.xs,
  },
  inputWithRightIcon: {
    paddingRight: SPACING.xs,
  },
  errorText: {
    fontSize: FONTS.sizes.xs,
    color: c.error,
    marginTop: SPACING.xs,
  },
});

export default Input;
