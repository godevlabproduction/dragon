/**
 * Avatar Component
 *
 * Circular avatar with image or initials fallback. Uses expo-image with a
 * memory-disk cache + recyclingKey · avatars are the highest-frequency remote
 * image in the app (every feed/message/friend row), so RN's uncached Image
 * re-downloaded on every mount (P27). Accepts either a precomputed `initials`
 * or a full `name` it derives word-initials from (U11).
 */

import React from 'react';
import { View, Text, StyleSheet, ViewStyle } from 'react-native';
import { Image } from 'expo-image';
import { FONTS } from '../../utils/constants';
import { useTheme } from '../../theme/ThemeContext';
import type { AppColors } from '../../theme/palettes';

interface AvatarProps {
  imageUrl?: string | null;
  /** Precomputed initials (legacy callers). */
  initials?: string;
  /** Full display name · word initials are derived ("Филип Мицевски" → "ФМ"). */
  name?: string;
  size?: number;
  showBorder?: boolean;
  borderColor?: string;
  style?: ViewStyle;
}

export const initialsFromName = (value: string): string =>
  value
    .split(/[\s@._-]+/)
    .filter(Boolean)
    .slice(0, 2)
    .map(w => w[0]?.toUpperCase())
    .join('') || '?';

const Avatar: React.FC<AvatarProps> = ({
  imageUrl,
  initials,
  name,
  size = 48,
  showBorder = false,
  borderColor,
  style,
}) => {
  const { colors } = useTheme();
  const styles = React.useMemo(() => makeStyles(colors), [colors]);

  const label = name
    ? initialsFromName(name)
    : (initials ?? '?').substring(0, 2).toUpperCase();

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
          style={{ width: size, height: size, borderRadius: size / 2 }}
          contentFit="cover"
          cachePolicy="memory-disk"
          recyclingKey={imageUrl}
          transition={100}
        />
      ) : (
        <View style={styles.initialsContainer}>
          <Text style={[styles.initials, { fontSize }]}>{label}</Text>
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

export default React.memo(Avatar);
