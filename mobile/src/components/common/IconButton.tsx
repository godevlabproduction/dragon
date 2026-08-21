/**
 * IconButton · icon-only pressable with an enforced ≥44pt hit area and a
 * required accessibility label (U13/U40).
 */

import React from 'react';
import { TouchableOpacity, StyleSheet, ViewStyle } from 'react-native';
import { DISABLED_OPACITY } from '../../utils/constants';

interface IconButtonProps {
  label: string;
  onPress: () => void;
  children: React.ReactNode;
  disabled?: boolean;
  style?: ViewStyle;
  /** Visual box size; hitSlop pads the touch area to ≥44. */
  size?: number;
}

export const IconButton: React.FC<IconButtonProps> = ({
  label,
  onPress,
  children,
  disabled,
  style,
  size = 36,
}) => {
  const pad = Math.max(0, Math.ceil((44 - size) / 2));
  return (
    <TouchableOpacity
      onPress={onPress}
      disabled={disabled}
      activeOpacity={0.7}
      accessibilityRole="button"
      accessibilityLabel={label}
      hitSlop={{ top: pad, bottom: pad, left: pad, right: pad }}
      style={[
        styles.btn,
        { width: size, height: size },
        disabled && { opacity: DISABLED_OPACITY },
        style,
      ]}
    >
      {children}
    </TouchableOpacity>
  );
};

const styles = StyleSheet.create({
  btn: {
    alignItems: 'center',
    justifyContent: 'center',
  },
});

export default IconButton;
