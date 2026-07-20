/**
 * Divider Component
 *
 * Horizontal divider with optional centered text
 */

import React from 'react';
import { View, Text, StyleSheet } from 'react-native';
import { FONTS, SPACING } from '../../utils/constants';
import { useTheme } from '../../theme/ThemeContext';
import type { AppColors } from '../../theme/palettes';

interface DividerProps {
  text?: string;
}

const Divider: React.FC<DividerProps> = ({ text = 'ИЛИ' }) => {
  const { colors } = useTheme();
  const styles = React.useMemo(() => makeStyles(colors), [colors]);
  return (
    <View style={styles.container}>
      <View style={styles.line} />
      <Text style={styles.text}>{text}</Text>
      <View style={styles.line} />
    </View>
  );
};

const makeStyles = (c: AppColors) => StyleSheet.create({
  container: {
    flexDirection: 'row',
    alignItems: 'center',
    marginVertical: SPACING.lg,
  },
  line: {
    flex: 1,
    height: 1,
    backgroundColor: c.border,
  },
  text: {
    marginHorizontal: SPACING.md,
    fontSize: FONTS.sizes.sm,
    fontFamily: FONTS.bodyMedium,
    color: c.textMuted,
  },
});

export default Divider;
