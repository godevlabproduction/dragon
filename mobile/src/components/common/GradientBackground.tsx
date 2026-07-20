/**
 * GradientBackground Component
 *
 * Wrapper with coral gradient and optional diagonal stripe pattern
 */

import React from 'react';
import { StyleSheet, ViewStyle } from 'react-native';
import { LinearGradient } from 'expo-linear-gradient';
import Svg, { Path } from 'react-native-svg';
import { GRADIENTS, GRADIENT_POSITIONS, STRIPE_PATTERN } from '../../utils/gradients';

interface GradientBackgroundProps {
  children: React.ReactNode;
  pattern?: 'stripes' | 'none';
  colors?: readonly [string, string, ...string[]];
  style?: ViewStyle;
}

const GradientBackground: React.FC<GradientBackgroundProps> = ({
  children,
  pattern = 'none',
  colors = GRADIENTS.coral,
  style,
}) => {
  return (
    <LinearGradient
      colors={colors}
      start={GRADIENT_POSITIONS.diagonal.start}
      end={GRADIENT_POSITIONS.diagonal.end}
      style={[styles.container, style]}
    >
      {pattern === 'stripes' && (
        <Svg
          height="100%"
          width="100%"
          style={styles.stripePattern}
        >
          <Path
            d={STRIPE_PATTERN.path}
            stroke={STRIPE_PATTERN.stroke}
            strokeWidth={STRIPE_PATTERN.strokeWidth}
          />
        </Svg>
      )}
      {children}
    </LinearGradient>
  );
};

const styles = StyleSheet.create({
  container: {
    flex: 1,
  },
  stripePattern: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    bottom: 0,
  },
});

export default GradientBackground;
