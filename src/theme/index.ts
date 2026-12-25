import { useMemo } from 'react';
import { Platform, useColorScheme, useWindowDimensions } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { useSettings } from '@/stores/settings';

import { accents, categoryHex, palettes, type CategoryColor, type Scheme } from './tokens';

export * from './tokens';

export function useTheme() {
  const system = useColorScheme();
  const preference = useSettings((s) => s.theme);
  const accentName = useSettings((s) => s.accent);
  const scheme: Scheme =
    preference === 'system' ? (system === 'dark' ? 'dark' : 'light') : preference;

  return useMemo(
    () => ({
      scheme,
      c: palettes[scheme],
      accent: accents[accentName][scheme],
      cat: (color: CategoryColor | undefined) => categoryHex[color ?? 'periwinkle'][scheme],
    }),
    [scheme, accentName],
  );
}

export type Theme = ReturnType<typeof useTheme>;

export type LayoutKind = 'phone' | 'tablet' | 'desktop';

export function useLayout() {
  const { width, height } = useWindowDimensions();
  const kind: LayoutKind = width < 720 ? 'phone' : width < 1120 ? 'tablet' : 'desktop';
  return { width, height, kind, isPhone: kind === 'phone', isDesktop: kind === 'desktop' };
}

/** Web gets its safe area from CSS on the root element, so JS insets stay zero there. */
export function useInsets() {
  const insets = useSafeAreaInsets();
  return Platform.OS === 'web' ? { top: 0, bottom: 0, left: 0, right: 0 } : insets;
}
