/**
 * Checkbox Component
 *
 * Reusable checkbox with label support
 */

import React from 'react';
import { View, TouchableOpacity, Text, StyleSheet } from 'react-native';
import { Check } from 'lucide-react-native';
import { FONTS, SPACING } from '../../utils/constants';
import { useTheme } from '../../theme/ThemeContext';
import type { AppColors } from '../../theme/palettes';

interface CheckboxProps {
  checked: boolean;
  onPress: () => void;
  label?: string;
}

const Checkbox: React.FC<CheckboxProps> = ({ checked, onPress, label }) => {
  const { colors } = useTheme();
  const styles = React.useMemo(() => makeStyles(colors), [colors]);
  return (
    <TouchableOpacity
      style={styles.container}
      onPress={onPress}
      activeOpacity={0.7}
    >
      <View style={[styles.checkbox, checked && styles.checkboxChecked]}>
        {checked && <Check size={18} color={colors.onPrimary} strokeWidth={3} />}
      </View>
      {label && <Text style={styles.label}>{label}</Text>}
    </TouchableOpacity>
  );
};

const makeStyles = (c: AppColors) => StyleSheet.create({
  container: {
    flexDirection: 'row',
    alignItems: 'center',
    minHeight: 44, // Accessible touch target
  },
  checkbox: {
    width: 24,
    height: 24,
    borderRadius: 6,
    borderWidth: 2,
    borderColor: c.border,
    backgroundColor: 'transparent',
    alignItems: 'center',
    justifyContent: 'center',
  },
  checkboxChecked: {
    backgroundColor: c.secondary,
    borderColor: c.secondary,
  },
  label: {
    marginLeft: SPACING.sm,
    fontSize: FONTS.sizes.sm,
    fontWeight: FONTS.weights.regular as any,
    color: c.text,
  },
});

export default Checkbox;
