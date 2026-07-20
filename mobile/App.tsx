import React, { useEffect } from 'react';
import { GestureHandlerRootView } from 'react-native-gesture-handler';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import { NavigationContainer } from '@react-navigation/native';
import { useFonts, Montserrat_600SemiBold, Montserrat_700Bold, Montserrat_800ExtraBold } from '@expo-google-fonts/montserrat';
// Inter for body text: full Cyrillic coverage (a hard requirement — Archivo
// Narrow had none) and the closest Google font to SF Pro.
import {
  Inter_400Regular,
  Inter_500Medium,
  Inter_600SemiBold,
  Inter_700Bold,
} from '@expo-google-fonts/inter';
// import Purchases from 'react-native-purchases'; // Commented out for Expo Go - requires dev build

import { ThemeProvider } from './src/theme/ThemeContext';
import { ThemedStatusBar } from './src/theme/ThemedStatusBar';
import { AuthProvider } from './src/contexts/AuthContext';
import { SubscriptionProvider } from './src/contexts/SubscriptionContext';
import { OfflineProvider } from './src/contexts/OfflineContext';
import AppNavigator from './src/navigation/AppNavigator';
import { registerForPushNotifications } from './src/services/notifications';

// RevenueCat API keys move to EAS secrets/env when the dev build lands;
// the commented initRevenueCat block below documents the wiring.

const App = () => {
  const [fontsLoaded] = useFonts({
    Montserrat_600SemiBold, Montserrat_700Bold, Montserrat_800ExtraBold,
    Inter_400Regular, Inter_500Medium, Inter_600SemiBold, Inter_700Bold,
  });

  useEffect(() => {
    // Commented out for Expo Go - RevenueCat requires a development build
    // const initRevenueCat = async () => {
    //   try {
    //     const apiKey = Platform.OS === 'ios' ? REVENUECAT_IOS_API_KEY : REVENUECAT_ANDROID_API_KEY;

    //     if (apiKey) {
    //       await Purchases.configure({ apiKey });
    //       console.log('✅ RevenueCat initialized');
    //     } else {
    //       console.warn('⚠️ RevenueCat API key not configured');
    //     }
    //   } catch (error) {
    //     console.error('❌ RevenueCat initialization error:', error);
    //   }
    // };

    const initNotifications = async () => {
      try {
        await registerForPushNotifications();
        console.log('✅ Push notifications registered');
      } catch (error) {
        // Expected in Expo Go (remote push needs a dev build) — keep it quiet
        console.log('ℹ️ Push notifications unavailable:', (error as any)?.message || error);
      }
    };

    // initRevenueCat(); // Commented out for Expo Go
    initNotifications();
  }, []);

  if (!fontsLoaded) return null;

  return (
    <GestureHandlerRootView style={{ flex: 1 }}>
      <ThemeProvider>
      <SafeAreaProvider>
        <AuthProvider>
        <SubscriptionProvider>
          <OfflineProvider>
            <NavigationContainer
              onReady={() => console.log('🧭 Navigation ready')}
              onStateChange={state => {
                // Log the active (deepest) route on every navigation
                let route = state?.routes[state.index];
                while (route?.state && route.state.index != null) {
                  route = route.state.routes[route.state.index] as typeof route;
                }
                console.log(`🧭 Screen: ${route?.name}`, route?.params ?? '');
              }}
            >
              <AppNavigator />
            </NavigationContainer>
            <ThemedStatusBar />
          </OfflineProvider>
        </SubscriptionProvider>
        </AuthProvider>
      </SafeAreaProvider>
      </ThemeProvider>
    </GestureHandlerRootView>
  );
};

export default App;
