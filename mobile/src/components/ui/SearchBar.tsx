import React from 'react';
import { View, TextInput, StyleSheet, TextInputProps } from 'react-native';
import { Search } from 'lucide-react-native';
import { FONTS } from '../../utils/constants';
import { useTheme } from '../../theme/ThemeContext';
import type { AppColors } from '../../theme/palettes';

interface SearchBarProps extends TextInputProps {
  placeholder?: string;
}

export const SearchBar: React.FC<SearchBarProps> = ({ placeholder = 'Пребарај...', style, ...props }) => {
  const { colors } = useTheme();
  const styles = React.useMemo(() => makeStyles(colors), [colors]);
  return (
    <View style={styles.container}>
      <Search size={18} color={colors.textMuted} />
      <TextInput
        placeholder={placeholder}
        placeholderTextColor={colors.textMuted}
        style={[styles.input, style]}
        {...props}
      />
    </View>
  );
};

const makeStyles = (c: AppColors) => StyleSheet.create({
  container: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: c.surface,
    borderWidth: 1,
    borderColor: c.border,
    borderTopColor: c.surfaceHighest,
    borderRadius: 16,
    paddingHorizontal: 14,
    height: 46,
  },
  input: {
    flex: 1,
    marginLeft: 10,
    // Android inflates a TextInput's own vertical padding by default, which
    // pushed the container taller than the fixed-size filter IconButton
    // beside it (P.S. also zero this to keep the row's height deterministic).
    paddingVertical: 0,
    color: c.text,
    fontFamily: FONTS.body,
  },
});
