/**
 * OTPScreen
 *
 * 6-digit code verification
 */

import React, { useState, useRef } from 'react';
import {
  View,
  Text,
  StyleSheet,
  TextInput,
  Alert,
  TouchableOpacity,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { AmbientBackground } from '../../components/ui/Glass';
import { Mail } from 'lucide-react-native';
import { useNavigation, useRoute, RouteProp } from '@react-navigation/native';
import { StackNavigationProp } from '@react-navigation/stack';
import { AuthStackParamList } from '../../navigation/types';
import { useAuthContext } from '../../contexts/AuthContext';
import { Button, LoadingSpinner } from '../../components/common';
import { FONTS, SPACING } from '../../utils/constants';
import { useTheme } from '../../theme/ThemeContext';
import type { AppColors } from '../../theme/palettes';

type OTPScreenNavigationProp = StackNavigationProp<AuthStackParamList, 'OTP'>;
type OTPScreenRouteProp = RouteProp<AuthStackParamList, 'OTP'>;

const OTPScreen: React.FC = () => {
  const navigation = useNavigation<OTPScreenNavigationProp>();
  const route = useRoute<OTPScreenRouteProp>();
  const { email, username } = route.params;
  const { verifyOTP, sendOtp } = useAuthContext();
  const { colors } = useTheme();
  const styles = React.useMemo(() => makeStyles(colors), [colors]);

  const [code, setCode] = useState(['', '', '', '', '', '']);
  const [loading, setLoading] = useState(false);
  const [resending, setResending] = useState(false);

  const inputRefs = useRef<Array<TextInput | null>>([]);

  const handleCodeChange = (text: string, index: number) => {
    if (text.length > 1) {
      // Handle paste
      const pastedCode = text.slice(0, 6).split('');
      const newCode = [...code];
      pastedCode.forEach((char, i) => {
        if (index + i < 6) {
          newCode[index + i] = char;
        }
      });
      setCode(newCode);

      // Focus last filled input or verify if complete
      const lastFilledIndex = Math.min(index + pastedCode.length - 1, 5);
      if (lastFilledIndex === 5) {
        inputRefs.current[5]?.blur();
      } else {
        inputRefs.current[lastFilledIndex + 1]?.focus();
      }
      return;
    }

    // Single character input
    const newCode = [...code];
    newCode[index] = text;
    setCode(newCode);

    // Auto-focus next input
    if (text && index < 5) {
      inputRefs.current[index + 1]?.focus();
    }

    // Auto-verify when all 6 digits entered
    if (index === 5 && text) {
      const fullCode = newCode.join('');
      if (fullCode.length === 6) {
        handleVerify(fullCode);
      }
    }
  };

  const handleKeyPress = (key: string, index: number) => {
    if (key === 'Backspace' && !code[index] && index > 0) {
      inputRefs.current[index - 1]?.focus();
    }
  };

  const handleVerify = async (codeToVerify?: string) => {
    const otpCode = codeToVerify || code.join('');

    if (otpCode.length !== 6) {
      Alert.alert('Грешка', 'Внесете 6-цифрен код.');
      return;
    }

    setLoading(true);

    try {
      const result = await verifyOTP(email, otpCode);

      if (result.success) {
        // Session is set — the auth listener swaps to the main navigator.
      } else {
        Alert.alert(
          'Грешка',
          result.error || 'Погрешен код. Проверете го кодот и обидете се повторно.'
        );
        setCode(['', '', '', '', '', '']);
        inputRefs.current[0]?.focus();
      }
    } catch (error) {
      Alert.alert('Грешка', 'Се случи проблем. Проверете ја вашата интернет конекција.');
    } finally {
      setLoading(false);
    }
  };

  const handleResend = async () => {
    setResending(true);

    try {
      // Re-send the code: sign-up flow carries a username, login flow doesn't
      const result = await sendOtp(
        email,
        username ? { allowCreate: true, username } : { allowCreate: false }
      );

      if (result.success) {
        Alert.alert('Успех', 'Новиот код е испратен на вашиот email.');
        setCode(['', '', '', '', '', '']);
        inputRefs.current[0]?.focus();
      } else {
        Alert.alert('Грешка', result.error || 'Неуспешно испраќање на код.');
      }
    } catch (error) {
      Alert.alert('Грешка', 'Се случи проблем. Обидете се повторно.');
    } finally {
      setResending(false);
    }
  };

  if (loading) {
    return <LoadingSpinner fullScreen text="Верификација..." />;
  }

  return (
    <SafeAreaView style={styles.container}>
      <AmbientBackground />
      <View style={styles.header}>
        <View style={styles.iconWrap}>
          <Mail size={32} color={colors.primary} />
        </View>
        <Text style={styles.title}>Верификација</Text>
        <Text style={styles.subtitle}>
          Внесете го 6-цифрениот код испратен на{'\n'}
          <Text style={styles.email}>{email}</Text>
        </Text>
      </View>

      <View style={styles.codeContainer}>
        {code.map((digit, index) => (
          <TextInput
            key={index}
            ref={(ref) => {
              inputRefs.current[index] = ref;
            }}
            style={digit ? [styles.codeInput, styles.codeInputFilled] : styles.codeInput}
            value={digit}
            onChangeText={(text) => handleCodeChange(text, index)}
            onKeyPress={({ nativeEvent: { key } }) => handleKeyPress(key, index)}
            keyboardType="number-pad"
            maxLength={1}
            selectTextOnFocus
            autoFocus={index === 0}
          />
        ))}
      </View>

      <Button
        title="Верифицирај"
        onPress={() => handleVerify()}
        fullWidth
        disabled={code.join('').length !== 6}
        style={styles.verifyButton}
      />

      <View style={styles.resendContainer}>
        <Text style={styles.resendText}>Не го добивте кодот?</Text>
        <TouchableOpacity onPress={handleResend} disabled={resending}>
          <Text style={styles.resendLink}>
            {resending ? 'Испраќање...' : 'Испрати повторно'}
          </Text>
        </TouchableOpacity>
      </View>

      <TouchableOpacity
        style={styles.backButton}
        onPress={() => navigation.goBack()}
      >
        <Text style={styles.backText}>← Назад</Text>
      </TouchableOpacity>
    </SafeAreaView>
  );
};

const makeStyles = (c: AppColors) => StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: c.background,
    padding: SPACING.xl,
    justifyContent: 'center',
  },
  header: {
    alignItems: 'center',
    marginBottom: SPACING.xxl,
  },
  iconWrap: {
    width: 72,
    height: 72,
    borderRadius: 9999,
    backgroundColor: c.surfaceHigh,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: SPACING.md,
  },
  title: {
    fontFamily: FONTS.heading,
    fontSize: FONTS.sizes.xxl,
    color: c.text,
    marginBottom: SPACING.sm,
  },
  subtitle: {
    fontFamily: FONTS.body,
    fontSize: FONTS.sizes.sm,
    color: c.textSecondary,
    textAlign: 'center',
  },
  email: {
    fontFamily: FONTS.bodyBold,
    color: c.primary,
  },
  codeContainer: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    marginBottom: SPACING.xl,
  },
  codeInput: {
    width: 50,
    height: 60,
    borderWidth: 2,
    borderColor: c.border,
    borderRadius: 12,
    fontFamily: FONTS.heading,
    fontSize: FONTS.sizes.xl,
    textAlign: 'center',
    color: c.text,
    backgroundColor: c.surface,
  },
  codeInputFilled: {
    borderColor: c.primary,
  },
  verifyButton: {
    marginBottom: SPACING.lg,
  },
  resendContainer: {
    flexDirection: 'row',
    justifyContent: 'center',
    alignItems: 'center',
    marginTop: SPACING.md,
  },
  resendText: {
    fontFamily: FONTS.body,
    fontSize: FONTS.sizes.sm,
    color: c.textMuted,
    marginRight: SPACING.xs,
  },
  resendLink: {
    fontFamily: FONTS.bodyBold,
    fontSize: FONTS.sizes.sm,
    color: c.primary,
  },
  backButton: {
    marginTop: SPACING.xl,
    alignItems: 'center',
    minHeight: 44,
    justifyContent: 'center',
  },
  backText: {
    fontFamily: FONTS.body,
    fontSize: FONTS.sizes.sm,
    color: c.textMuted,
  },
});

export default OTPScreen;
