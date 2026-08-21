/**
 * LinkPreviewCard · Instagram/iMessage-style link card rendered under a
 * chat bubble when its content contains a URL. Fetches metadata lazily
 * (fetchLinkPreview is cached, so re-renders/re-mounts are free) and
 * renders nothing while loading or if the fetch failed · a bare link in
 * the message text is still readable on its own.
 */

import React, { useEffect, useState } from 'react';
import { View, Text, TouchableOpacity, Linking, StyleSheet } from 'react-native';
import { Image } from 'expo-image';
import { ExternalLink } from 'lucide-react-native';
import { fetchLinkPreview, type LinkPreviewData } from '../../services/linkPreview';
import { FONTS, SPACING, BORDER_RADIUS } from '../../utils/constants';
import { useTheme } from '../../theme/ThemeContext';
import type { AppColors } from '../../theme/palettes';

export const LinkPreviewCard: React.FC<{ url: string; isOwn: boolean }> = ({ url, isOwn }) => {
  const { colors } = useTheme();
  const styles = React.useMemo(() => makeStyles(colors), [colors]);
  const [preview, setPreview] = useState<LinkPreviewData | null>(null);

  useEffect(() => {
    let cancelled = false;
    fetchLinkPreview(url).then(data => {
      if (!cancelled) setPreview(data);
    });
    return () => {
      cancelled = true;
    };
  }, [url]);

  if (!preview) return null;

  return (
    <TouchableOpacity
      style={[styles.card, isOwn ? styles.cardOwn : styles.cardOther]}
      onPress={() => Linking.openURL(preview.url)}
      activeOpacity={0.8}
      accessibilityRole="link"
      accessibilityLabel={preview.title ?? preview.url}
    >
      {preview.image ? (
        <Image source={{ uri: preview.image }} style={styles.image} contentFit="cover" recyclingKey={url} />
      ) : null}
      <View style={styles.body}>
        {preview.title ? (
          <Text style={[styles.title, isOwn ? styles.titleOwn : styles.titleOther]} numberOfLines={2}>
            {preview.title}
          </Text>
        ) : null}
        <View style={styles.siteRow}>
          <ExternalLink size={11} color={isOwn ? 'rgba(255,255,255,0.7)' : colors.textMuted} />
          <Text style={[styles.site, isOwn ? styles.siteOwn : styles.siteOther]} numberOfLines={1}>
            {preview.siteName ?? preview.url}
          </Text>
        </View>
      </View>
    </TouchableOpacity>
  );
};

const makeStyles = (c: AppColors) =>
  StyleSheet.create({
    card: {
      marginTop: 6,
      borderRadius: BORDER_RADIUS.md,
      overflow: 'hidden',
      borderWidth: 1,
    },
    cardOwn: {
      borderColor: 'rgba(255,255,255,0.25)',
      backgroundColor: 'rgba(255,255,255,0.08)',
    },
    cardOther: {
      borderColor: c.border,
      backgroundColor: c.surface,
    },
    image: {
      width: '100%',
      height: 120,
      backgroundColor: c.surfaceHigh,
    },
    body: {
      paddingHorizontal: SPACING.sm,
      paddingVertical: SPACING.xs,
      gap: 3,
    },
    title: {
      fontFamily: FONTS.bodySemiBold,
      fontSize: FONTS.sizes.xs,
    },
    titleOwn: { color: '#fff' },
    titleOther: { color: c.text },
    siteRow: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 4,
    },
    site: {
      fontFamily: FONTS.body,
      fontSize: FONTS.sizes.xxs,
      flexShrink: 1,
    },
    siteOwn: { color: 'rgba(255,255,255,0.7)' },
    siteOther: { color: c.textMuted },
  });

export default LinkPreviewCard;
