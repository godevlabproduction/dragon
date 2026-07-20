/**
 * Avatar Component
 *
 * Circular avatar with image or initials fallback
 */

import React from 'react';
import { View, Text, Image, StyleSheet, ViewStyle } from 'react-native';
import { FONTS } from '../../utils/constants';
import { useTheme } from '../../theme/ThemeContext';
import type { AppColors } from '../../theme/palettes';

interface AvatarProps {
  imageUrl?: string | null;
  initials: string;
  size?: number;
  showBorder?: boolean;
  borderColor?: string;
  style?: ViewStyle;
}

const Avatar: React.FC<AvatarProps> = ({
  imageUrl,
  initials,
  size = 48,
  showBorder = false,
  borderColor,
  style,
}) => {
  const { colors } = useTheme();
  const styles = React.useMemo(() => makeStyles(colors), [colors]);
  const getInitials = (): string => {
    return initials.substring(0, 2).toUpperCase();
  };

  const fontSize = size * 0.4;

  return (
    <View
      style={[
        styles.container,
        {
          width: size,
          height: size,
          borderRadius: size / 2,
          borderWidth: showBorder ? 2 : 0,
          borderColor: borderColor ?? colors.primary,
        },
        style,
      ]}
    >
      {imageUrl ? (
        <Image
          source={{ uri: imageUrl }}
          style={[styles.image, { width: size, height: size, borderRadius: size / 2 }]}
        />
      ) : (
        <View style={styles.initialsContainer}>
          <Text style={[styles.initials, { fontSize }]}>{getInitials()}</Text>
        </View>
      )}
    </View>
  );
};

const makeStyles = (c: AppColors) => StyleSheet.create({
  container: {
    overflow: 'hidden',
    backgroundColor: c.surfaceHigh,
    justifyContent: 'center',
    alignItems: 'center',
  },
  image: {
    resizeMode: 'cover',
  },
  initialsContainer: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
  },
  initials: {
    fontFamily: FONTS.heading,
    color: c.primary,
  },
});

export default Avatar;
