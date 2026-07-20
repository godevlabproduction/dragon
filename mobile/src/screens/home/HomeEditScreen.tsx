/**
 * HomeEditScreen — Samsung-Health-style Home customization: drag to reorder,
 * toggle each card on/off. Saves the ordered layout to the user's profile.
 */

import React, { useState } from 'react';
import { View, Text, StyleSheet, TouchableOpacity, Switch, Alert } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useNavigation } from '@react-navigation/native';
import DraggableFlatList, {
  RenderItemParams,
  ScaleDecorator,
} from 'react-native-draggable-flatlist';
import { ArrowLeft, GripVertical } from 'lucide-react-native';
import { AmbientBackground } from '../../components/ui/Glass';
import { useHomeLayout } from '../../hooks/useHomeLayout';
import { HomeLayoutItem } from '../../components/home/homeLayout';
import { HOME_CARDS } from '../../components/home/homeCards';
import { FONTS, SPACING } from '../../utils/constants';
import { useTheme } from '../../theme/ThemeContext';
import type { AppColors } from '../../theme/palettes';

const HomeEditScreen: React.FC = () => {
  const navigation = useNavigation<any>();
  const { colors } = useTheme();
  const styles = React.useMemo(() => makeStyles(colors), [colors]);
  const { layout, save } = useHomeLayout();
  const [items, setItems] = useState<HomeLayoutItem[]>(layout);
  const [saving, setSaving] = useState(false);

  const toggle = (key: string) =>
    setItems(prev =>
      prev.map(i => (i.key === key ? { ...i, visible: !i.visible } : i))
    );

  const handleSave = async () => {
    setSaving(true);
    const res = await save(items);
    setSaving(false);
    if (res.success) {
      navigation.goBack();
    } else {
      Alert.alert('Грешка', res.error ?? 'Неуспешно зачувување.');
    }
  };

  const renderItem = ({ item, drag, isActive }: RenderItemParams<HomeLayoutItem>) => {
    const meta = HOME_CARDS[item.key];
    const Icon = meta.icon;
    return (
      <ScaleDecorator>
        <View style={[styles.row, isActive && styles.rowActive]}>
          <TouchableOpacity onPressIn={drag} disabled={isActive} hitSlop={10} style={styles.handle}>
            <GripVertical size={20} color={colors.textMuted} />
          </TouchableOpacity>
          <Icon size={20} color={item.visible ? colors.primary : colors.textMuted} />
          <Text style={[styles.label, !item.visible && styles.labelOff]} numberOfLines={1}>
            {meta.label}
          </Text>
          <Switch
            value={item.visible}
            onValueChange={() => toggle(item.key)}
            trackColor={{ false: colors.surfaceHighest, true: 'rgba(56,189,248,0.5)' }}
            thumbColor={item.visible ? colors.primary : '#f4f3f4'}
          />
        </View>
      </ScaleDecorator>
    );
  };

  return (
    <View style={styles.root}>
      <AmbientBackground />
      <SafeAreaView style={styles.safe} edges={['top', 'left', 'right']}>
        <View style={styles.header}>
          <TouchableOpacity onPress={() => navigation.goBack()} hitSlop={8} style={styles.back}>
            <ArrowLeft size={22} color={colors.text} />
          </TouchableOpacity>
          <Text style={styles.title}>Уреди почетна</Text>
          <TouchableOpacity onPress={handleSave} disabled={saving} hitSlop={8}>
            <Text style={[styles.saveText, saving && { opacity: 0.5 }]}>
              {saving ? 'Се зачувува…' : 'Зачувај'}
            </Text>
          </TouchableOpacity>
        </View>

        <Text style={styles.hint}>Повлечи за да преуредиш · Вклучи/исклучи картички</Text>

        <DraggableFlatList
          data={items}
          keyExtractor={item => item.key}
          onDragEnd={({ data }) => setItems(data)}
          renderItem={renderItem}
          contentContainerStyle={styles.listContent}
          showsVerticalScrollIndicator={false}
        />
      </SafeAreaView>
    </View>
  );
};

export default HomeEditScreen;

const makeStyles = (c: AppColors) => StyleSheet.create({
  root: { flex: 1, backgroundColor: c.background },
  safe: { flex: 1, backgroundColor: 'transparent' },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 20,
    paddingTop: SPACING.xs,
    paddingBottom: 6,
  },
  back: { padding: 2 },
  title: { flex: 1, marginLeft: SPACING.sm, fontFamily: FONTS.heading, fontSize: 20, color: c.text },
  saveText: { fontFamily: FONTS.bodyBold, fontSize: 15, color: c.primary },
  hint: {
    fontFamily: FONTS.body,
    fontSize: 12.5,
    color: c.textMuted,
    paddingHorizontal: 20,
    paddingBottom: 12,
  },
  listContent: { paddingHorizontal: 20, paddingBottom: 40 },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    paddingVertical: 14,
    paddingHorizontal: 14,
    marginBottom: 10,
    borderRadius: 14,
    backgroundColor: c.surface,
    borderWidth: 1,
    borderColor: c.border,
  },
  rowActive: {
    backgroundColor: 'rgba(56,189,248,0.12)',
    borderColor: 'rgba(56,189,248,0.35)',
  },
  handle: { padding: 2 },
  label: { flex: 1, fontFamily: FONTS.bodySemiBold, fontSize: 15, color: c.text },
  labelOff: { color: c.textMuted },
});
