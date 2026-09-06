/**
 * BottomBar · floating glass dock.
 *
 * Absolutely positioned so screen content scrolls underneath it; every
 * scrollable tab screen must reserve DOCK_CLEARANCE of bottom padding
 * (ScreenContainer does this globally).
 */

import React, { useEffect, useRef, useState } from 'react';
import { View, Text, TouchableOpacity, StyleSheet } from 'react-native';
import Reanimated, { useSharedValue, useAnimatedStyle, withSpring } from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import type { BottomTabBarProps } from '@react-navigation/bottom-tabs';
import {
  Home as HomeIcon,
  Dumbbell,
  CalendarRange,
  LineChart,
  UserRound,
  Bell,
  LayoutDashboard,
  Users,
  UsersRound,
  MessageCircle,
  Megaphone,
  Library,
  UtensilsCrossed,
} from 'lucide-react-native';
import { GlassSurface } from '../ui/Glass';
import { hapticSelect } from '../../utils/haptics';
import { FONTS } from '../../utils/constants';
import { useTheme } from '../../theme/ThemeContext';
import type { AppColors } from '../../theme/palettes';

/** Bottom padding scrollable tab screens need so content clears the dock. */
export const DOCK_CLEARANCE = 108;

const ICONS: Record<string, typeof HomeIcon> = {
  // Client tabs
  Home: HomeIcon,
  Exercises: Dumbbell,
  Program: CalendarRange,
  Food: UtensilsCrossed,
  Progress: LineChart,
  Community: UsersRound,
  Profile: UserRound,
  // Trainer tabs
  TrainerDashboard: LayoutDashboard,
  TrainerClientsTab: Users,
  TrainerInbox: MessageCircle,
  TrainerFeed: Megaphone,
  TrainerLibrary: Library,
};

const LABELS: Record<string, string> = {
  // Client tabs
  Home: 'Почетна',
  Exercises: 'Вежби',
  Program: 'План',
  Food: 'Храна',
  Progress: 'Напредок',
  Community: 'Заедница',
  Profile: 'Профил',
  // Trainer tabs
  TrainerDashboard: 'Преглед',
  TrainerClientsTab: 'Клиенти',
  TrainerInbox: 'Пораки',
  TrainerFeed: 'Феед',
  TrainerLibrary: 'Библиотека',
};

const BottomBar: React.FC<BottomTabBarProps> = ({ state, navigation }) => {
  const { colors } = useTheme();
  const styles = React.useMemo(() => makeStyles(colors), [colors]);
  const ACTIVE_COLOR = colors.primary;
  const INACTIVE_COLOR = colors.textMuted;
  const insets = useSafeAreaInsets();
  const [rowWidth, setRowWidth] = useState(0);
  const lensX = useSharedValue(0);
  const initialized = useRef(false);
  // the row has horizontal padding · items live inside it, so the lens must too
  const ROW_PADDING = 4;
  const itemWidth = rowWidth > 0 ? (rowWidth - ROW_PADDING * 2) / state.routes.length : 0;

  // Liquid lens: the active capsule glides between tabs. The spring now runs
  // as a Reanimated worklet on the UI thread (P31) · no JS-bridge frames.
  useEffect(() => {
    if (!rowWidth) return;
    const target = state.index * itemWidth;
    if (!initialized.current) {
      lensX.value = target;
      initialized.current = true;
      return;
    }
    lensX.value = withSpring(target, { damping: 28, stiffness: 260, overshootClamping: true });
  }, [state.index, rowWidth, itemWidth, lensX]);

  const lensStyle = useAnimatedStyle(() => ({
    transform: [{ translateX: lensX.value }],
  }));

  return (
    <View style={[styles.dockWrapper, { bottom: Math.max(insets.bottom, 12) + 4 }]} pointerEvents="box-none">
      <GlassSurface style={styles.dock} intensity={90}>
        <View style={styles.row} onLayout={e => setRowWidth(e.nativeEvent.layout.width)}>
          {rowWidth > 0 && (
            <Reanimated.View
              pointerEvents="none"
              style={[
                styles.lens,
                { left: ROW_PADDING + 3, width: itemWidth - 6 },
                lensStyle,
              ]}
            />
          )}
          {state.routes.map((route, index) => {
            const isFocused = state.index === index;
            const Icon = ICONS[route.name] || Bell;

            const onPress = () => {
              hapticSelect();
              const event = navigation.emit({
                type: 'tabPress',
                target: route.key,
                canPreventDefault: true,
              });

              if (!isFocused && !event.defaultPrevented) {
                navigation.navigate(route.name);
              }
            };

            return (
              <TouchableOpacity
                key={route.key}
                accessibilityRole="button"
                accessibilityState={isFocused ? { selected: true } : {}}
                onPress={onPress}
                style={styles.item}
                activeOpacity={0.8}
              >
                <View style={styles.itemInner}>
                  <Icon
                    size={21}
                    strokeWidth={isFocused ? 2.2 : 1.7}
                    color={isFocused ? ACTIVE_COLOR : INACTIVE_COLOR}
                  />
                  <Text
                    style={[styles.label, { color: isFocused ? ACTIVE_COLOR : INACTIVE_COLOR }]}
                    numberOfLines={1}
                    adjustsFontSizeToFit
                    minimumFontScale={0.75}
                  >
                    {LABELS[route.name] || route.name}
                  </Text>
                </View>
              </TouchableOpacity>
            );
          })}
        </View>
      </GlassSurface>
    </View>
  );
};

export default BottomBar;

const makeStyles = (c: AppColors) => StyleSheet.create({
  dockWrapper: {
    position: 'absolute',
    left: 10,
    right: 10,
  },
  dock: {
    borderRadius: 30,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 12 },
    shadowOpacity: 0.45,
    shadowRadius: 24,
    elevation: 12,
  },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingVertical: 8,
    paddingHorizontal: 4,
  },
  item: {
    flex: 1,
    alignItems: 'center',
  },
  itemInner: {
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: 6,
    paddingHorizontal: 2,
    borderRadius: 18,
    alignSelf: 'stretch',
  },
  lens: {
    position: 'absolute',
    top: 8,
    bottom: 8,
    borderRadius: 18,
    backgroundColor: c.primaryTint,
    borderWidth: 1,
    borderColor: c.primaryTintStrong,
  },
  label: {
    marginTop: 3,
    fontSize: 9.5,
    fontFamily: FONTS.bodyMedium,
  },
});
