import { View } from 'react-native';

import { Icon, type IconName } from '@/components/ui/icon';
import { useT } from '@/i18n';
import { useTheme, withAlpha } from '@/theme';
import type { Mood } from '@/types';

export const moods: Mood[] = [1, 2, 3, 4, 5];
export const moodIcons: Record<Mood, IconName> = { 1: 'storm', 2: 'rain', 3: 'cloud', 4: 'partly', 5: 'clear' };

/** A mood is the weather of the day, which keeps it in the same world as the day strip. */
export function useMoodColor() {
  const { cat, c } = useTheme();
  return (mood: Mood) =>
    ({ 1: cat('periwinkle'), 2: cat('azure'), 3: c.ink3, 4: cat('coral'), 5: cat('amber') })[mood];
}

export function MoodIcon({ mood, size = 24, framed }: { mood: Mood; size?: number; framed?: boolean }) {
  const t = useT();
  const color = useMoodColor()(mood);
  const icon = <Icon name={moodIcons[mood]} size={size} color={color} />;
  if (!framed)
    return (
      <View accessible accessibilityLabel={t(`mood_${mood}`)}>
        {icon}
      </View>
    );
  return (
    <View
      accessible
      accessibilityLabel={t(`mood_${mood}`)}
      style={{
        width: size * 1.8,
        height: size * 1.8,
        borderRadius: size * 0.55,
        alignItems: 'center',
        justifyContent: 'center',
        backgroundColor: withAlpha(color, 0.13),
      }}>
      {icon}
    </View>
  );
}
