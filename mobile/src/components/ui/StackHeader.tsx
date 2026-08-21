/**
 * StackHeader · the glass header for detail/stack screens (back arrow +
 * title + optional right slot). Rendered as a fixed frosted bar by
 * ScreenContainer (stackTitle prop), so content scrolls under it exactly
 * like the tab AppHeader.
 */

import React, { ReactNode } from 'react';
import { View, Text, StyleSheet, TouchableOpacity } from 'react-native';
import { useNavigation } from '@react-navigation/native';
import { ArrowLeft } from 'lucide-react-native';
import { FONTS } from '../../utils/constants';
import { useTheme } from '../../theme/ThemeContext';
import type { AppColors } from '../../theme/palettes';

interface Props {
  title: string;
  right?: ReactNode;
}

export const StackHeader: React.FC<Props> = ({ title, right }) => {
  const { colors } = useTheme();
  const styles = React.useMemo(() => makeStyles(colors), [colors]);
  const navigation = useNavigation();
  return (
    <View style={styles.row}>
      <TouchableOpacity
        onPress={() => navigation.goBack()}
        hitSlop={8}
        style={styles.back}
        accessibilityLabel="Назад"
      >
        <ArrowLeft size={22} color={colors.text} />
      </TouchableOpacity>
      <Text style={styles.title} numberOfLines={1}>
        {title}
      </Text>
      <View style={styles.right}>{right}</View>
    </View>
  );
};

const makeStyles = (c: AppColors) => StyleSheet.create({
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 20,
    paddingTop: 2,
    paddingBottom: 10,
  },
  back: {
    marginRight: 12,
    padding: 2,
  },
  title: {
    flex: 1,
    fontFamily: FONTS.heading,
    fontSize: FONTS.sizes.xl,
    color: c.text,
  },
  right: {
    marginLeft: 12,
  },
});

export default StackHeader;
