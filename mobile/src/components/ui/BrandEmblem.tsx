/**
 * BrandEmblem · the Dragon Health & Fitness emblem.
 *
 * The artwork is silver with a glow made for black, so on the light theme it
 * sits on a dark rounded tile instead of washing out on the pale ground.
 */

import React from 'react';
import { Image, View, ViewStyle, StyleProp } from 'react-native';
import { useTheme } from '../../theme/ThemeContext';

interface BrandEmblemProps {
  size: number;
  /** 'logo' adds the DRAGON wordmark under the emblem. */
  variant?: 'emblem' | 'logo';
  style?: StyleProp<ViewStyle>;
}

const SOURCES = {
  emblem: require('../../../assets/brand/emblem.png'),
  logo: require('../../../assets/brand/logo.png'),
};

export const BrandEmblem: React.FC<BrandEmblemProps> = ({ size, variant = 'emblem', style }) => {
  const { isDark } = useTheme();
  const inner = isDark ? size : Math.round(size * 0.84);
  return (
    <View
      style={[
        {
          width: size,
          height: size,
          borderRadius: size * 0.24,
          alignItems: 'center',
          justifyContent: 'center',
          backgroundColor: isDark ? 'transparent' : '#0C0E08',
        },
        style,
      ]}
    >
      <Image
        source={SOURCES[variant]}
        style={{ width: inner, height: inner }}
        resizeMode="contain"
        accessible
        accessibilityLabel="Dragon Health & Fitness"
      />
    </View>
  );
};
