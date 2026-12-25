import { useState } from 'react';
import {
  Platform,
  Pressable as RNPressable,
  type PressableProps,
  type StyleProp,
  type ViewStyle,
} from 'react-native';

import { useTheme } from '@/theme';

export type PressState = { pressed: boolean; hovered: boolean };

type Props = Omit<PressableProps, 'style'> & {
  style?: StyleProp<ViewStyle> | ((state: PressState) => StyleProp<ViewStyle>);
};

/** Pressable with hover, a visible keyboard focus ring and a quiet pressed state. */
export function Pressable({ style, onHoverIn, onHoverOut, onFocus, onBlur, disabled, ...props }: Props) {
  const { accent } = useTheme();
  const [hovered, setHovered] = useState(false);
  const [focused, setFocused] = useState(false);
  return (
    <RNPressable
      {...props}
      disabled={disabled}
      onHoverIn={(e) => {
        setHovered(true);
        onHoverIn?.(e);
      }}
      onHoverOut={(e) => {
        setHovered(false);
        onHoverOut?.(e);
      }}
      onFocus={(e) => {
        if (Platform.OS === 'web') {
          const target = e.target as unknown as HTMLElement;
          setFocused(target.matches?.(':focus-visible') ?? false);
        }
        onFocus?.(e);
      }}
      onBlur={(e) => {
        setFocused(false);
        onBlur?.(e);
      }}
      style={({ pressed }) => [
        Platform.OS === 'web' && webBase,
        typeof style === 'function' ? style({ pressed, hovered: hovered && !disabled }) : style,
        pressed && typeof style !== 'function' && { opacity: 0.6 },
        disabled && { opacity: 0.4 },
        focused && ({ outlineWidth: 2, outlineStyle: 'solid', outlineColor: accent.mark, outlineOffset: 2 } as ViewStyle),
      ]}
    />
  );
}

const webBase = { outlineWidth: 0, userSelect: 'none' } as ViewStyle;
