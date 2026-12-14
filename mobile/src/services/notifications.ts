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
import { startOfWeek } from 'date-fns';
import { supabase, getCurrentUserId } from './supabase';
import { localDateString } from '../utils/formatters';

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

    console.log('📱 Expo push token acquired'); // M1: not logging the raw token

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
    // Expected in Expo Go · remote push needs a dev build
    console.log('ℹ️ Push registration skipped:', (error as any)?.message || error);
    return null;
  }
};

// Token registered for the signed-in account during this run of the app.
let registeredToken: string | null = null;

/**
 * Detach this device from the account that is signing out. Otherwise its
 * notifications keep arriving here, and the next account on this phone can't
 * register (the server refuses a token that belongs to someone else).
 */
export const removePushToken = async (): Promise<void> => {
  if (!registeredToken) return;
  const token = registeredToken;
  registeredToken = null;
  try {
    const request = supabase.from('push_tokens').delete().eq('expo_push_token', token);
    // Signing out must not hang on a bad connection.
    await Promise.race([request, new Promise((resolve) => setTimeout(resolve, 4000))]);
  } catch (error) {
    console.error('❌ Error removing push token:', error);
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

    // Routed through a SECURITY DEFINER RPC (not a direct upsert): a device
    // token is unique per-device, not per-user, so reassigning it across
    // accounts needs to touch a row RLS wouldn't otherwise let this user
    // update. The RPC scopes that reassignment to exactly this one token.
    const { error } = await supabase.rpc('reassign_push_token', {
      p_token: token,
      p_device_type: Platform.OS,
    });

    if (error) throw error;
    registeredToken = token;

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


// ---------------------------------------------------------------------------
// Local daily reminders (work fully offline in standalone builds).
// Rescheduled on every login so times stay correct after reinstall.
// ---------------------------------------------------------------------------

const NUTRITION_REMINDER_ID = 'daily-nutrition-reminder';
const workoutReminderId = (day: number) => `workout-reminder-${day}`; // 1 = Monday
// Versions before 1.2.0 had one workout reminder for every day, rest days too.
const OLD_WORKOUT_REMINDER_ID = 'daily-workout-reminder';
const WEEK = [1, 2, 3, 4, 5, 6, 7];

/** This week's plans, as much of them as the reminder needs. */
export interface ReminderPlan {
  workout_days?: { day_number: number; is_rest_day: boolean; workout_id?: string | null }[] | null;
}

/**
 * Weekdays (1 = Monday) that get a workout reminder: every day with a workout
 * in at least one plan. Without a plan there are no rest days, so all seven.
 */
export const reminderDays = (plans: ReminderPlan[]): number[] => {
  if (!plans.length) return WEEK;
  const days = plans.flatMap((p) => p.workout_days ?? []);
  return WEEK.filter((n) => days.some((d) => d.day_number === n && !d.is_rest_day && d.workout_id));
};

// Client the reminders on this phone are for; null when signed out or trainer.
// A plan that finishes loading after sign-out must not bring them back.
let remindersUserId: string | null = null;
let scheduledDays: string | null = null;
// One change at a time, so a cancel and a schedule can't interleave.
let reminderQueue: Promise<void> = Promise.resolve();

const enqueueReminderJob = (job: () => Promise<void>): Promise<void> => {
  reminderQueue = reminderQueue.then(job).catch((e) => {
    console.log('⏰ Reminder scheduling unavailable:', (e as any)?.message);
  });
  return reminderQueue;
};

const cancelReminder = (id: string) =>
  Notifications.cancelScheduledNotificationAsync(id).catch(() => {});

export const cancelDailyReminders = (): Promise<void> => {
  remindersUserId = null;
  return enqueueReminderJob(async () => {
    scheduledDays = null;
    for (const id of [NUTRITION_REMINDER_ID, OLD_WORKOUT_REMINDER_ID, ...WEEK.map(workoutReminderId)]) {
      await cancelReminder(id);
    }
  });
};

/** Match the workout reminders to this week's plans. Repeats weekly. */
export const syncWorkoutReminders = (userId: string, plans: ReminderPlan[]): Promise<void> =>
  enqueueReminderJob(async () => {
    if (remindersUserId !== userId) return;
    const days = reminderDays(plans);
    const key = days.join(',');
    if (key === scheduledDays) return;
    scheduledDays = null; // stays unknown if a step below fails, so it is retried

    await cancelReminder(OLD_WORKOUT_REMINDER_ID);
    for (const day of WEEK) {
      await cancelReminder(workoutReminderId(day));
      if (!days.includes(day)) continue;
      await Notifications.scheduleNotificationAsync({
        identifier: workoutReminderId(day),
        content: {
          title: 'Време е за тренинг',
          body: 'Провери го денешниот тренинг и започни.',
          data: { type: 'reminder_workout' },
        },
        trigger: {
          type: Notifications.SchedulableTriggerInputTypes.WEEKLY,
          weekday: (day % 7) + 1, // Expo counts from Sunday = 1
          hour: 18,
          minute: 0,
        },
      });
    }
    scheduledDays = key;
    console.log('⏰ Workout reminders on days:', key || 'none');
  });

/** Load this week's plans and match the reminders. Offline keeps the old ones. */
export const refreshWorkoutReminders = async (userId: string): Promise<void> => {
  const { data, error } = await supabase
    .from('weekly_plans')
    .select('workout_days(day_number, is_rest_day, workout_id)')
    .eq('user_id', userId)
    .eq('start_date', localDateString(startOfWeek(new Date(), { weekStartsOn: 1 })));
  if (error) {
    console.log('⏰ Could not read the plan for reminders:', error.message);
    return;
  }
  await syncWorkoutReminders(userId, (data ?? []) as ReminderPlan[]);
};

export const scheduleDailyReminders = async (userId: string): Promise<void> => {
  remindersUserId = userId;
  await enqueueReminderJob(async () => {
    if (remindersUserId !== userId) return;
    await cancelReminder(NUTRITION_REMINDER_ID);
    await Notifications.scheduleNotificationAsync({
      identifier: NUTRITION_REMINDER_ID,
      content: {
        title: 'Запиши ја исхраната',
        body: 'Внеси што јадеше денес во дневникот.',
        data: { type: 'reminder_nutrition' },
      },
      trigger: { type: Notifications.SchedulableTriggerInputTypes.DAILY, hour: 20, minute: 30 },
    });
  });
  await refreshWorkoutReminders(userId);
};

/** Route a tapped notification to the right screen. */
export const routeFromNotification = (
  data: Record<string, any> | undefined,
  navigate: (name: string, params?: any) => void,
): void => {
  switch (data?.type) {
    case 'chat':
      navigate('Chat', { conversationId: data.conversation_id });
      break;
    case 'dm':
      navigate('Messages');
      break;
    case 'social':
      navigate('Notifications');
      break;
    case 'program_assigned':
    case 'reminder_workout':
      navigate('Main');
      break;
    case 'meal_plan_assigned':
    case 'reminder_nutrition':
      navigate('Nutrition');
      break;
    default:
      break;
  }
};
