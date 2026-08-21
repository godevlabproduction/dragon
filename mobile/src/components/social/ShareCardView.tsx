/**
 * ShareCardView · renders any ShareCard variant as a glass frame.
 * Used both inline (feed posts / chat bubbles) and as the preview inside
 * ShareCardScreen.
 */

import React from 'react';
import { View, Text, StyleSheet } from 'react-native';
import { Image } from 'expo-image';
import { Trophy, Dumbbell, Scale, Ruler, Award, TrendingUp, ClipboardCheck } from 'lucide-react-native';
import { ShareCard } from '../../types/cards';
import { ACHIEVEMENTS } from '../../utils/gamification';
import { FONTS } from '../../utils/constants';
import { formatDateMK, formatKgMK, formatNumberMK } from '../../utils/formatters';
import { useTheme } from '../../theme/ThemeContext';
import type { AppColors } from '../../theme/palettes';

const kg = formatKgMK;
const dateMk = (iso: string) => formatDateMK(iso);

export const ShareCardView: React.FC<{ card: ShareCard }> = ({ card }) => {
  const { colors } = useTheme();
  const styles = React.useMemo(() => makeStyles(colors), [colors]);
  switch (card.type) {
    case 'pr':
      return (
        <Frame icon={<Trophy size={18} color={colors.primary} />} title="Нов личен рекорд">
          <Text style={styles.big}>{card.exercise_name}</Text>
          <Text style={styles.value}>{kg(card.weight_kg)} × {card.reps}</Text>
          {card.prev_weight_kg != null && (
            <Text style={styles.meta}>Претходно: {kg(card.prev_weight_kg)}</Text>
          )}
        </Frame>
      );
    case 'workout_summary':
      return (
        <Frame icon={<Dumbbell size={18} color={colors.primary} />} title="Завршен тренинг">
          <Text style={styles.big}>{card.workout_name}</Text>
          <Text style={styles.meta}>
            {card.duration_min} мин · {card.exercises} вежби
            {card.sets_completed != null ? ` · ${card.sets_completed} сетови` : ''}
          </Text>
          {card.prs.map((p) => (
            <Text key={p.exercise_name} style={styles.prLine}>
              Рекорд: {p.exercise_name} {kg(p.weight_kg)} × {p.reps}
            </Text>
          ))}
        </Frame>
      );
    case 'coach_report': {
      const total = card.exercises.length;
      const achieved = card.exercises.filter(
        (e) => (e.weight_delta_kg == null || e.weight_delta_kg >= 0) && (e.reps_delta == null || e.reps_delta >= 0)
      ).length;
      return (
        <Frame icon={<ClipboardCheck size={18} color={colors.primary} />} title="Извештај за тренинг">
          <Text style={styles.big}>{card.workout_name}</Text>
          <Text style={styles.meta}>
            {card.duration_min} мин · {total} вежби · {achieved}/{total} на цел или над неа
          </Text>
        </Frame>
      );
    }
    case 'weight':
      return (
        <Frame icon={<Scale size={18} color={colors.primary} />} title="Тежина">
          <Text style={styles.value}>{kg(card.weight_kg)}</Text>
          {card.delta_kg != null && (
            <Text style={styles.meta}>
              {card.delta_kg > 0 ? '+' : ''}{formatNumberMK(card.delta_kg)} кг {card.period_label}
            </Text>
          )}
        </Frame>
      );
    case 'measurement':
      return (
        <Frame icon={<Ruler size={18} color={colors.primary} />} title="Мерење">
          <Text style={styles.big}>{card.label}</Text>
          <Text style={styles.value}>{formatNumberMK(card.value_cm)} см</Text>
          {card.delta_cm != null && (
            <Text style={styles.meta}>
              {card.delta_cm > 0 ? '+' : ''}{formatNumberMK(card.delta_cm)} см од почеток
            </Text>
          )}
        </Frame>
      );
    case 'photo_compare':
      return (
        <Frame icon={<TrendingUp size={18} color={colors.primary} />} title="Напредок">
          <View style={styles.photoRow}>
            <View style={styles.photoCol}>
              <Image source={{ uri: card.before_url }} style={styles.photo} contentFit="cover" />
              <Text style={styles.meta}>{dateMk(card.before_date)}</Text>
            </View>
            <View style={styles.photoCol}>
              <Image source={{ uri: card.after_url }} style={styles.photo} contentFit="cover" />
              <Text style={styles.meta}>{dateMk(card.after_date)}</Text>
            </View>
          </View>
        </Frame>
      );
    case 'badge': {
      const badge = ACHIEVEMENTS.find((a) => a.id === card.badge_id);
      if (!badge) return <Fallback />;
      const Icon = badge.icon;
      return (
        <Frame icon={<Award size={18} color={colors.primary} />} title="Ново достигнување">
          <View style={styles.badgeRow}>
            <Icon size={28} color={colors.primary} />
            <View style={{ flex: 1 }}>
              <Text style={styles.big}>{badge.title}</Text>
              <Text style={styles.meta}>{badge.description}</Text>
            </View>
          </View>
        </Frame>
      );
    }
    default:
      return <Fallback />;
  }
};

const Frame: React.FC<{ icon: React.ReactNode; title: string; children: React.ReactNode }> = ({ icon, title, children }) => {
  const { colors } = useTheme();
  const styles = React.useMemo(() => makeStyles(colors), [colors]);
  return (
    <View style={styles.frame}>
      <View style={styles.header}>
        {icon}
        <Text style={styles.title}>{title}</Text>
      </View>
      {children}
    </View>
  );
};

const Fallback = () => {
  const { colors } = useTheme();
  const styles = React.useMemo(() => makeStyles(colors), [colors]);
  return (
    <View style={styles.frame}>
      <Text style={styles.meta}>Споделена активност</Text>
    </View>
  );
};

const makeStyles = (c: AppColors) => StyleSheet.create({
  frame: { borderRadius: 16, padding: 14, marginTop: 8, backgroundColor: c.primaryTint, borderWidth: 1, borderColor: c.primaryTintStrong, gap: 4 },
  header: { flexDirection: 'row', alignItems: 'center', gap: 8, marginBottom: 4 },
  title: { fontFamily: FONTS.bodyMedium, fontSize: 12, color: c.primaryLight, textTransform: 'uppercase', letterSpacing: 0.5 },
  big: { fontFamily: FONTS.bodySemiBold, fontSize: 16, color: c.text },
  value: { fontFamily: FONTS.bodyBold, fontSize: 22, color: c.text },
  meta: { fontFamily: FONTS.body, fontSize: 12, color: c.textSecondary },
  prLine: { fontFamily: FONTS.bodyMedium, fontSize: 13, color: c.primaryLight },
  photoRow: { flexDirection: 'row', gap: 8 },
  photoCol: { flex: 1, gap: 4 },
  photo: { width: '100%', aspectRatio: 3 / 4, borderRadius: 12 },
  badgeRow: { flexDirection: 'row', alignItems: 'center', gap: 12 },
});
