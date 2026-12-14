/**
 * GymPhoto · rounded photo banner from the Dragon gym.
 * Purely decorative, so it is hidden from screen readers.
 */

import React from 'react';
import { Image, ImageSourcePropType, StyleProp, ImageStyle } from 'react-native';

export const GYM_PHOTOS = {
  wall: require('../../../assets/brand/logo-dzid-siroka.jpg'),
  hall: require('../../../assets/brand/sala.jpg'),
  upstairs: require('../../../assets/brand/gore-siroka.jpg'),
  reception: require('../../../assets/brand/recepcija.jpg'),
  treadmills: require('../../../assets/brand/pateki.jpg'),
  machines: require('../../../assets/brand/hero-mashini.jpg'),
} as const;

interface GymPhotoProps {
  source: ImageSourcePropType;
  height: number;
  style?: StyleProp<ImageStyle>;
}

export const GymPhoto: React.FC<GymPhotoProps> = ({ source, height, style }) => (
  <Image
    source={source}
    style={[{ width: '100%', height, borderRadius: 24 }, style]}
    resizeMode="cover"
    accessible={false}
    importantForAccessibility="no"
  />
);
