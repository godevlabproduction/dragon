import React, { useEffect } from 'react';
import { AppState } from 'react-native';
import { GestureHandlerRootView } from 'react-native-gesture-handler';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import { NavigationContainer } from '@react-navigation/native';
import { useFonts, Montserrat_600SemiBold, Montserrat_700Bold, Montserrat_800ExtraBold } from '@expo-google-fonts/montserrat';
// Inter for body text: full Cyrillic coverage (a hard requirement · Archivo
// Narrow had none) and the closest Google font to SF Pro.
import {
  Inter_400Regular,
  Inter_500Medium,
  Inter_600SemiBold,
  Inter_700Bold,
} from '@expo-google-fonts/inter';

import { ThemeProvider } from './src/theme/ThemeContext';
import { ThemedStatusBar } from './src/theme/ThemedStatusBar';
import { AuthProvider, useAuthContext } from './src/contexts/AuthContext';
import { SubscriptionProvider } from './src/contexts/SubscriptionContext';
import { OfflineProvider } from './src/contexts/OfflineContext';
import { ToastProvider } from './src/components/common/Toast';
import * as Sentry from '@sentry/react-native';
import { ErrorBoundary, installUnhandledRejectionHandler } from './src/components/ErrorBoundary';
import { initSentry } from './src/services/errorReporting';
import AppNavigator from './src/navigation/AppNavigator';
import { ForceUpdateGate } from './src/components/ForceUpdateGate';
import {
  registerForPushNotifications,
  scheduleDailyReminders,
  refreshWorkoutReminders,
  cancelDailyReminders,
  setupNotificationListeners,
  routeFromNotification,
} from './src/services/notifications';
import { createNavigationContainerRef } from '@react-navigation/native';

export const navigationRef = createNavigationContainerRef<any>();

// H4: no-op until app.json's extra.sentryDsn is filled in — see errorReporting.ts.
initSentry();

// Unhandled promise rejections warn instead of crashing (Hermes-guarded).
installUnhandledRejectionHandler();

/**
 * Registers this phone for the signed-in account. Runs on every sign-in, not
 * only at app start: a first-time user signs in after the app is already open.
 */
const PushRegistration = () => {
  const { user, profile, loading, isGuest } = useAuthContext();
  const userId = isGuest ? null : user?.id ?? null;
  const profileId = profile?.id;
  const isTrainer = Boolean(profile?.is_trainer);

  useEffect(() => {
    if (loading) return;
    if (!userId) {
      void cancelDailyReminders();
      return;
    }
    if (profileId !== userId) return;

    let active = true;
    void (async () => {
      await registerForPushNotifications();
      if (!active) return; // signed out while the permission prompt was open
      // "Start today's workout" and "log your meals" are for clients only.
      if (isTrainer) await cancelDailyReminders();
      else await scheduleDailyReminders(userId);
    })();

    // The app can stay open in the background for weeks · a new week or a plan
    // the coach just assigned changes which days are rest days.
    const sub = isTrainer
      ? null
      : AppState.addEventListener('change', state => {
          if (state === 'active') void refreshWorkoutReminders(userId);
        });
    return () => {
      active = false;
      sub?.remove();
    };
  }, [userId, profileId, isTrainer, loading]);

  return null;
};

const App = () => {
  const [fontsLoaded] = useFonts({
    Montserrat_600SemiBold, Montserrat_700Bold, Montserrat_800ExtraBold,
    Inter_400Regular, Inter_500Medium, Inter_600SemiBold, Inter_700Bold,
  });

  useEffect(() => {
    // Tapping a push routes to the right screen once navigation is ready.
    const cleanup = setupNotificationListeners(undefined, response => {
      const data = response.notification.request.content.data as Record<string, any>;
      const go = () =>
        navigationRef.isReady()
          ? routeFromNotification(data, (name, params) => navigationRef.navigate(name, params))
          : setTimeout(go, 400);
      go();
    });
    return cleanup;
  }, []);

  if (!fontsLoaded) return null;

  return (
    <GestureHandlerRootView style={{ flex: 1 }}>
      <ThemeProvider>
      <SafeAreaProvider>
        <AuthProvider>
        <PushRegistration />
        <SubscriptionProvider>
          <OfflineProvider>
            <ToastProvider>
            <ErrorBoundary>
            <ForceUpdateGate>
            <NavigationContainer
              ref={navigationRef}
              onReady={() => console.log('🧭 Navigation ready')}
              onStateChange={state => {
                // Log the active (deepest) route on every navigation
                let route = state?.routes[state.index];
                while (route?.state && route.state.index != null) {
                  route = route.state.routes[route.state.index] as typeof route;
                }
                // M1: route.params (conversationId/clientId/userId, ...) is
                // deliberately not logged — only the screen name.
                console.log(`🧭 Screen: ${route?.name}`);
              }}
            >
              <AppNavigator />
            </NavigationContainer>
            </ForceUpdateGate>
            </ErrorBoundary>
            </ToastProvider>
            <ThemedStatusBar />
          </OfflineProvider>
        </SubscriptionProvider>
        </AuthProvider>
      </SafeAreaProvider>
      </ThemeProvider>
    </GestureHandlerRootView>
  );
};

export default Sentry.wrap(App);
