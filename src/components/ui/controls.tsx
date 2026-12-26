import { useEffect, useState, type ReactNode } from 'react';
import {
  StyleSheet,
  TextInput,
  View,
  type LayoutChangeEvent,
  type StyleProp,
  type TextInputProps,
  type ViewStyle,
} from 'react-native';
import Animated, { useAnimatedStyle, useSharedValue, withSpring, withTiming } from 'react-native-reanimated';

import { haptic } from '@/hooks/haptics';
import { motion, radius, tint, type, useTheme, withAlpha } from '@/theme';

import { Icon, type IconName } from './icon';
import { Pressable } from './pressable';
import { Text } from './text';

export function Segmented<T extends string>({
  options,
  value,
  onChange,
  label,
  style,
}: {
  options: { value: T; label: string }[];
  value: T;
  onChange: (value: T) => void;
  label: string;
  style?: StyleProp<ViewStyle>;
}) {
  const { c, scheme } = useTheme();
  const [width, setWidth] = useState(0);
  const index = Math.max(0, options.findIndex((o) => o.value === value));
  const cell = width / options.length;
  const x = useSharedValue(0);
  const ready = useSharedValue(false);

  useEffect(() => {
    if (!cell) return;
    x.set(ready.get() ? withSpring(index * cell, motion.snappy) : index * cell);
    ready.set(true);
  }, [index, cell, x, ready]);
  const thumb = useAnimatedStyle(() => ({ transform: [{ translateX: x.get() }] }));

  return (
    <View
      accessibilityRole="tablist"
      accessibilityLabel={label}
      style={[styles.segments, { backgroundColor: c.sunken }, style]}>
      <View
        style={styles.segmentTrack}
        onLayout={(e: LayoutChangeEvent) => setWidth(e.nativeEvent.layout.width)}>
        {width > 0 && (
          <Animated.View
            style={[
              styles.thumb,
              { width: cell, backgroundColor: scheme === 'dark' ? c.lineStrong : c.surface },
              thumb,
            ]}
          />
        )}
        {options.map((option) => (
          <Pressable
            key={option.value}
            accessibilityRole="tab"
            accessibilityState={{ selected: option.value === value }}
            aria-selected={option.value === value}
            onPress={() => {
              haptic.tick();
              onChange(option.value);
            }}
            style={styles.segment}>
            <Text variant="smallStrong" tone={option.value === value ? 'ink' : 'ink3'} numberOfLines={1}>
              {option.label}
            </Text>
          </Pressable>
        ))}
      </View>
    </View>
  );
}

export function Toggle({
  value,
  onChange,
  label,
}: {
  value: boolean;
  onChange: (value: boolean) => void;
  label: string;
}) {
  const { c, accent, scheme } = useTheme();
  const x = useSharedValue(value ? 1 : 0);
  useEffect(() => {
    x.set(withSpring(value ? 1 : 0, motion.snappy));
  }, [value, x]);
  const knob = useAnimatedStyle(() => ({ transform: [{ translateX: x.get() * 18 }] }));
  const track = useAnimatedStyle(() => ({ opacity: x.get() }));
  return (
    <Pressable
      accessibilityRole="switch"
      accessibilityLabel={label}
      accessibilityState={{ checked: value }}
      aria-checked={value}
      hitSlop={8}
      onPress={() => {
        haptic.tick();
        onChange(!value);
      }}
      style={[styles.toggle, { backgroundColor: c.lineStrong }]}>
      <Animated.View style={[StyleSheet.absoluteFill, { borderRadius: 13, backgroundColor: accent.mark }, track]} />
      <Animated.View style={[styles.knob, { backgroundColor: scheme === 'dark' ? '#F4F5FA' : '#FFFFFF' }, knob]} />
    </Pressable>
  );
}

export function Chip({
  label,
  icon,
  selected,
  color,
  onPress,
  onRemove,
}: {
  label: string;
  icon?: IconName;
  selected?: boolean;
  /** Colour dot, for categories. */
  color?: string;
  onPress?: () => void;
  onRemove?: () => void;
}) {
  const { c, accent } = useTheme();
  const tint = selected ? accent.strong : c.ink2;
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityState={{ selected }}
      disabled={!onPress && !onRemove}
      onPress={onPress ?? onRemove}
      style={({ hovered, pressed }) => [
        styles.chip,
        {
          backgroundColor: selected ? accent.soft : hovered ? c.hover : 'transparent',
          borderColor: selected ? withAlpha(accent.mark, 0.45) : c.line,
          opacity: 1,
        },
        pressed && { opacity: 0.65 },
      ]}>
      {color && <View style={[styles.dot, { backgroundColor: color }]} />}
      {icon && <Icon name={icon} size={15} color={tint} />}
      <Text variant="smallStrong" style={{ color: tint }} numberOfLines={1}>
        {label}
      </Text>
      {onRemove && <Icon name="close" size={13} color={tint} />}
    </Pressable>
  );
}

export function Field({
  label,
  style,
  inputStyle,
  hint,
  ...props
}: TextInputProps & { label?: string; hint?: string; style?: StyleProp<ViewStyle>; inputStyle?: TextInputProps['style'] }) {
  const { c, accent, scheme } = useTheme();
  const [focused, setFocused] = useState(false);
  return (
    <View style={[{ gap: 6 }, style]}>
      {label && (
        <Text variant="smallStrong" tone="ink2">
          {label}
        </Text>
      )}
      <TextInput
        accessibilityLabel={label ?? props.placeholder}
        placeholderTextColor={c.ink3}
        selectionColor={accent.mark}
        keyboardAppearance={scheme}
        maxFontSizeMultiplier={1.4}
        {...props}
        onFocus={(e) => {
          setFocused(true);
          props.onFocus?.(e);
        }}
        onBlur={(e) => {
          setFocused(false);
          props.onBlur?.(e);
        }}
        style={[
          type.body,
          styles.field,
          { color: c.ink, backgroundColor: c.surface, borderColor: focused ? accent.mark : c.line },
          props.multiline && styles.multiline,
          inputStyle,
        ]}
      />
      {hint && (
        <Text variant="small" tone="ink3">
          {hint}
        </Text>
      )}
    </View>
  );
}

/** A slim track. The unfilled part is a lighter step of the same colour. */
export function Meter({ ratio, color, height = 4, label }: { ratio: number; color: string; height?: number; label?: string }) {
  const width = useSharedValue(ratio);
  useEffect(() => {
    width.set(withTiming(ratio, { duration: 420 }));
  }, [ratio, width]);
  const style = useAnimatedStyle(() => ({ width: `${Math.min(1, width.get()) * 100}%` }));
  return (
    <View
      accessibilityRole="progressbar"
      accessibilityLabel={label}
      accessibilityValue={{ min: 0, max: 100, now: Math.round(ratio * 100) }}
      style={{ height, borderRadius: height, backgroundColor: tint(color, 0.18), overflow: 'hidden' }}>
      <Animated.View style={[{ height, borderRadius: height, backgroundColor: color }, style]} />
    </View>
  );
}

export function Row({
  icon,
  title,
  detail,
  onPress,
  right,
  danger,
}: {
  icon?: IconName;
  title: string;
  detail?: string;
  onPress?: () => void;
  right?: ReactNode;
  danger?: boolean;
}) {
  const { c } = useTheme();
  const body = (
    <>
      {icon && <Icon name={icon} size={20} color={danger ? c.danger : c.ink2} />}
      <View style={{ flex: 1, gap: 1 }}>
        <Text variant="bodyMedium" tone={danger ? 'danger' : 'ink'}>
          {title}
        </Text>
        {detail && (
          <Text variant="small" tone="ink3">
            {detail}
          </Text>
        )}
      </View>
      {onPress && !right && <Icon name="right" size={16} color={c.ink3} />}
    </>
  );
  if (!onPress)
    return (
      <View style={styles.row}>
        {body}
        {right}
      </View>
    );
  // `right` holds its own control, so it sits beside the button rather than inside it.
  return (
    <View style={{ flexDirection: 'row', alignItems: 'center' }}>
      <Pressable
        accessibilityRole="button"
        onPress={onPress}
        style={({ hovered, pressed }) => [styles.row, { flex: 1 }, (hovered || pressed) && { backgroundColor: c.hover }]}>
        {body}
      </Pressable>
      {right && <View style={{ marginLeft: 14 }}>{right}</View>}
    </View>
  );
}

export function Empty({ title, detail, action }: { title: string; detail?: string; action?: ReactNode }) {
  return (
    <View style={styles.empty}>
      <Text variant="heading">{title}</Text>
      {detail && (
        <Text variant="body" tone="ink3" style={{ maxWidth: 380 }}>
          {detail}
        </Text>
      )}
      {action && <View style={{ marginTop: 10, flexDirection: 'row' }}>{action}</View>}
    </View>
  );
}

export function Divider({ style }: { style?: StyleProp<ViewStyle> }) {
  const { c } = useTheme();
  return <View style={[{ height: StyleSheet.hairlineWidth, backgroundColor: c.lineStrong, opacity: 0.7 }, style]} />;
}

const styles = StyleSheet.create({
  segments: { borderRadius: radius.md, padding: 3 },
  segmentTrack: { flexDirection: 'row' },
  segment: { flex: 1, minHeight: 32, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 10, borderRadius: 8 },
  thumb: { position: 'absolute', top: 0, bottom: 0, left: 0, borderRadius: 8 },
  toggle: { width: 44, height: 26, borderRadius: 13, padding: 3 },
  knob: { width: 20, height: 20, borderRadius: 10 },
  chip: { minHeight: 34, maxWidth: 260, borderRadius: 8, borderWidth: 1, paddingHorizontal: 10, flexDirection: 'row', alignItems: 'center', gap: 6 },
  dot: { width: 8, height: 8, borderRadius: 3 },
  field: { minHeight: 46, borderWidth: 1, borderRadius: radius.md, paddingHorizontal: 14, paddingVertical: 11, outlineWidth: 0 },
  multiline: { minHeight: 88, textAlignVertical: 'top' },
  row: { flexDirection: 'row', alignItems: 'center', gap: 14, minHeight: 54, paddingVertical: 9, paddingHorizontal: 10, marginHorizontal: -10, borderRadius: radius.md },
  empty: { paddingVertical: 28, gap: 6, alignItems: 'flex-start' },
});
