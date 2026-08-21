/**
 * CountBadge · the one unread/count pill (U12). Caps at `max` ("9+"),
 * consistent radius/size everywhere.
 */

import React from 'react';
import { View, Text, StyleSheet } from 'react-native';
import { FONTS } from '../../utils/constants';
import { useTheme } from '../../theme/ThemeContext';

export const CountBadge: React.FC<{ count: number; max?: number }> = ({ count, max = 9 }) => {
  const { colors } = useTheme();
  if (count <= 0) return null;
  return (
    <View style={[styles.badge, { backgroundColor: colors.primary }]}>
      <Text style={[styles.text, { color: colors.onPrimary }]}>
        {count > max ? `${max}+` : count}
      </Text>
    </View>
  );
};

const styles = StyleSheet.create({
  badge: {
    minWidth: 20,
    height: 20,
    borderRadius: 10,
    paddingHorizontal: 5,
    alignItems: 'center',
    justifyContent: 'center',
  },
  text: {
    fontFamily: FONTS.bodyBold ?? FONTS.bodyMedium,
    fontSize: 11,
    fontVariant: ['tabular-nums'],
  },
});

export default CountBadge;
