import React from 'react';
import {
  KeyboardAvoidingView as RNKeyboardAvoidingView,
  KeyboardAvoidingViewProps,
  Platform,
} from 'react-native';
import { useKeyboardVisible } from '../../hooks/useKeyboardVisible';

/**
 * React Native's KeyboardAvoidingView leaves an empty strip at the bottom on
 * Android after the keyboard closes (the app draws edge to edge, and the hide
 * event reports a height without the system bars). Without a behavior it is a
 * plain View, so no stale height survives the close. iOS is unchanged.
 */
export const KeyboardAvoidingView: React.FC<KeyboardAvoidingViewProps> = ({
  behavior,
  ...props
}) => {
  const keyboardVisible = useKeyboardVisible();
  return (
    <RNKeyboardAvoidingView
      {...props}
      behavior={Platform.OS === 'ios' || keyboardVisible ? behavior : undefined}
    />
  );
};
