/**
 * Push Notifications Service
 *
 * Handles Expo push notifications
 * - Register device token
 * - Listen for notifications
 * - Schedule local notifications
 */

import * as Notifications from 'expo-notifications';
import * as Device from 'expo-device';
import { Platform } from 'react-native';
import Constants from 'expo-constants';
import { supabase, getCurrentUserId } from './supabase';

// Configure notification behavior
Notifications.setNotificationHandler({
  handleNotification: async () => ({
    shouldShowBanner: true,
    shouldShowList: true,
    shouldPlaySound: true,
    shouldSetBadge: true,
  }),
});

/**
 * Register for push notifications and save token to Supabase
 */
export const registerForPushNotifications = async (): Promise<string | null> => {
  try {
    // Only physical devices support push notifications
    if (!Device.isDevice) {
      console.warn('⚠️ Push notifications only work on physical devices');
      return null;
    }

    // Request permissions
    const { status: existingStatus } = await Notifications.getPermissionsAsync();
    let finalStatus = existingStatus;

    if (existingStatus !== 'granted') {
      const { status } = await Notifications.requestPermissionsAsync();
      finalStatus = status;
    }

    if (finalStatus !== 'granted') {
      console.warn('⚠️ Push notification permission denied');
      return null;
    }

    // Get Expo push token
    const token = (
      await Notifications.getExpoPushTokenAsync({
        projectId: Constants.expoConfig?.extra?.eas?.projectId,
      })
    ).data;

    console.log('📱 Expo push token:', token);

    // Save token to Supabase
    await savePushToken(token);

    // Configure Android notification channel
    if (Platform.OS === 'android') {
      Notifications.setNotificationChannelAsync('default', {
        name: 'default',
        importance: Notifications.AndroidImportance.MAX,
        vibrationPattern: [0, 250, 250, 250],
        lightColor: '#FF231F7C',
      });
    }

    return token;
  } catch (error) {
    // Expected in Expo Go — remote push needs a dev build
    console.log('ℹ️ Push registration skipped:', (error as any)?.message || error);
    return null;
  }
};

/**
 * Save push token to Supabase
 */
const savePushToken = async (token: string): Promise<void> => {
  try {
    const userId = await getCurrentUserId();

    if (!userId) {
      console.warn('⚠️ Cannot save push token: user not logged in');
      return;
    }

    const { error } = await supabase.from('push_tokens').upsert({
      user_id: userId,
      expo_push_token: token,
      device_type: Platform.OS as 'ios' | 'android',
    });

    if (error) throw error;

    console.log('✅ Push token saved to Supabase');
  } catch (error) {
    console.error('❌ Error saving push token:', error);
  }
};

/**
 * Setup notification listeners
 */
export const setupNotificationListeners = (
  onNotificationReceived?: (notification: Notifications.Notification) => void,
  onNotificationResponse?: (response: Notifications.NotificationResponse) => void
): (() => void) => {
  // Listen for notifications while app is open
  const notificationListener = Notifications.addNotificationReceivedListener(
    notification => {
      console.log('📨 Notification received:', notification);
      if (onNotificationReceived) {
        onNotificationReceived(notification);
      }
    }
  );

  // Listen for notification taps
  const responseListener = Notifications.addNotificationResponseReceivedListener(
    response => {
      console.log('👆 Notification tapped:', response);
      if (onNotificationResponse) {
        onNotificationResponse(response);
      }
    }
  );

  // Return cleanup function
  return () => {
    notificationListener.remove();
    responseListener.remove();
  };
};

/**
 * Schedule local notification (e.g., workout reminder)
 */
export const scheduleLocalNotification = async (
  title: string,
  body: string,
  trigger: Notifications.NotificationTriggerInput
): Promise<string | null> => {
  try {
    const id = await Notifications.scheduleNotificationAsync({
      content: {
        title,
        body,
        data: { type: 'local' },
      },
      trigger,
    });

    console.log('⏰ Scheduled notification:', id);
    return id;
  } catch (error) {
    console.error('❌ Error scheduling notification:', error);
    return null;
  }
};

/**
 * Schedule daily workout reminder (6 PM)
 */
export const scheduleWorkoutReminder = async (): Promise<void> => {
  try {
    // Cancel existing reminders
    await Notifications.cancelAllScheduledNotificationsAsync();

    // Schedule daily reminder at 6 PM
    await scheduleLocalNotification(
      'Време за тренинг! 💪',
      'Денешниот тренинг те чека',
      {
        type: Notifications.SchedulableTriggerInputTypes.DAILY,
        hour: 18,
        minute: 0,
      }
    );

    console.log('✅ Workout reminder scheduled');
  } catch (error) {
    console.error('❌ Error scheduling workout reminder:', error);
  }
};

/**
 * Schedule weekly progress check-in (Sunday 9 AM)
 */
export const scheduleProgressReminder = async (): Promise<void> => {
  try {
    await scheduleLocalNotification(
      'Измери прогресија 📊',
      'Внеси тежина и фотографија за оваа недела',
      {
        type: Notifications.SchedulableTriggerInputTypes.WEEKLY,
        weekday: 1, // Sunday
        hour: 9,
        minute: 0,
      }
    );

    console.log('✅ Progress reminder scheduled');
  } catch (error) {
    console.error('❌ Error scheduling progress reminder:', error);
  }
};

/**
 * Cancel all scheduled notifications
 */
export const cancelAllNotifications = async (): Promise<void> => {
  try {
    await Notifications.cancelAllScheduledNotificationsAsync();
    console.log('🗑️ All notifications canceled');
  } catch (error) {
    console.error('❌ Error canceling notifications:', error);
  }
};

/**
 * Get badge count
 */
export const getBadgeCount = async (): Promise<number> => {
  return await Notifications.getBadgeCountAsync();
};

/**
 * Set badge count
 */
export const setBadgeCount = async (count: number): Promise<void> => {
  await Notifications.setBadgeCountAsync(count);
};

/**
 * Clear badge
 */
export const clearBadge = async (): Promise<void> => {
  await Notifications.setBadgeCountAsync(0);
};
