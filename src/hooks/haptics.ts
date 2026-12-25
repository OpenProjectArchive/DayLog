import * as Haptics from 'expo-haptics';
import { Platform } from 'react-native';

const run = (effect: () => Promise<void>) => {
  if (Platform.OS !== 'web') void effect().catch(() => {});
};

export const haptic = {
  tick: () => run(() => Haptics.selectionAsync()),
  done: () => run(() => Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success)),
  lift: () => run(() => Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium)),
};
