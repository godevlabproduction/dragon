/**
 * WelcomeScreen
 *
 * One full-bleed statement: the trainer, the name, two actions.
 * No feature list · the app sells the coach, not bullet points.
 */

import React from 'react';
import { View, Text, StyleSheet, ImageBackground, TouchableOpacity } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { StackScreenProps } from '@react-navigation/stack';
import { LinearGradient } from 'expo-linear-gradient';
import { AuthStackParamList } from '../../navigation/types';
import { Button } from '../../components/common';
import { useAuthContext } from '../../contexts/AuthContext';
import { COLORS, FONTS, SPACING } from '../../utils/constants';

type WelcomeScreenProps = StackScreenProps<AuthStackParamList, 'Welcome'>;

const WelcomeScreen: React.FC<WelcomeScreenProps> = ({ navigation }) => {
  const { enterGuestMode } = useAuthContext();

  return (
    <ImageBackground
      source={require('../../../assets/images/auth-background.png')}
      style={styles.hero}
      resizeMode="cover"
    >
      <LinearGradient
        colors={['rgba(9,12,18,0.25)', 'rgba(9,12,18,0.45)', 'rgba(9,12,18,0.92)']}
        locations={[0, 0.5, 1]}
        style={StyleSheet.absoluteFillObject}
      />

      <SafeAreaView style={styles.content}>
        <Text style={styles.brandMark}>DRAGON</Text>

        <View style={styles.spacer} />

        <View style={styles.footer}>
          <Text style={styles.headline}>
            Тренирај со{'\n'}
            <Text
              style={styles.headlineName}
              onPress={() => navigation.navigate('CoachStory')}
              suppressHighlighting
            >
              Драган Јованов
            </Text>
          </Text>
          <Text style={styles.subtitle}>
            Личен план, исхрана и напредок · на едно место, со твојот тренер.
          </Text>

          <View style={styles.buttonGroup}>
            <Button
              title="Најави се"
              onPress={() => navigation.navigate('Login')}
              variant="primary"
              fullWidth
            />
            <Button
              title="Регистрирај се"
              onPress={() => navigation.navigate('SignUp')}
              variant="outline"
              fullWidth
            />
            <TouchableOpacity onPress={enterGuestMode} style={styles.guestLink} hitSlop={8}>
              <Text style={styles.guestLinkText}>Разгледај како гостин</Text>
            </TouchableOpacity>
          </View>
        </View>
      </SafeAreaView>
    </ImageBackground>
  );
};

const styles = StyleSheet.create({
  hero: {
    flex: 1,
    backgroundColor: COLORS.background,
  },
  content: {
    flex: 1,
    paddingHorizontal: SPACING.lg,
  },
  brandMark: {
    fontFamily: FONTS.headingBold,
    fontSize: FONTS.sizes.md,
    color: COLORS.primaryLight,
    letterSpacing: 4,
    marginTop: SPACING.md,
  },
  spacer: {
    flex: 1,
  },
  footer: {
    paddingBottom: SPACING.lg,
  },
  headlineName: {
    color: COLORS.primaryLight,
    textDecorationLine: 'underline',
  },
  headline: {
    fontFamily: FONTS.headingBold,
    fontSize: 36,
    lineHeight: 42,
    letterSpacing: -0.5,
    color: COLORS.text,
    marginBottom: SPACING.sm + 2,
  },
  subtitle: {
    fontFamily: FONTS.body,
    fontSize: FONTS.sizes.md,
    lineHeight: 23,
    color: COLORS.textSecondary,
    marginBottom: SPACING.lg,
    maxWidth: 320,
  },
  buttonGroup: {
    width: '100%',
    gap: 12,
  },
  guestLink: {
    alignItems: 'center',
    paddingVertical: SPACING.sm,
  },
  guestLinkText: {
    fontFamily: FONTS.bodyMedium,
    fontSize: FONTS.sizes.sm,
    color: COLORS.textMuted,
  },
});

export default WelcomeScreen;
