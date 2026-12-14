/**
 * ConfirmSheet · themed destructive-action confirmation (U24), replacing
 * native Alert confirms so the flow matches the app's glass aesthetic.
 */

import React from 'react';
import { Modal, View, Text, TouchableOpacity, StyleSheet } from 'react-native';
import { FONTS, SPACING, BORDER_RADIUS, DISABLED_OPACITY } from '../../utils/constants';
import { useTheme } from '../../theme/ThemeContext';
import type { AppColors } from '../../theme/palettes';
import { hapticImpact } from '../../utils/haptics';

interface ConfirmSheetProps {
  visible: boolean;
  title: string;
  message?: string;
  confirmLabel?: string;
  cancelLabel?: string;
  danger?: boolean;
  busy?: boolean;
  onConfirm: () => void;
  onCancel: () => void;
  /** Android back, when it must differ from what the cancel button does. */
  onDismiss?: () => void;
}

export const ConfirmSheet: React.FC<ConfirmSheetProps> = ({
  visible,
  title,
  message,
  confirmLabel = 'Избриши',
  cancelLabel = 'Откажи',
  danger = true,
  busy = false,
  onConfirm,
  onCancel,
  onDismiss,
}) => {
  const { colors } = useTheme();
  const styles = React.useMemo(() => makeStyles(colors), [colors]);

  return (
    <Modal visible={visible} transparent animationType="fade" onRequestClose={onDismiss ?? onCancel}>
      <View style={styles.overlay}>
        <View style={styles.sheet}>
          <Text style={styles.title}>{title}</Text>
          {message ? <Text style={styles.message}>{message}</Text> : null}
          <View style={styles.row}>
            <TouchableOpacity
              style={styles.cancelBtn}
              onPress={onCancel}
              disabled={busy}
              activeOpacity={0.7}
              accessibilityRole="button"
              accessibilityLabel={cancelLabel}
            >
              <Text style={styles.cancelText}>{cancelLabel}</Text>
            </TouchableOpacity>
            <TouchableOpacity
              style={[
                styles.confirmBtn,
                { backgroundColor: danger ? colors.error : colors.primary },
                busy && { opacity: DISABLED_OPACITY },
              ]}
              onPress={() => {
                hapticImpact();
                onConfirm();
              }}
              disabled={busy}
              activeOpacity={0.85}
              accessibilityRole="button"
              accessibilityLabel={confirmLabel}
            >
              <Text style={styles.confirmText}>{busy ? '…' : confirmLabel}</Text>
            </TouchableOpacity>
          </View>
        </View>
      </View>
    </Modal>
  );
};

const makeStyles = (c: AppColors) =>
  StyleSheet.create({
    overlay: {
      flex: 1,
      backgroundColor: c.scrim,
      justifyContent: 'center',
      padding: SPACING.xl,
    },
    sheet: {
      backgroundColor: c.surfaceOpaque,
      borderRadius: BORDER_RADIUS.sheet,
      borderWidth: 1,
      borderColor: c.border,
      padding: SPACING.xl,
    },
    title: {
      fontFamily: FONTS.heading,
      fontSize: FONTS.sizes.lg,
      color: c.text,
      marginBottom: SPACING.sm,
    },
    message: {
      fontFamily: FONTS.body,
      fontSize: FONTS.sizes.sm,
      color: c.textMuted,
      lineHeight: 20,
      marginBottom: SPACING.md,
    },
    row: {
      flexDirection: 'row',
      justifyContent: 'flex-end',
      gap: SPACING.sm,
      marginTop: SPACING.sm,
    },
    cancelBtn: {
      minHeight: 44,
      paddingHorizontal: SPACING.lg,
      justifyContent: 'center',
      borderRadius: BORDER_RADIUS.full,
      borderWidth: 1,
      borderColor: c.border,
    },
    cancelText: {
      fontFamily: FONTS.bodyMedium,
      fontSize: FONTS.sizes.sm,
      color: c.text,
    },
    confirmBtn: {
      minHeight: 44,
      paddingHorizontal: SPACING.lg,
      justifyContent: 'center',
      borderRadius: BORDER_RADIUS.full,
    },
    confirmText: {
      fontFamily: FONTS.bodyMedium,
      fontSize: FONTS.sizes.sm,
      color: '#FFFFFF',
    },
  });

export default ConfirmSheet;
