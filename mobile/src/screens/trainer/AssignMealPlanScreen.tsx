/**
 * AssignMealPlanScreen · full-screen client picker to assign a meal plan.
 */

import React, { useEffect, useState } from 'react';
import { View, Text, StyleSheet, TouchableOpacity, ScrollView, Alert } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useNavigation, useRoute, RouteProp } from '@react-navigation/native';
import { ChevronLeft, CheckSquare, Square } from 'lucide-react-native';
import { Button, LoadingSpinner } from '../../components/common';
import { useMealPlanBuilder } from '../../hooks/useMealPlanBuilder';
import { supabase } from '../../services/supabase';
import { RootStackParamList } from '../../navigation/types';
import { FONTS } from '../../utils/constants';
import { useTheme } from '../../theme/ThemeContext';
import { AmbientBackground } from '../../components/ui/Glass';
import type { AppColors } from '../../theme/palettes';

type ClientRow = { id: string; full_name: string | null; username: string; avatar_url: string | null };

const AssignMealPlanScreen: React.FC = () => {
  const navigation = useNavigation<any>();
  const route = useRoute<RouteProp<RootStackParamList, 'AssignMealPlan'>>();
  const { planId, planName } = route.params;
  const { colors } = useTheme();
  const styles = React.useMemo(() => makeStyles(colors), [colors]);
  const { assignToClients } = useMealPlanBuilder();

  const [clients, setClients] = useState<ClientRow[]>([]);
  const [clientsLoading, setClientsLoading] = useState(true);
  const [selectedClientIds, setSelectedClientIds] = useState<string[]>([]);
  const [assigning, setAssigning] = useState(false);

  useEffect(() => {
    (async () => {
      setClientsLoading(true);
      const { data, error } = await supabase
        .from('profiles')
        .select('id, full_name, username, avatar_url')
        .eq('is_trainer', false)
        .order('full_name');
      setClientsLoading(false);
      if (error) {
        Alert.alert('Грешка', 'Не успеа вчитувањето на клиентите.');
        return;
      }
      setClients((data ?? []) as ClientRow[]);
    })();
  }, []);

  const toggleClient = (id: string) => {
    setSelectedClientIds(prev => (prev.includes(id) ? prev.filter(x => x !== id) : [...prev, id]));
  };

  const handleAssignToClients = async () => {
    if (selectedClientIds.length === 0) return;
    setAssigning(true);
    const result = await assignToClients(planId, selectedClientIds);
    setAssigning(false);
    if (result.success) {
      Alert.alert('Готово', `Планот е доделен на ${result.assigned} клиенти.`);
      navigation.goBack();
    } else {
      Alert.alert('Грешка', result.error || 'Не успеа доделувањето.');
    }
  };

  return (
    <View style={styles.root}>
      <AmbientBackground />
      <SafeAreaView style={styles.safe}>
      <View style={styles.headerRow}>
        <TouchableOpacity onPress={() => navigation.goBack()} hitSlop={8} style={styles.backButton}>
          <ChevronLeft size={26} color={colors.text} />
        </TouchableOpacity>
        <Text style={styles.heading}>Додели на клиенти</Text>
        <View style={styles.spacer} />
      </View>

      <Text style={styles.subtitle}>Изберете клиенти за „{planName}“.</Text>

      <ScrollView style={styles.scroll} contentContainerStyle={styles.scrollContent}>
        {clientsLoading ? (
          <LoadingSpinner text="Вчитување..." />
        ) : clients.length === 0 ? (
          <Text style={styles.helper}>Нема клиенти.</Text>
        ) : (
          clients.map(client => {
            const checked = selectedClientIds.includes(client.id);
            const label = client.full_name?.trim() || `@${client.username}`;
            return (
              <TouchableOpacity
                key={client.id}
                style={styles.clientRow}
                onPress={() => toggleClient(client.id)}
                activeOpacity={0.7}
                accessibilityRole="checkbox"
                accessibilityState={{ checked }}
                accessibilityLabel={label}
              >
                {checked ? (
                  <CheckSquare size={20} color={colors.primary} />
                ) : (
                  <Square size={20} color={colors.textMuted} />
                )}
                <Text style={styles.clientRowName} numberOfLines={1}>{label}</Text>
              </TouchableOpacity>
            );
          })
        )}
      </ScrollView>

      <View style={styles.footer}>
        <Button
          title={selectedClientIds.length > 0 ? `Додели (${selectedClientIds.length})` : 'Додели'}
          onPress={handleAssignToClients}
          variant="primary"
          fullWidth
          loading={assigning}
          disabled={selectedClientIds.length === 0}
        />
      </View>
      </SafeAreaView>
    </View>
  );
};

export default AssignMealPlanScreen;

const makeStyles = (c: AppColors) => StyleSheet.create({
  root: {
    flex: 1,
    backgroundColor: c.background,
  },
  safe: {
    flex: 1,
    backgroundColor: 'transparent',
  },
  headerRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 20,
    paddingTop: 16,
    paddingBottom: 12,
  },
  backButton: {
    padding: 2,
  },
  spacer: {
    width: 32,
  },
  heading: {
    fontFamily: FONTS.headingBold,
    fontSize: FONTS.sizes.lg,
    color: c.text,
  },
  subtitle: {
    fontFamily: FONTS.body,
    fontSize: FONTS.sizes.sm,
    color: c.textMuted,
    paddingHorizontal: 20,
    marginBottom: 8,
  },
  scroll: {
    flex: 1,
  },
  scrollContent: {
    paddingHorizontal: 20,
    paddingBottom: 24,
  },
  helper: {
    fontFamily: FONTS.body,
    fontSize: FONTS.sizes.sm,
    color: c.textMuted,
  },
  clientRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    paddingVertical: 14,
    borderBottomWidth: 1,
    borderBottomColor: c.border,
  },
  clientRowName: {
    flex: 1,
    fontFamily: FONTS.bodyMedium,
    fontSize: FONTS.sizes.md,
    color: c.text,
  },
  footer: {
    paddingHorizontal: 20,
    paddingTop: 10,
    paddingBottom: 30,
    borderTopWidth: 1,
    borderTopColor: c.border,
  },
});
