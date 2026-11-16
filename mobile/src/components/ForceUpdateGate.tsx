/**
 * ForceUpdateGate · blocks the whole app when the running build is older
 * than the server-side minimum (public.app_config, migration 037).
 *
 * Checks on mount and again every time the app returns to the foreground,
 * so raising the minimum in the DB gates users who already have the app
 * open, not just fresh launches. Fails OPEN: if the config can't be fetched
 * (offline, server hiccup) the app is allowed through — a stale build is a
 * far smaller problem than locking every offline user out.
 *
 * Reads the REAL native build via expo-application. expo-constants can't be
 * used for this: with EAS remote version source, Constants.expoConfig's
 * buildNumber is the stale app.json value ("1.0.0"), not what's in the
 * binary.
 */

import React, { useCallback, useEffect, useState } from 'react';
import { View, Text, StyleSheet, TouchableOpacity, Linking, Platform, AppState } from 'react-native';
import * as Application from 'expo-application';
import { RefreshCw } from 'lucide-react-native';
import { supabase } from '../services/supabase';
import { FONTS, SPACING, BORDER_RADIUS } from '../utils/constants';
import { useTheme } from '../theme/ThemeContext';
import type { AppColors } from '../theme/palettes';

interface AppConfigRow {
  min_ios_build: string;
  min_android_build: string;
  ios_store_url: string | null;
  android_store_url: string | null;
  message: string | null;
}

/** Segment-wise numeric compare: "1.0.25" vs "1.0.26", "12" vs "13". Missing segments count as 0. */
export const isBuildBelow = (current: string | null | undefined, minimum: string | null | undefined): boolean => {
  if (!minimum || minimum === '0') return false;
  if (!current) return false;
  const a = current.split('.').map(s => parseInt(s, 10) || 0);
  const b = minimum.split('.').map(s => parseInt(s, 10) || 0);
  const len = Math.max(a.length, b.length);
  for (let i = 0; i < len; i++) {
    const x = a[i] ?? 0;
    const y = b[i] ?? 0;
    if (x < y) return true;
    if (x > y) return false;
  }
  return false;
};

export const ForceUpdateGate: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const { colors } = useTheme();
  const styles = React.useMemo(() => makeStyles(colors), [colors]);
  const [blocked, setBlocked] = useState<{ storeUrl: string | null; message: string | null } | null>(null);

  const check = useCallback(async () => {
    try {
      const { data, error } = await supabase
        .from('app_config')
        .select('min_ios_build, min_android_build, ios_store_url, android_store_url, message')
        .eq('id', 'default')
        .maybeSingle();
      if (error || !data) return; // fail open
      const cfg = data as AppConfigRow;
      const current = Application.nativeBuildVersion;
      const minimum = Platform.OS === 'ios' ? cfg.min_ios_build : cfg.min_android_build;
      const storeUrl = Platform.OS === 'ios' ? cfg.ios_store_url : cfg.android_store_url;
      if (isBuildBelow(current, minimum)) {
        console.log(`⛔ Force update: build ${current} < minimum ${minimum}`);
        setBlocked({ storeUrl, message: cfg.message });
      } else {
        setBlocked(null);
      }
    } catch (err) {
      console.warn('ForceUpdateGate: check failed, allowing through', err);
    }
  }, []);

  useEffect(() => {
    check();
    const sub = AppState.addEventListener('change', state => {
      if (state === 'active') check();
    });
    return () => sub.remove();
  }, [check]);

  if (!blocked) return <>{children}</>;

  const openStore = () => {
    if (blocked.storeUrl) Linking.openURL(blocked.storeUrl).catch(() => {});
  };

  return (
    <View style={styles.root}>
      <View style={styles.iconWrap}>
        <RefreshCw size={36} color={colors.primary} />
      </View>
      <Text style={styles.title}>Потребно е ажурирање</Text>
      <Text style={styles.body}>
        {blocked.message ||
          'Има нова верзија на Dragon. За да продолжиш, ажурирај ја апликацијата.'}
      </Text>
      <TouchableOpacity style={styles.button} onPress={openStore} activeOpacity={0.85} accessibilityRole="button">
        <Text style={styles.buttonText}>
          {Platform.OS === 'ios' ? 'Отвори App Store' : 'Отвори Play Store'}
        </Text>
      </TouchableOpacity>
      <TouchableOpacity onPress={check} activeOpacity={0.7} style={styles.retry} accessibilityRole="button">
        <Text style={styles.retryText}>Веќе ажурирав · провери повторно</Text>
      </TouchableOpacity>
      <Text style={styles.version}>Верзија {Application.nativeApplicationVersion} ({Application.nativeBuildVersion})</Text>
    </View>
  );
};

const makeStyles = (c: AppColors) => StyleSheet.create({
  root: {
    flex: 1,
    backgroundColor: c.background,
    alignItems: 'center',
    justifyContent: 'center',
    padding: SPACING.xl,
  },
  iconWrap: {
    width: 84,
    height: 84,
    borderRadius: 42,
    backgroundColor: c.primaryTint,
    borderWidth: 1,
    borderColor: c.primaryTintBorder,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: SPACING.lg,
  },
  title: {
    fontFamily: FONTS.headingBold,
    fontSize: FONTS.sizes.xl,
    color: c.text,
    textAlign: 'center',
    marginBottom: SPACING.sm,
  },
  body: {
    fontFamily: FONTS.body,
    fontSize: FONTS.sizes.md,
    color: c.textMuted,
    textAlign: 'center',
    lineHeight: 22,
    marginBottom: SPACING.xl,
  },
  button: {
    backgroundColor: c.primary,
    borderRadius: BORDER_RADIUS.full,
    paddingVertical: 14,
    paddingHorizontal: 28,
    alignSelf: 'stretch',
    alignItems: 'center',
  },
  buttonText: {
    fontFamily: FONTS.headingMedium,
    fontSize: FONTS.sizes.md,
    color: c.onPrimary,
  },
  retry: {
    marginTop: SPACING.md,
    padding: SPACING.sm,
  },
  retryText: {
    fontFamily: FONTS.bodyMedium,
    fontSize: FONTS.sizes.sm,
    color: c.primaryLight,
  },
  version: {
    position: 'absolute',
    bottom: 40,
    fontFamily: FONTS.body,
    fontSize: FONTS.sizes.xs,
    color: c.textMuted,
  },
});

export default ForceUpdateGate;
