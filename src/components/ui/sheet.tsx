import { useCallback, useEffect, useState, type ReactNode } from 'react';
import { KeyboardAvoidingView, Modal, Platform, Pressable, ScrollView, StyleSheet, View } from 'react-native';
import { GestureDetector, GestureHandlerRootView, usePanGesture } from 'react-native-gesture-handler';
import Animated, { useAnimatedStyle, useSharedValue, withSpring, withTiming } from 'react-native-reanimated';
import { scheduleOnRN } from 'react-native-worklets';

import { useT } from '@/i18n';
import { motion, radius, useInsets, useLayout, useTheme } from '@/theme';

import { ToastHost } from '../toast';
import { IconButton } from './button';
import { Text } from './text';

/**
 * A bottom sheet on phones (drag the header down to close) and a centred dialog on wider screens.
 * `children` receives `close`, which plays the exit before unmounting.
 */
export function Sheet({
  title,
  onClosed,
  children,
  footer,
}: {
  title: string;
  onClosed: () => void;
  children: (close: () => void) => ReactNode;
  footer?: (close: () => void) => ReactNode;
}) {
  const { c, scheme } = useTheme();
  const { isPhone, height } = useLayout();
  const insets = useInsets();
  const t = useT();
  const open = useSharedValue(0);
  const drag = useSharedValue(0);
  const [closing, setClosing] = useState(false);

  useEffect(() => {
    open.set(isPhone ? withSpring(1, { ...motion.settle, overshootClamping: true }) : withTiming(1, { duration: 180 }));
  }, [open, isPhone]);

  const close = useCallback(() => setClosing(true), []);
  useEffect(() => {
    if (!closing) return;
    open.set(withTiming(0, { duration: 190 }));
    // Not tied to the animation callback: a backgrounded page never runs it.
    const timer = setTimeout(onClosed, 200);
    return () => clearTimeout(timer);
  }, [closing, open, onClosed]);

  const pan = usePanGesture({
    enabled: isPhone,
    activeOffsetY: 8,
    onUpdate: (e) => {
      'worklet';
      drag.set(Math.max(0, e.translationY));
    },
    onDeactivate: (e) => {
      'worklet';
      if (e.translationY > 110 || e.velocityY > 900) scheduleOnRN(close);
      else drag.set(withSpring(0, motion.snappy));
    },
  });

  const scrim = useAnimatedStyle(() => ({ opacity: open.get() }));
  const panel = useAnimatedStyle(() =>
    isPhone
      ? { transform: [{ translateY: (1 - open.get()) * height + drag.get() }] }
      : { opacity: open.get(), transform: [{ translateY: (1 - open.get()) * 12 }] },
  );

  return (
    <Modal transparent visible statusBarTranslucent navigationBarTranslucent animationType="none" onRequestClose={close}>
      <GestureHandlerRootView style={StyleSheet.absoluteFill}>
        <Animated.View style={[StyleSheet.absoluteFill, { backgroundColor: c.scrim }, scrim]}>
          <Pressable
            accessibilityLabel={t('close')}
            tabIndex={-1}
            onPress={close}
            style={[StyleSheet.absoluteFill, Platform.OS === 'web' && ({ cursor: 'auto' } as object)]}
          />
        </Animated.View>
        <KeyboardAvoidingView
          behavior={Platform.OS === 'ios' ? 'padding' : undefined}
          style={[styles.host, isPhone ? styles.bottom : styles.center]}>
          <Animated.View
            role="dialog"
            aria-modal
            aria-label={title}
            style={[
              { backgroundColor: c.surface },
              isPhone ? styles.sheet : styles.dialog,
              { maxHeight: height * (isPhone ? 0.92 : 0.86) - insets.top },
              !isPhone && { borderColor: scheme === 'dark' ? c.line : 'transparent', borderWidth: 1 },
              panel,
            ]}>
            <GestureDetector gesture={pan}>
              <View>
                {isPhone && <View style={[styles.handle, { backgroundColor: c.lineStrong }]} />}
                <View style={styles.header}>
                  <Text variant="heading" accessibilityRole="header" style={{ flex: 1 }}>
                    {title}
                  </Text>
                  <IconButton name="close" label={t('close')} onPress={close} style={{ marginRight: -8 }} />
                </View>
              </View>
            </GestureDetector>
            <ScrollView
              keyboardShouldPersistTaps="handled"
              style={{ flexGrow: 0 }}
              contentContainerStyle={[styles.content, !footer && { paddingBottom: 24 + insets.bottom }]}>
              {children(close)}
            </ScrollView>
            {footer && (
              <View style={[styles.footer, { borderTopColor: c.line, paddingBottom: 14 + insets.bottom }]}>
                {footer(close)}
              </View>
            )}
          </Animated.View>
        </KeyboardAvoidingView>
        <ToastHost inSheet />
      </GestureHandlerRootView>
    </Modal>
  );
}

const styles = StyleSheet.create({
  host: { flex: 1, pointerEvents: 'box-none' },
  bottom: { justifyContent: 'flex-end' },
  center: { justifyContent: 'center', alignItems: 'center', padding: 24 },
  sheet: { borderTopLeftRadius: radius.sheet, borderTopRightRadius: radius.sheet },
  dialog: { width: '100%', maxWidth: 500, borderRadius: radius.lg, boxShadow: '0 24px 60px rgba(20, 23, 40, 0.18)' },
  handle: { alignSelf: 'center', width: 36, height: 4, borderRadius: 2, marginTop: 9 },
  header: { flexDirection: 'row', alignItems: 'center', paddingHorizontal: 22, paddingTop: 12, paddingBottom: 6 },
  content: { paddingHorizontal: 22, paddingTop: 6, paddingBottom: 18, gap: 18 },
  footer: { flexDirection: 'row', alignItems: 'center', gap: 10, paddingHorizontal: 22, paddingTop: 14, borderTopWidth: 1 },
});
