import { Text as RNText, type TextProps as RNTextProps } from 'react-native';

import { type, useTheme, type TypeVariant } from '@/theme';

export type TextProps = RNTextProps & {
  variant?: TypeVariant;
  tone?: 'ink' | 'ink2' | 'ink3' | 'accent' | 'danger' | 'peach' | 'onAccent';
  /** Equal-width digits, for columns and clocks. */
  tabular?: boolean;
};

export function Text({ variant = 'body', tone = 'ink', tabular, style, ...props }: TextProps) {
  const { c, accent } = useTheme();
  const color = {
    ink: c.ink,
    ink2: c.ink2,
    ink3: c.ink3,
    accent: accent.strong,
    danger: c.danger,
    peach: c.peachInk,
    onAccent: accent.on,
  }[tone];
  return (
    <RNText
      maxFontSizeMultiplier={1.4}
      {...props}
      style={[type[variant], { color }, tabular && { fontVariant: ['tabular-nums'] }, style]}
    />
  );
}
