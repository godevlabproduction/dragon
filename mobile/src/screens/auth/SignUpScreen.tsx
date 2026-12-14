/**
 * SignUpScreen · passwordless
 *
 * Name + username + email; a 6-digit code is emailed and verified on the
 * OTP screen. The profile row is created after verification (RLS-safe).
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
import { validateEmail, validateUsername } from '../../utils/validators';

type SignUpScreenProps = StackScreenProps<AuthStackParamList, 'SignUp'>;

const SignUpScreen: React.FC<SignUpScreenProps> = ({ navigation }) => {
  const { sendOtp } = useAuthContext();
  const { colors } = useTheme();
  const styles = React.useMemo(() => makeStyles(colors), [colors]);

  const [fullName, setFullName] = useState('');
  const [username, setUsername] = useState('');
  const [email, setEmail] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);

  const handleSignUp = async () => {
    const trimmedEmail = email.trim().toLowerCase();
    const trimmedUsername = username.trim();

    const usernameValidation = validateUsername(trimmedUsername);
    if (!usernameValidation.isValid) {
      setError(usernameValidation.error || 'Невалидно корисничко име.');
      return;
    }

    const emailValidation = validateEmail(trimmedEmail);
    if (!emailValidation.isValid) {
      setError(emailValidation.error || 'Внесете валидна email адреса.');
      return;
    }

    setError(null);
    setLoading(true);
    const result = await sendOtp(trimmedEmail, {
      allowCreate: true,
      username: trimmedUsername,
      fullName: fullName.trim() || undefined,
    });
    setLoading(false);

    if (result.success) {
      navigation.navigate('OTP', { email: trimmedEmail, username: trimmedUsername });
    } else {
      setError(result.error || 'Неуспешна регистрација. Обидете се повторно.');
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

          <BrandEmblem size={112} style={styles.logo} />
          <Text style={styles.title}>Регистрирај се</Text>
          <Text style={styles.subtitle}>
            Пополнете ги податоците и ќе ви испратиме 6-цифрен код на email за
            потврда. Без лозинки.
          </Text>

          <Input
            label="Име и презиме"
            value={fullName}
            onChangeText={setFullName}
            placeholder="пр. Марко Марковски"
            autoCapitalize="words"
            autoComplete="name"
          />

          <Input
            label="Корисничко име"
            value={username}
            onChangeText={setUsername}
            placeholder="пр. marko123"
            autoCapitalize="none"
            autoComplete="username"
          />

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

          <Button
            title={loading ? 'Испраќање...' : 'Испрати код'}
            onPress={handleSignUp}
            variant="primary"
            fullWidth
            disabled={loading || !email.trim() || !username.trim()}
            style={styles.submitButton}
          />

          <View style={styles.footerRow}>
            <Text style={styles.footerText}>Веќе имате сметка?</Text>
            <TouchableOpacity onPress={() => navigation.navigate('Login')}>
              <Text style={styles.footerLink}>Најави се</Text>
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
    marginTop: SPACING.xl,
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

export default SignUpScreen;
