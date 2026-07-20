/**
 * CircularProgress Component
 *
 * SVG-based circular progress ring with customizable size and colors
 */

import React from 'react';
import { View, Text, StyleSheet, ViewStyle } from 'react-native';
import Svg, { Circle } from 'react-native-svg';
import { FONTS } from '../../utils/constants';
import { useTheme } from '../../theme/ThemeContext';
import type { AppColors } from '../../theme/palettes';

interface CircularProgressProps {
  value: number;
  maxValue: number;
  size?: number;
  strokeWidth?: number;
  colors?: string[];
  children?: React.ReactNode;
  style?: ViewStyle;
  showPercentage?: boolean;
}

const CircularProgress: React.FC<CircularProgressProps> = ({
  value,
  maxValue,
  size = 120,
  strokeWidth = 10,
  colors,
  children,
  style,
  showPercentage = false,
}) => {
  const { colors: theme } = useTheme();
  const styles = React.useMemo(() => makeStyles(theme), [theme]);
  const ringColors = colors ?? [theme.primary, theme.primary];
  const radius = (size - strokeWidth) / 2;
  const circumference = 2 * Math.PI * radius;
  const progress = Math.min(Math.max(value / maxValue, 0), 1);
  const strokeDashoffset = circumference * (1 - progress);
  const percentage = Math.round(progress * 100);

  return (
    <View style={[styles.container, { width: size, height: size }, style]}>
      <Svg width={size} height={size}>
        {/* Background Circle */}
        <Circle
          cx={size / 2}
          cy={size / 2}
          r={radius}
          stroke={theme.surfaceHigh}
          strokeWidth={strokeWidth}
          fill="none"
        />
        {/* Progress Circle */}
        <Circle
          cx={size / 2}
          cy={size / 2}
          r={radius}
          stroke={ringColors[0]}
          strokeWidth={strokeWidth}
          fill="none"
          strokeDasharray={circumference}
          strokeDashoffset={strokeDashoffset}
          strokeLinecap="round"
          transform={`rotate(-90 ${size / 2} ${size / 2})`}
        />
      </Svg>
      <View style={styles.centerContent}>
        {children ? (
          children
        ) : showPercentage ? (
          <Text style={styles.percentageText}>{percentage}%</Text>
        ) : null}
      </View>
    </View>
  );
};

const makeStyles = (c: AppColors) => StyleSheet.create({
  container: {
    justifyContent: 'center',
    alignItems: 'center',
  },
  centerContent: {
    position: 'absolute',
    justifyContent: 'center',
    alignItems: 'center',
  },
  percentageText: {
    fontSize: FONTS.sizes.xxl,
    fontFamily: FONTS.heading,
    color: c.primary,
  },
});

export default CircularProgress;
