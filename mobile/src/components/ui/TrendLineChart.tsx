import React, { useMemo, useState } from 'react';
import { View, Text, Pressable, StyleSheet, Dimensions } from 'react-native';
import { LineChart } from 'react-native-chart-kit';
import { FONTS } from '../../utils/constants';
import { formatDateShortMK, formatNumberMK } from '../../utils/formatters';
import { useTheme } from '../../theme/ThemeContext';
import type { AppColors } from '../../theme/palettes';

export interface TrendPoint { date: string; value: number }
type RangeKey = '1M' | '3M' | '6M' | 'ALL';
const RANGES: { key: RangeKey; label: string; days: number | null }[] = [
  { key: '1M', label: '1М', days: 30 },
  { key: '3M', label: '3М', days: 90 },
  { key: '6M', label: '6М', days: 180 },
  { key: 'ALL', label: 'Сè', days: null },
];
const chartConfig = {
  backgroundGradientFrom: 'transparent',
  backgroundGradientFromOpacity: 0,
  backgroundGradientTo: 'transparent',
  backgroundGradientToOpacity: 0,
  color: (opacity = 1) => `rgba(56, 189, 248, ${opacity})`,
  strokeWidth: 2.5,
  decimalPlaces: 1,
};

interface Props {
  points: TrendPoint[]; // ascending by date
  unit: string; // 'кг' | 'см'
  height?: number;
  width?: number;
  emptyText?: string;
}

const TrendLineChartComponent: React.FC<Props> = ({
  points,
  unit,
  height = 140,
  width = Dimensions.get('window').width - 72,
  emptyText = 'Внесете мерење за графикон.',
}) => {
  const { colors } = useTheme();
  const styles = useMemo(() => makeStyles(colors), [colors]);
  const [range, setRange] = useState<RangeKey>('3M');
  const [selected, setSelected] = useState<{ index: number; value: number } | null>(null);

  const visible = useMemo(() => {
    const days = RANGES.find((r) => r.key === range)?.days;
    if (!days) return points;
    const cutoff = Date.now() - days * 24 * 60 * 60 * 1000;
    return points.filter((p) => new Date(p.date).getTime() >= cutoff);
  }, [points, range]);

  const chartData = useMemo(
    () => ({
      labels: visible.map(() => ''),
      datasets: [{ data: visible.map((p) => p.value), color: () => colors.primary, strokeWidth: 2.5 }],
    }),
    [visible, colors.primary]
  );

  return (
    <View>
      <View style={styles.pillRow}>
        {RANGES.map((r) => {
          const active = r.key === range;
          return (
            <Pressable
              key={r.key}
              onPress={() => { setRange(r.key); setSelected(null); }}
              style={[styles.pill, active && styles.pillActive]}
            >
              <Text style={[styles.pillText, active && styles.pillTextActive]}>{r.label}</Text>
            </Pressable>
          );
        })}
      </View>
      {visible.length >= 1 ? (
        <>
          <LineChart
            data={chartData}
            width={width}
            height={height}
            chartConfig={chartConfig}
            bezier
            withDots
            withShadow={false}
            withInnerLines
            withVerticalLabels={false}
            withHorizontalLabels={false}
            onDataPointClick={(d) => setSelected({ index: d.index, value: d.value })}
            style={styles.chart}
          />
          {selected && visible[selected.index] ? (
            <View style={styles.inspectPill}>
              <Text style={styles.inspectText}>
                {formatDateShortMK(visible[selected.index].date)} · {formatNumberMK(selected.value)} {unit}
              </Text>
            </View>
          ) : null}
        </>
      ) : (
        <Text style={styles.empty}>
          {points.length >= 1 ? 'Нема мерења во овој период.' : emptyText}
        </Text>
      )}
    </View>
  );
};

export const TrendLineChart = React.memo(TrendLineChartComponent);

const makeStyles = (c: AppColors) => StyleSheet.create({
  pillRow: { flexDirection: 'row', gap: 8, marginBottom: 10 },
  pill: { paddingHorizontal: 12, paddingVertical: 5, borderRadius: 999, backgroundColor: c.surface, borderWidth: 1, borderColor: c.border },
  pillActive: { backgroundColor: c.primaryTint, borderColor: c.primaryTintBorder },
  pillText: { fontFamily: FONTS.medium, fontSize: 12, color: c.textSecondary },
  pillTextActive: { color: c.primaryLight },
  chart: { marginLeft: -12 },
  inspectPill: { alignSelf: 'flex-start', marginTop: 4, paddingHorizontal: 10, paddingVertical: 4, borderRadius: 999, backgroundColor: c.primaryTint },
  inspectText: { fontFamily: FONTS.medium, fontSize: 12, color: c.primaryLight },
  empty: { fontFamily: FONTS.regular, fontSize: 13, color: c.textSecondary, paddingVertical: 16 },
});
