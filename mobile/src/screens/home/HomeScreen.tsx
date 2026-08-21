/**
 * HomeScreen · customizable dashboard. Renders the user's chosen cards in
 * their chosen order (from useHomeLayout); each card is self-contained. The
 * "Уреди почетна" button opens the drag/toggle editor (HomeEditScreen).
 */

import React from 'react';
import { View, Text, StyleSheet, TouchableOpacity } from 'react-native';
import { useNavigation } from '@react-navigation/native';
import { SlidersHorizontal } from 'lucide-react-native';
import { ScreenContainer, ScreenErrorBoundary } from '../../components/ui';
import { useHomeLayout } from '../../hooks/useHomeLayout';
import { HOME_CARDS } from '../../components/home/homeCards';
import { FONTS, SPACING } from '../../utils/constants';
import { useTheme } from '../../theme/ThemeContext';
import type { AppColors } from '../../theme/palettes';

const DashboardContent: React.FC = () => {
  const navigation = useNavigation<any>();
  const { visibleCards } = useHomeLayout();
  const { colors } = useTheme();
  const styles = React.useMemo(() => makeStyles(colors), [colors]);

  return (
    <ScreenContainer withHeader>
      <View style={styles.stack}>
        {visibleCards.length === 0 ? (
          <View style={styles.empty}>
            <Text style={styles.emptyTitle}>Сите картички се скриени</Text>
            <Text style={styles.emptySubtitle}>
              Отвори „Уреди почетна“ за да ги вклучиш назад.
            </Text>
          </View>
        ) : (
          visibleCards.map(item => {
            const Card = HOME_CARDS[item.key].Component;
            return <Card key={item.key} />;
          })
        )}

        <TouchableOpacity
          style={styles.editButton}
          onPress={() => navigation.navigate('HomeEdit')}
          activeOpacity={0.8}
        >
          <SlidersHorizontal size={16} color={colors.textMuted} />
          <Text style={styles.editText}>Уреди почетна</Text>
        </TouchableOpacity>
      </View>
    </ScreenContainer>
  );
};

const HomeScreen: React.FC = () => (
  <ScreenErrorBoundary>
    <DashboardContent />
  </ScreenErrorBoundary>
);

export default HomeScreen;

const makeStyles = (c: AppColors) => StyleSheet.create({
  stack: {
    gap: 14,
  },
  empty: {
    alignItems: 'center',
    paddingVertical: SPACING.xxl,
    gap: 6,
  },
  emptyTitle: {
    fontFamily: FONTS.heading,
    fontSize: 16,
    color: c.text,
  },
  emptySubtitle: {
    fontFamily: FONTS.body,
    fontSize: 13,
    color: c.textMuted,
    textAlign: 'center',
  },
  editButton: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: SPACING.sm,
    paddingVertical: 14,
    marginTop: SPACING.xs,
    borderRadius: 14,
    backgroundColor: c.surface,
    borderWidth: 1,
    borderColor: c.border,
  },
  editText: {
    fontFamily: FONTS.bodySemiBold,
    fontSize: 14,
    color: c.textMuted,
  },
});
