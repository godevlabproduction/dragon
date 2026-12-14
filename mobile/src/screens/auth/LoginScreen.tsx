/**
 * LoginScreen · passwordless
 *
 * Email-only: sends a 6-digit code to the user's inbox, then hands off
 * to the OTP screen for verification.
 */

import React, { useState } from 'react';
import {
  View,
  Text,
  StyleSheet,
  TouchableOpacity,
  Platform,
  ScrollView,
} from 'react-native';
import { KeyboardAvoidingView } from '../../components/ui/KeyboardAvoidingView';
import { SafeAreaView } from 'react-native-safe-area-context';
import { AmbientBackground } from '../../components/ui/Glass';
import { BrandEmblem } from '../../components/ui/BrandEmblem';
import { ChevronLeft } from 'lucide-react-native';
import { StackScreenProps } from '@react-navigation/stack';
import { AuthStackParamList } from '../../navigation/types';
import { useAuthContext } from '../../contexts/AuthContext';
import { Button, Input, ErrorMessage } from '../../components/common';
import { FONTS, SPACING } from '../../utils/constants';
import { useTheme } from '../../theme/ThemeContext';
import type { AppColors } from '../../theme/palettes';
import { validateEmail } from '../../utils/validators';

type LoginScreenProps = StackScreenProps<AuthStackParamList, 'Login'>;

const LoginScreen: React.FC<LoginScreenProps> = ({ navigation }) => {
  const { sendOtp } = useAuthContext();
  const { colors } = useTheme();
  const styles = React.useMemo(() => makeStyles(colors), [colors]);
  const [email, setEmail] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);

  const handleSendCode = async () => {
    const trimmed = email.trim().toLowerCase();
    const validation = validateEmail(trimmed);
    if (!validation.isValid) {
      setError(validation.error || 'Внесете валидна email адреса.');
      return;
    }

    setError(null);
    setLoading(true);
    const result = await sendOtp(trimmed, { allowCreate: false });
    setLoading(false);

    if (result.success) {
      navigation.navigate('OTP', { email: trimmed, username: '' });
    } else {
      setError(result.error || 'Неуспешно испраќање на код.');
    }
  };

  return (
    <SafeAreaView style={styles.safe}>
      <AmbientBackground />
      <KeyboardAvoidingView
        style={styles.flex}
        behavior={Platform.OS === 'ios' ? 'padding' : 'height'}
      >
        <ScrollView
          contentContainerStyle={styles.content}
          keyboardShouldPersistTaps="handled"
          showsVerticalScrollIndicator={false}
        >
          <TouchableOpacity
            onPress={() => navigation.navigate('Welcome')}
            style={styles.backButton}
            accessibilityRole="button"
            accessibilityLabel="Назад"
          >
            <ChevronLeft size={24} color={colors.text} />
          </TouchableOpacity>

          <BrandEmblem size={180} variant="logo" style={styles.logo} />
          <Text style={styles.title}>Најави се</Text>
          <Text style={styles.subtitle}>
            Внесете го вашиот email и ќе ви испратиме 6-цифрен код за најава.
            Без лозинки.
          </Text>

          <Input
            label="Email"
            value={email}
            onChangeText={setEmail}
            placeholder="ime@primer.com"
            keyboardType="email-address"
            autoCapitalize="none"
            autoComplete="email"
            textContentType="emailAddress"
          />

          {error && <ErrorMessage message={error} />}

          {error && (
            <TouchableOpacity
              onPress={() => {
                const trimmed = email.trim().toLowerCase();
                if (validateEmail(trimmed).isValid) {
                  navigation.navigate('OTP', { email: trimmed, username: '' });
                }
              }}
              style={styles.haveCodeLink}
            >
              <Text style={styles.haveCodeText}>Веќе имам код</Text>
            </TouchableOpacity>
          )}

          <Button
            title={loading ? 'Испраќање...' : 'Испрати код'}
            onPress={handleSendCode}
            variant="primary"
            fullWidth
            disabled={loading || !email.trim()}
            style={styles.submitButton}
          />

          <View style={styles.footerRow}>
            <Text style={styles.footerText}>Немате сметка?</Text>
            <TouchableOpacity onPress={() => navigation.navigate('SignUp')}>
              <Text style={styles.footerLink}>Регистрирај се</Text>
            </TouchableOpacity>
          </View>
        </ScrollView>
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
};

const makeStyles = (c: AppColors) => StyleSheet.create({
  logo: {
    alignSelf: 'center',
    marginBottom: SPACING.md,
  },
  safe: {
    flex: 1,
    backgroundColor: c.background,
  },
  flex: {
    flex: 1,
  },
  content: {
    flexGrow: 1,
    padding: SPACING.xl,
    justifyContent: 'center',
  },
  backButton: {
    position: 'absolute',
    top: SPACING.md,
    left: SPACING.md,
    width: 44,
    height: 44,
    alignItems: 'center',
    justifyContent: 'center',
  },
  title: {
    fontFamily: FONTS.headingBold,
    fontSize: FONTS.sizes.xxxl,
    color: c.text,
    marginBottom: SPACING.sm,
  },
  subtitle: {
    fontFamily: FONTS.body,
    fontSize: FONTS.sizes.md,
    lineHeight: 22,
    color: c.textSecondary,
    marginBottom: SPACING.xl,
  },
  submitButton: {
    marginTop: SPACING.md,
  },
  haveCodeLink: {
    alignItems: 'center',
    paddingVertical: SPACING.sm,
  },
  haveCodeText: {
    fontFamily: FONTS.bodyBold,
    fontSize: FONTS.sizes.sm,
    color: c.primary,
    textDecorationLine: 'underline',
  },
  footerRow: {
    flexDirection: 'row',
    justifyContent: 'center',
    gap: SPACING.xs,
    marginTop: SPACING.xl,
  },
  footerText: {
    fontFamily: FONTS.body,
    fontSize: FONTS.sizes.sm,
    color: c.textMuted,
  },
  footerLink: {
    fontFamily: FONTS.bodyBold,
    fontSize: FONTS.sizes.sm,
    color: c.primary,
  },
});

export default LoginScreen;
