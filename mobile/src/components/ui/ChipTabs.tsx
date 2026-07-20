import React from 'react';
import { View, TouchableOpacity, Text, StyleSheet, ScrollView, ViewStyle } from 'react-native';
import { FONTS } from '../../utils/constants';
import { useTheme } from '../../theme/ThemeContext';
import type { AppColors } from '../../theme/palettes';

interface ChipTabsProps {
  options: string[];
  active: string;
  onChange: (value: string) => void;
  scrollable?: boolean;
  style?: ViewStyle;
}

export const ChipTabs: React.FC<ChipTabsProps> = ({ options, active, onChange, scrollable = false, style }) => {
  const { colors } = useTheme();
  const styles = React.useMemo(() => makeStyles(colors), [colors]);
  if (scrollable) {
    return (
      <ScrollView
        horizontal
        showsHorizontalScrollIndicator={false}
        contentContainerStyle={[styles.container, styles.scrollContent, style]}
      >
        {options.map(option => (
          <TouchableOpacity
            key={option}
            style={[styles.chip, active === option && styles.activeChip]}
            onPress={() => onChange(option)}
            activeOpacity={0.8}
          >
            <Text style={[styles.label, active === option && styles.activeLabel]}>{option}</Text>
          </TouchableOpacity>
        ))}
      </ScrollView>
    );
  }

  return (
    <View style={[styles.container, style]}>
      {options.map(option => (
        <TouchableOpacity
          key={option}
          style={[styles.chip, active === option && styles.activeChip]}
          onPress={() => onChange(option)}
          activeOpacity={0.8}
        >
          <Text style={[styles.label, active === option && styles.activeLabel]}>{option}</Text>
        </TouchableOpacity>
      ))}
    </View>
  );
};

const makeStyles = (c: AppColors) => StyleSheet.create({
  container: {
    flexDirection: 'row',
    backgroundColor: c.surface,
    borderWidth: 1,
    borderColor: c.border,
    borderTopColor: c.surfaceHighest,
    padding: 5,
    borderRadius: 999,
    marginBottom: 20,
  },
  scrollContent: {
    paddingHorizontal: 5,
  },
  chip: {
    paddingHorizontal: 18,
    paddingVertical: 7,
    borderRadius: 999,
  },
  activeChip: {
    backgroundColor: 'rgba(56,189,248,0.18)',
    borderWidth: 1,
    borderColor: 'rgba(56,189,248,0.35)',
    paddingHorizontal: 17,
    paddingVertical: 6,
  },
  label: {
    color: c.textMuted,
    fontFamily: FONTS.bodyMedium,
    fontSize: 13.5,
  },
  activeLabel: {
    color: c.primaryLight,
    fontFamily: FONTS.bodySemiBold,
  },
});
