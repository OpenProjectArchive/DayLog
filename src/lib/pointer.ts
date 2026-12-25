import { Platform } from 'react-native';

/**
 * Touch browsers use the same finger movement for scrolling, so there dragging needs an explicit
 * grip. Native apps separate the two with a long press, and a mouse never scrolls by dragging.
 */
export const pointerKind: 'native' | 'mouse' | 'touch-web' =
  Platform.OS !== 'web'
    ? 'native'
    : typeof window !== 'undefined' && window.matchMedia?.('(pointer: coarse)').matches
      ? 'touch-web'
      : 'mouse';

/** Enter submits and the cursor stays. React Native Web only knows the older of the two names. */
export const keepFocus = { submitBehavior: 'submit', blurOnSubmit: false } as const;
