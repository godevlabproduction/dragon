/**
 * Storage Utility
 *
 * Helper functions for AsyncStorage operations
 */

import AsyncStorage from '@react-native-async-storage/async-storage';

export const STORAGE_KEYS = {
  REMEMBERED_EMAIL: '@remembered_email',
  FAVORITE_EXERCISES: 'favorites:exercises',
};

/**
 * Save email for "Remember me" functionality
 */
export const setRememberedEmail = async (email: string): Promise<void> => {
  try {
    await AsyncStorage.setItem(STORAGE_KEYS.REMEMBERED_EMAIL, email);
  } catch (error) {
    console.error('Error saving remembered email:', error);
  }
};

/**
 * Get saved email from "Remember me"
 */
export const getRememberedEmail = async (): Promise<string | null> => {
  try {
    return await AsyncStorage.getItem(STORAGE_KEYS.REMEMBERED_EMAIL);
  } catch (error) {
    console.error('Error getting remembered email:', error);
    return null;
  }
};

/**
 * Clear saved email (when user unchecks "Remember me" or logs out)
 */
export const clearRememberedEmail = async (): Promise<void> => {
  try {
    await AsyncStorage.removeItem(STORAGE_KEYS.REMEMBERED_EMAIL);
  } catch (error) {
    console.error('Error clearing remembered email:', error);
  }
};

/**
 * Get favorite exercise ids (local-only, no backend table)
 */
export const getFavoriteExerciseIds = async (): Promise<string[]> => {
  try {
    const raw = await AsyncStorage.getItem(STORAGE_KEYS.FAVORITE_EXERCISES);
    return raw ? (JSON.parse(raw) as string[]) : [];
  } catch (error) {
    console.error('Error reading favorite exercises:', error);
    return [];
  }
};

/**
 * Toggle an exercise id in the local favorites list, returns the new list
 */
export const toggleFavoriteExercise = async (exerciseId: string): Promise<string[]> => {
  try {
    const current = await getFavoriteExerciseIds();
    const next = current.includes(exerciseId)
      ? current.filter(id => id !== exerciseId)
      : [...current, exerciseId];
    await AsyncStorage.setItem(STORAGE_KEYS.FAVORITE_EXERCISES, JSON.stringify(next));
    return next;
  } catch (error) {
    console.error('Error toggling favorite exercise:', error);
    return getFavoriteExerciseIds();
  }
};
