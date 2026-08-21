/**
 * ThemedStatusBar · drives the OS status-bar icon color from the app theme
 * (light icons on dark, dark icons on light). Must render inside ThemeProvider.
 */

import React from 'react';
import { StatusBar } from 'expo-status-bar';
import { useTheme } from './ThemeContext';

export const ThemedStatusBar: React.FC = () => {
  const { isDark } = useTheme();
  return <StatusBar style={isDark ? 'light' : 'dark'} />;
};
