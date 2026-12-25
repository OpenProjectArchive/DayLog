import { useEffect } from 'react';
import { StyleSheet, View } from 'react-native';
import Animated, { FadeInDown, FadeOutDown } from 'react-native-reanimated';

import { useT } from '@/i18n';
import { hideToast, useUi } from '@/stores/ui';
import { radius, useInsets, useLayout, useTheme } from '@/theme';

import { Pressable } from './ui/pressable';
import { Text } from './ui/text';

/** `inSheet` is the copy inside an open sheet, which would otherwise cover the page's own. */
export function ToastHost({ inSheet = false }: { inSheet?: boolean }) {
  const toast = useUi((s) => (!!s.sheet === inSheet ? s.toast : null));
  const { c } = useTheme();
  const { isPhone } = useLayout();
  const insets = useInsets();
  const t = useT();

  useEffect(() => {
    if (!toast) return;
    const timer = setTimeout(hideToast, toast.undo ? 5500 : 2800);
    return () => clearTimeout(timer);
  }, [toast]);

  if (!toast) return null;
  return (
    <View
      style={[
        styles.host,
        { bottom: (isPhone && !inSheet ? 74 : 28) + insets.bottom },
        // Leaves room for the round add button.
        isPhone && !inSheet && { right: 86, alignItems: 'flex-start' },
      ]}>
      <Animated.View
        key={toast.id}
        entering={FadeInDown.duration(200)}
        exiting={FadeOutDown.duration(150)}
        role="status"
        aria-live="polite"
        style={[styles.toast, { backgroundColor: c.ink }]}>
        <Text variant="bodyMedium" style={{ color: c.canvas, flexShrink: 1 }}>
          {toast.text}
        </Text>
        {toast.undo && (
          <Pressable
            accessibilityRole="button"
            hitSlop={10}
            onPress={() => {
              toast.undo?.();
              hideToast();
            }}>
            <Text variant="bodyStrong" style={{ color: c.sky }}>
              {t('undo')}
            </Text>
          </Pressable>
        )}
      </Animated.View>
    </View>
  );
}

const styles = StyleSheet.create({
  host: { position: 'absolute', left: 16, right: 16, alignItems: 'center', pointerEvents: 'box-none' },
  toast: { flexDirection: 'row', alignItems: 'center', gap: 18, borderRadius: radius.md, paddingHorizontal: 16, paddingVertical: 12, maxWidth: 460 },
});
