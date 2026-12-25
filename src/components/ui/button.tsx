import { ActivityIndicator, StyleSheet, type StyleProp, type ViewStyle } from 'react-native';

import { radius, useTheme } from '@/theme';

import { Icon, type IconName } from './icon';
import { Pressable } from './pressable';
import { Text } from './text';

type ButtonProps = {
  label: string;
  onPress: () => void;
  kind?: 'primary' | 'secondary' | 'plain' | 'danger';
  icon?: IconName;
  small?: boolean;
  disabled?: boolean;
  busy?: boolean;
  style?: StyleProp<ViewStyle>;
};

export function Button({ label, onPress, kind = 'primary', icon, small, disabled, busy, style }: ButtonProps) {
  const { c, accent } = useTheme();
  const color = { primary: accent.on, secondary: c.ink, plain: accent.strong, danger: c.danger }[kind];
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityState={{ busy }}
      disabled={disabled || busy}
      onPress={onPress}
      style={({ pressed, hovered }) => [
        styles.button,
        small && styles.small,
        kind === 'primary' && { backgroundColor: accent.strong },
        kind === 'secondary' && { backgroundColor: hovered ? c.line : c.sunken },
        kind === 'plain' && [styles.plain, hovered && { backgroundColor: accent.soft }],
        kind === 'danger' && [styles.plain, hovered && { backgroundColor: c.sunken }],
        kind === 'primary' && hovered && { opacity: 0.92 },
        pressed && { opacity: 0.72 },
        style,
      ]}>
      {busy ? (
        <ActivityIndicator size="small" color={color} />
      ) : (
        icon && <Icon name={icon} size={small ? 16 : 18} color={color} weight={1.8} />
      )}
      <Text variant={small ? 'smallStrong' : 'bodyStrong'} style={{ color }} numberOfLines={1}>
        {label}
      </Text>
    </Pressable>
  );
}

export function IconButton({
  name,
  label,
  onPress,
  size = 20,
  color,
  active,
  style,
}: {
  name: IconName;
  label: string;
  onPress: () => void;
  size?: number;
  color?: string;
  active?: boolean;
  style?: StyleProp<ViewStyle>;
}) {
  const { c, accent } = useTheme();
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={label}
      accessibilityState={{ selected: active }}
      hitSlop={6}
      onPress={onPress}
      style={({ pressed, hovered }) => [
        styles.icon,
        { width: size + 16, height: size + 16 },
        (hovered || pressed) && { backgroundColor: c.hover },
        active && { backgroundColor: accent.soft },
        style,
      ]}>
      <Icon name={name} size={size} color={color ?? (active ? accent.strong : c.ink2)} />
    </Pressable>
  );
}

const styles = StyleSheet.create({
  button: {
    minHeight: 46,
    paddingHorizontal: 18,
    borderRadius: radius.md,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 7,
  },
  small: { minHeight: 34, paddingHorizontal: 12, borderRadius: 8, gap: 5 },
  plain: { paddingHorizontal: 10 },
  icon: { borderRadius: radius.md, alignItems: 'center', justifyContent: 'center' },
});
