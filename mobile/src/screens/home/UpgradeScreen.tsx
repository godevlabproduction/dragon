/**
 * UpgradeScreen
 *
 * Paywall with RevenueCat pricing and purchase flow
 */

import React, { useState, useEffect } from 'react';
import {
  View,
  Text,
  StyleSheet,
  ScrollView,
  TouchableOpacity,
  Alert,
  ImageBackground,
  } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useNavigation } from '@react-navigation/native';
import { LinearGradient } from 'expo-linear-gradient';
import { X, Check, Minus, Zap, Dumbbell, Headphones, Library } from 'lucide-react-native';
import type { PurchasesPackage } from 'react-native-purchases';
import { useSubscriptionContext } from '../../contexts/SubscriptionContext';
import { LoadingSpinner } from '../../components/common';
import { FONTS, SPACING, PRICING } from '../../utils/constants';
import { AmbientBackground } from '../../components/ui/Glass';
import { useTheme } from '../../theme/ThemeContext';
import type { AppColors } from '../../theme/palettes';

type PlanType = 'monthly' | 'annual';

interface BenefitItem {
  Icon: typeof Dumbbell;
  title: string;
  description: string;
}

const BENEFITS: BenefitItem[] = [
  {
    Icon: Dumbbell,
    title: 'Персонализирани планови',
    description: 'Програми прилагодени на твоето ниво, цели и достапна опрема.',
  },
  {
    Icon: Headphones,
    title: '1-на-1 поддршка',
    description: 'Директен контакт со тренер за сите твои прашања и корекции.',
  },
  {
    Icon: Library,
    title: 'Целосна библиотека',
    description: 'Над 500+ вежби со детални видео инструкции за совршена форма.',
  },
];

interface ComparisonRow {
  feature: string;
  free: boolean;
}

const COMPARISON_ROWS: ComparisonRow[] = [
  { feature: 'Основни вежби', free: true },
  { feature: 'Следење на напредок', free: true },
  { feature: 'Персонализирана диета', free: false },
  { feature: 'Директен чат со тренер', free: false },
  { feature: 'Пристап до заедницата', free: false },
];

const MONTHLY_PRICE = `${PRICING.CURRENCY_SYMBOL}${PRICING.MONTHLY_EUR.toFixed(2)}`;
const ANNUAL_PRICE = `${PRICING.CURRENCY_SYMBOL}${PRICING.YEARLY_EUR.toFixed(2)}`;
const ANNUAL_MONTHLY_EQUIVALENT = `${PRICING.CURRENCY_SYMBOL}${(PRICING.YEARLY_EUR / 12).toFixed(2)}`;
const ANNUAL_DISCOUNT_PERCENT = Math.round(PRICING.YEARLY_DISCOUNT * 100);

const UpgradeScreen: React.FC = () => {
  const navigation = useNavigation();
  const { colors } = useTheme();
  const styles = React.useMemo(() => makeStyles(colors), [colors]);
  const { isPremium, offerings, purchaseSubscription, restorePurchases } =
    useSubscriptionContext();

  const [selectedPackage, setSelectedPackage] = useState<PurchasesPackage | null>(null);
  const [selectedPlan, setSelectedPlan] = useState<PlanType>('monthly');
  const [purchasing, setPurchasing] = useState(false);

  useEffect(() => {
    // Auto-select monthly package by default
    if (offerings?.current?.monthly) {
      setSelectedPackage(offerings.current.monthly);
    }
  }, [offerings]);

  // If already premium, redirect back
  useEffect(() => {
    if (isPremium) {
      navigation.goBack();
    }
  }, [isPremium, navigation]);

  const selectPlan = (plan: PlanType) => {
    setSelectedPlan(plan);

    if (plan === 'monthly' && offerings?.current?.monthly) {
      setSelectedPackage(offerings.current.monthly);
    } else if (plan === 'annual' && offerings?.current?.annual) {
      setSelectedPackage(offerings.current.annual);
    }
  };

  const handlePurchase = async () => {
    if (!selectedPackage) {
      Alert.alert('Грешка', 'Изберете пакет.');
      return;
    }

    setPurchasing(true);

    try {
      const result = await purchaseSubscription(selectedPackage);

      if (result.success) {
        Alert.alert(
          'Честитки! 🎉',
          'Успешно се претплативте на Premium. Уживајте во сите карактеристики!',
          [
            {
              text: 'Продолжи',
              onPress: () => {
                navigation.reset({
                  index: 0,
                  routes: [{ name: 'Main' as never }],
                });
              },
            },
          ]
        );
      } else {
        Alert.alert('Откажано', 'Претплатата беше откажана.');
      }
    } catch (error: any) {
      Alert.alert('Грешка', error.message || 'Неуспешна претплата.');
    } finally {
      setPurchasing(false);
    }
  };

  const handleRestore = async () => {
    try {
      const result = await restorePurchases();
      if (result.success) {
        Alert.alert('Успех', 'Вашите купувања се вратени.');
      } else {
        Alert.alert('Инфо', 'Не се пронајдени активни претплати.');
      }
    } catch (error) {
      Alert.alert('Грешка', 'Неуспешно вратување.');
    }
  };

  if (purchasing) {
    return <LoadingSpinner fullScreen text="Обработка на претплата..." />;
  }

  return (
    <SafeAreaView style={styles.container}>
      <AmbientBackground />
      {/* Header */}
      <View style={styles.header}>
        <TouchableOpacity
          onPress={() => navigation.goBack()}
          style={styles.closeButton}
          activeOpacity={0.7}
          hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}
        >
          <X size={24} color={colors.text} />
        </TouchableOpacity>
        <Text style={styles.headerTitle}>Premium</Text>
        <View style={styles.headerBadge}>
          <Text style={styles.headerBadgeText}>PREMIUM</Text>
        </View>
      </View>

      <ScrollView
        style={styles.scroll}
        contentContainerStyle={styles.content}
        showsVerticalScrollIndicator={false}
      >
        {/* Hero */}
        <ImageBackground
          source={require('../../../assets/images/auth-background.png')}
          style={styles.hero}
          resizeMode="cover"
        >
          <LinearGradient
            colors={[
              'rgba(9,9,9,0.35)',
              'rgba(9,9,9,0.55)',
              'rgba(9,9,9,0.85)',
              'rgba(19,19,19,1)',
            ]}
            style={StyleSheet.absoluteFillObject}
          />
          <View style={styles.heroContent}>
            <View style={styles.eyebrowBadge}>
              <Text style={styles.eyebrowText}>ВРЕМЕ Е ЗА ПРОМЕНА</Text>
            </View>
            <Text style={styles.heroTitle}>Стани најдобрата верзија од себе</Text>
            <Text style={styles.heroSubtitle}>
              Добиј пристап до алатките што ги користат професионалците и
              забрзај ги своите резултати денес.
            </Text>
          </View>
        </ImageBackground>

        {/* Benefits */}
        <View style={styles.benefits}>
          {BENEFITS.map(({ Icon, title, description }) => (
            <View key={title} style={styles.benefitCard}>
              <Icon size={28} color={colors.primary} />
              <Text style={styles.benefitTitle}>{title}</Text>
              <Text style={styles.benefitDescription}>{description}</Text>
            </View>
          ))}
        </View>

        {/* Comparison Table */}
        <View style={styles.comparisonCard}>
          <View style={styles.comparisonHeaderRow}>
            <Text style={[styles.comparisonHeaderCell, styles.comparisonFeatureCol]}>
              Карактеристики
            </Text>
            <Text style={[styles.comparisonHeaderCell, styles.comparisonIconCol, styles.mutedText]}>
              Free
            </Text>
            <Text style={[styles.comparisonHeaderCell, styles.comparisonIconCol, styles.goldText]}>
              Premium
            </Text>
          </View>

          {COMPARISON_ROWS.map((row, index) => (
            <View
              key={row.feature}
              style={[
                styles.comparisonRow,
                index === COMPARISON_ROWS.length - 1 && styles.comparisonRowLast,
              ]}
            >
              <Text style={[styles.comparisonFeatureCol, styles.comparisonFeatureText]}>
                {row.feature}
              </Text>
              <View style={styles.comparisonIconCol}>
                {row.free ? (
                  <Check size={18} color={colors.textMuted} />
                ) : (
                  <Minus size={18} color={colors.textMuted} />
                )}
              </View>
              <View style={styles.comparisonIconCol}>
                <Check size={18} color={colors.primary} />
              </View>
            </View>
          ))}
        </View>

        {/* Plan Selector */}
        <View style={styles.pricingContainer}>
          <Text style={styles.pricingTitle}>Избери го твојот план</Text>

          <TouchableOpacity
            style={[
              styles.planCard,
              selectedPlan === 'monthly' && styles.planCardSelected,
            ]}
            onPress={() => selectPlan('monthly')}
            activeOpacity={0.8}
          >
            <View
              style={[
                styles.radio,
                selectedPlan === 'monthly' && styles.radioSelected,
              ]}
            />
            <View style={styles.planInfo}>
              <Text style={styles.planName}>Месечно</Text>
              <Text style={styles.planDesc}>Плаќај секој месец</Text>
            </View>
            <View style={styles.planPriceBlock}>
              <Text style={styles.planPrice}>{MONTHLY_PRICE}</Text>
              <Text style={styles.planPriceUnit}>/ месец</Text>
            </View>
          </TouchableOpacity>

          <TouchableOpacity
            style={[
              styles.planCard,
              styles.planCardWithBadge,
              selectedPlan === 'annual' && styles.planCardSelected,
            ]}
            onPress={() => selectPlan('annual')}
            activeOpacity={0.8}
          >
            <View style={styles.bestValueBadge}>
              <Text style={styles.bestValueBadgeText}>НАЈДОБРА ВРЕДНОСТ</Text>
            </View>
            <View
              style={[
                styles.radio,
                selectedPlan === 'annual' && styles.radioSelected,
              ]}
            />
            <View style={styles.planInfo}>
              <Text style={styles.planName}>Годишно</Text>
              <Text style={styles.planDesc}>
                {ANNUAL_PRICE} (Заштеди {ANNUAL_DISCOUNT_PERCENT}%)
              </Text>
            </View>
            <View style={styles.planPriceBlock}>
              <Text style={styles.planPrice}>~{ANNUAL_MONTHLY_EQUIVALENT}</Text>
              <Text style={styles.planPriceUnit}>/ месец</Text>
            </View>
          </TouchableOpacity>
        </View>

        <TouchableOpacity onPress={handleRestore} style={styles.restoreLinkWrap}>
          <Text style={styles.restoreLink}>Врати купувања</Text>
        </TouchableOpacity>
      </ScrollView>

      {/* Sticky CTA */}
      <View style={styles.footer}>
        <TouchableOpacity
          style={[styles.ctaButton, !selectedPackage && styles.ctaButtonDisabled]}
          onPress={handlePurchase}
          activeOpacity={0.85}
        >
          <Text style={styles.ctaButtonText}>Премини на Premium</Text>
          <Zap size={20} color={colors.onPrimary} />
        </TouchableOpacity>
        <Text style={styles.footerCaption}>
          Откажи во секое време. Без скриени трошоци.
        </Text>
      </View>
    </SafeAreaView>
  );
};

const makeStyles = (c: AppColors) => StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: c.background,
  },
  scroll: {
    flex: 1,
  },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: SPACING.md,
    height: 64,
    backgroundColor: c.background,
    borderBottomWidth: 1,
    borderBottomColor: c.border,
  },
  closeButton: {
    width: 40,
    height: 40,
    alignItems: 'center',
    justifyContent: 'center',
    marginLeft: -SPACING.sm,
  },
  headerTitle: {
    fontSize: FONTS.sizes.lg,
    fontFamily: FONTS.heading,
    color: c.text,
  },
  headerBadge: {
    borderWidth: 1,
    borderColor: c.border,
    borderRadius: 9999,
    paddingHorizontal: SPACING.sm,
    paddingVertical: 4,
  },
  headerBadgeText: {
    fontSize: FONTS.sizes.xs,
    fontFamily: FONTS.bodyBold,
    color: c.textMuted,
    letterSpacing: 1,
  },
  content: {
    paddingBottom: SPACING.xl,
  },
  hero: {
    height: 340,
    justifyContent: 'flex-end',
    padding: SPACING.md,
    backgroundColor: c.surface,
  },
  heroContent: {
    position: 'relative',
  },
  eyebrowBadge: {
    alignSelf: 'flex-start',
    backgroundColor: 'rgba(56,189,248,0.12)',
    paddingHorizontal: SPACING.sm,
    paddingVertical: 4,
    borderRadius: 9999,
    marginBottom: SPACING.xs,
  },
  eyebrowText: {
    fontSize: FONTS.sizes.xs,
    fontFamily: FONTS.bodyBold,
    color: c.primary,
    letterSpacing: 1,
  },
  heroTitle: {
    fontSize: FONTS.sizes.xxxl,
    fontFamily: FONTS.headingBold,
    color: c.text,
    marginBottom: SPACING.xs,
  },
  heroSubtitle: {
    fontSize: FONTS.sizes.md,
    fontFamily: FONTS.body,
    color: c.textMuted,
  },
  benefits: {
    paddingHorizontal: SPACING.md,
    paddingTop: SPACING.lg,
    gap: SPACING.md,
  },
  benefitCard: {
    backgroundColor: c.surface,
    borderWidth: 1,
    borderColor: c.border,
    borderRadius: 12,
    padding: SPACING.md,
    marginBottom: SPACING.md,
  },
  benefitTitle: {
    fontSize: FONTS.sizes.md,
    fontFamily: FONTS.heading,
    color: c.text,
    marginTop: SPACING.sm,
    marginBottom: SPACING.xs,
  },
  benefitDescription: {
    fontSize: FONTS.sizes.sm,
    fontFamily: FONTS.body,
    color: c.textMuted,
  },
  comparisonCard: {
    marginHorizontal: SPACING.md,
    marginTop: SPACING.md,
    backgroundColor: c.surface,
    borderWidth: 1,
    borderColor: c.border,
    borderRadius: 12,
    overflow: 'hidden',
  },
  comparisonHeaderRow: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: c.background,
    borderBottomWidth: 1,
    borderBottomColor: c.border,
    paddingVertical: SPACING.sm,
    paddingHorizontal: SPACING.md,
  },
  comparisonHeaderCell: {
    fontSize: FONTS.sizes.sm,
    fontFamily: FONTS.heading,
    color: c.text,
  },
  comparisonRow: {
    flexDirection: 'row',
    alignItems: 'center',
    borderBottomWidth: 1,
    borderBottomColor: c.border,
    paddingVertical: SPACING.sm,
    paddingHorizontal: SPACING.md,
  },
  comparisonRowLast: {
    borderBottomWidth: 0,
  },
  comparisonFeatureCol: {
    flex: 1,
  },
  comparisonFeatureText: {
    fontSize: FONTS.sizes.sm,
    fontFamily: FONTS.body,
    color: c.textSecondary,
  },
  comparisonIconCol: {
    width: 56,
    alignItems: 'center',
  },
  mutedText: {
    color: c.textMuted,
    textAlign: 'center',
  },
  goldText: {
    color: c.primary,
    textAlign: 'center',
  },
  pricingContainer: {
    paddingHorizontal: SPACING.md,
    marginTop: SPACING.xl,
  },
  pricingTitle: {
    fontSize: FONTS.sizes.xl,
    fontFamily: FONTS.headingBold,
    color: c.text,
    textAlign: 'center',
    marginBottom: SPACING.md,
  },
  planCard: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: c.surface,
    borderWidth: 1,
    borderColor: c.border,
    borderRadius: 12,
    padding: SPACING.md,
    marginBottom: SPACING.md,
  },
  planCardWithBadge: {
    marginTop: SPACING.sm,
  },
  planCardSelected: {
    borderWidth: 2,
    borderColor: c.primary,
  },
  bestValueBadge: {
    position: 'absolute',
    top: -12,
    left: SPACING.md,
    backgroundColor: c.primary,
    paddingHorizontal: SPACING.sm,
    paddingVertical: 2,
    borderRadius: 9999,
  },
  bestValueBadgeText: {
    fontSize: 10,
    fontFamily: FONTS.bodyBold,
    color: c.onPrimary,
    letterSpacing: 0.5,
  },
  radio: {
    width: 20,
    height: 20,
    borderRadius: 9999,
    borderWidth: 1,
    borderColor: c.border,
    marginRight: SPACING.md,
  },
  radioSelected: {
    borderWidth: 6,
    borderColor: c.primary,
  },
  planInfo: {
    flex: 1,
  },
  planName: {
    fontSize: FONTS.sizes.md,
    fontFamily: FONTS.heading,
    color: c.text,
    marginBottom: 2,
  },
  planDesc: {
    fontSize: FONTS.sizes.sm,
    fontFamily: FONTS.body,
    color: c.textMuted,
  },
  planPriceBlock: {
    alignItems: 'flex-end',
  },
  planPrice: {
    fontSize: FONTS.sizes.md,
    fontFamily: FONTS.heading,
    color: c.primary,
  },
  planPriceUnit: {
    fontSize: FONTS.sizes.xs,
    fontFamily: FONTS.body,
    color: c.textMuted,
  },
  restoreLinkWrap: {
    marginTop: SPACING.sm,
  },
  restoreLink: {
    fontSize: FONTS.sizes.sm,
    fontFamily: FONTS.bodyMedium,
    color: c.primary,
    textAlign: 'center',
  },
  footer: {
    paddingHorizontal: SPACING.md,
    paddingTop: SPACING.md,
    paddingBottom: SPACING.lg,
    backgroundColor: c.surface,
    borderTopWidth: 1,
    borderTopColor: c.border,
  },
  ctaButton: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: SPACING.sm,
    backgroundColor: c.primary,
    height: 56,
    borderRadius: 12,
  },
  ctaButtonDisabled: {
    opacity: 0.6,
  },
  ctaButtonText: {
    fontSize: FONTS.sizes.md,
    fontFamily: FONTS.heading,
    color: c.onPrimary,
  },
  footerCaption: {
    fontSize: FONTS.sizes.xs,
    fontFamily: FONTS.body,
    color: c.textMuted,
    textAlign: 'center',
    marginTop: SPACING.sm,
  },
});

export default UpgradeScreen;
