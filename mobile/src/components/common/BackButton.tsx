/**
 * BackButton · one back affordance for every stack screen (U17):
 * ArrowLeft 22, ≥44pt target, labeled.
 */

import React from 'react';
import { ArrowLeft } from 'lucide-react-native';
import { useNavigation } from '@react-navigation/native';
import { useTheme } from '../../theme/ThemeContext';
import IconButton from './IconButton';

export const BackButton: React.FC<{ onPress?: () => void }> = ({ onPress }) => {
  const navigation = useNavigation<any>();
  const { colors } = useTheme();
  return (
    <IconButton label="Назад" onPress={onPress ?? (() => navigation.goBack())}>
      <ArrowLeft size={22} color={colors.text} />
    </IconButton>
  );
};

export default BackButton;
