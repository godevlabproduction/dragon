/**
 * Validation Utilities
 *
 * Form and input validation functions
 */

import { EMAIL_REGEX, USERNAME_REGEX, YOUTUBE_REGEX } from './constants';

export interface ValidationResult {
  isValid: boolean;
  error?: string;
}

/**
 * Validate email format
 */
export const validateEmail = (email: string): ValidationResult => {
  if (!email || email.trim() === '') {
    return { isValid: false, error: 'Email е задолжителен' };
  }

  if (!EMAIL_REGEX.test(email)) {
    return { isValid: false, error: 'Невалиден email формат' };
  }

  return { isValid: true };
};

/**
 * Validate username
 */
export const validateUsername = (username: string): ValidationResult => {
  if (!username || username.trim() === '') {
    return { isValid: false, error: 'Корисничко име е задолжително' };
  }

  if (username.length < 3) {
    return { isValid: false, error: 'Корисничкото име мора да има минимум 3 знаци' };
  }

  if (username.length > 20) {
    return { isValid: false, error: 'Корисничкото име може да има максимум 20 знаци' };
  }

  if (!USERNAME_REGEX.test(username)) {
    return {
      isValid: false,
      error: 'Корисничкото име може да содржи само букви, бројки и _',
    };
  }

  return { isValid: true };
};

/**
 * Validate OTP code (6 digits)
 */
export const validateOTP = (code: string): ValidationResult => {
  if (!code || code.trim() === '') {
    return { isValid: false, error: 'Кодот е задолжителен' };
  }

  if (!/^\d{6}$/.test(code)) {
    return { isValid: false, error: 'Кодот мора да има 6 цифри' };
  }

  return { isValid: true };
};

/**
 * Validate weight (positive number)
 */
export const validateWeight = (weight: string): ValidationResult => {
  if (!weight || weight.trim() === '') {
    return { isValid: false, error: 'Тежината е задолжителна' };
  }

  const numWeight = parseFloat(weight);

  if (isNaN(numWeight)) {
    return { isValid: false, error: 'Невалиден број' };
  }

  if (numWeight <= 0) {
    return { isValid: false, error: 'Тежината мора да биде позитивен број' };
  }

  if (numWeight > 500) {
    return { isValid: false, error: 'Невалидна тежина' };
  }

  return { isValid: true };
};

/**
 * Validate body measurement (positive number)
 */
export const validateMeasurement = (measurement: string): ValidationResult => {
  if (!measurement || measurement.trim() === '') {
    return { isValid: false, error: 'Мерката е задолжителна' };
  }

  const numMeasurement = parseFloat(measurement);

  if (isNaN(numMeasurement)) {
    return { isValid: false, error: 'Невалиден број' };
  }

  if (numMeasurement <= 0) {
    return { isValid: false, error: 'Мерката мора да биде позитивен број' };
  }

  if (numMeasurement > 300) {
    return { isValid: false, error: 'Невалидна мерка' };
  }

  return { isValid: true };
};

/**
 * Validate workout sets (positive integer)
 */
export const validateSets = (sets: string): ValidationResult => {
  if (!sets || sets.trim() === '') {
    return { isValid: false, error: 'Серијата е задолжителна' };
  }

  const numSets = parseInt(sets, 10);

  if (isNaN(numSets) || numSets <= 0) {
    return { isValid: false, error: 'Невалиден број на серии' };
  }

  if (numSets > 20) {
    return { isValid: false, error: 'Максимум 20 серии' };
  }

  return { isValid: true };
};

/**
 * Validate workout reps (positive integer or range)
 */
export const validateReps = (reps: string): ValidationResult => {
  if (!reps || reps.trim() === '') {
    return { isValid: false, error: 'Репсите се задолжителни' };
  }

  // Allow single number or range (e.g., "10" or "8-12")
  const rangeRegex = /^\d+(-\d+)?$/;

  if (!rangeRegex.test(reps)) {
    return { isValid: false, error: 'Невалиден формат (пр: 10 или 8-12)' };
  }

  return { isValid: true };
};

/**
 * Validate YouTube URL
 */
export const validateYouTubeURL = (url: string): ValidationResult => {
  if (!url || url.trim() === '') {
    return { isValid: false, error: 'YouTube URL е задолжителен' };
  }

  if (!YOUTUBE_REGEX.test(url)) {
    return { isValid: false, error: 'Невалиден YouTube URL' };
  }

  return { isValid: true };
};

/**
 * Extract YouTube video ID from URL
 */
export const extractYouTubeID = (url: string): string | null => {
  const match = url.match(YOUTUBE_REGEX);
  return match ? match[4] : null;
};

/**
 * Validate text message (not empty)
 */
export const validateMessage = (message: string): ValidationResult => {
  if (!message || message.trim() === '') {
    return { isValid: false, error: 'Пораката не може да биде празна' };
  }

  if (message.length > 5000) {
    return { isValid: false, error: 'Пораката е премногу долга' };
  }

  return { isValid: true };
};

/**
 * Validate required field
 */
export const validateRequired = (value: string, fieldName: string): ValidationResult => {
  if (!value || value.trim() === '') {
    return { isValid: false, error: `${fieldName} е задолжителен` };
  }

  return { isValid: true };
};

/**
 * Validate positive number
 */
export const validatePositiveNumber = (
  value: string,
  fieldName: string
): ValidationResult => {
  if (!value || value.trim() === '') {
    return { isValid: false, error: `${fieldName} е задолжителен` };
  }

  const num = parseFloat(value);

  if (isNaN(num) || num <= 0) {
    return { isValid: false, error: `${fieldName} мора да биде позитивен број` };
  }

  return { isValid: true };
};
