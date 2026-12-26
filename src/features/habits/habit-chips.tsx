import { StyleSheet, View } from 'react-native';
import Animated, { useAnimatedProps, useSharedValue, withTiming } from 'react-native-reanimated';
import { useEffect } from 'react';
import Svg, { Circle } from 'react-native-svg';

import { Icon } from '@/components/ui/icon';
import { Pressable } from '@/components/ui/pressable';
import { Text } from '@/components/ui/text';
import { haptic } from '@/hooks/haptics';
import { useT } from '@/i18n';
import { alive, byOrder } from '@/lib/day';
import { habitCount, isScheduled } from '@/lib/stats';
import { tapHabit } from '@/stores/actions';
import { useData } from '@/stores/data';
import { deep, radius, tint, useTheme, withAlpha } from '@/theme';
import type { DateKey, Habit } from '@/types';

const AnimatedCircle = Animated.createAnimatedComponent(Circle);
const R = 9;
const LENGTH = 2 * Math.PI * R;

function Ring({ ratio, color, done }: { ratio: number; color: string; done: boolean }) {
  const progress = useSharedValue(ratio);
  useEffect(() => {
    progress.set(withTiming(ratio, { duration: 320 }));
  }, [ratio, progress]);
  const props = useAnimatedProps(() => ({ strokeDashoffset: LENGTH * (1 - progress.get()) }));
  return (
    <View style={styles.ring}>
      <Svg width={24} height={24} style={StyleSheet.absoluteFill}>
        <Circle cx={12} cy={12} r={R} stroke={tint(color, 0.2)} strokeWidth={3} fill="none" />
        <AnimatedCircle
          animatedProps={props}
          cx={12}
          cy={12}
          r={R}
          stroke={color}
          strokeWidth={3}
          strokeLinecap="round"
          strokeDasharray={LENGTH}
          fill="none"
          transform="rotate(-90 12 12)"
        />
      </Svg>
      {done && <Icon name="check" size={13} color={deep(color)} weight={2.8} />}
    </View>
  );
}

export function useHabitsOn(date: DateKey): Habit[] {
  const habits = useData((s) => s.tables.habits);
  return alive(habits)
    .filter((h) => isScheduled(h, date))
    .sort(byOrder);
}

/** Today's habits as one-tap counters. */
export function HabitChips({ date }: { date: DateKey }) {
  const { c, cat } = useTheme();
  const t = useT();
  const habits = useHabitsOn(date);
  const logs = useData((s) => s.tables.habitLogs);

  return (
    <View style={styles.wrap}>
      {habits.map((habit) => {
        const count = habitCount(logs, habit.id, date);
        const done = count >= habit.target;
        const color = cat(habit.color);
        return (
          <Pressable
            key={habit.id}
            accessibilityRole="button"
            accessibilityLabel={`${habit.title}, ${t('doneOf', { done: count, total: habit.target })}`}
            onPress={() => {
              if (count + 1 === habit.target) haptic.done();
              else haptic.tick();
              tapHabit(habit.id, date);
            }}
            style={({ hovered, pressed }) => [
              styles.chip,
              { borderColor: done ? withAlpha(color, 0.5) : c.line, backgroundColor: done ? tint(color, 0.1) : hovered ? c.hover : 'transparent' },
              pressed && { transform: [{ scale: 0.97 }] },
            ]}>
            <Ring ratio={Math.min(1, count / habit.target)} color={color} done={done} />
            <Text variant="smallStrong" numberOfLines={1} style={{ flexShrink: 1 }}>
              {habit.title}
            </Text>
            {habit.target > 1 && (
              <Text variant="small" tone="ink3" tabular>
                {count}/{habit.target}
              </Text>
            )}
          </Pressable>
        );
      })}
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  chip: { flexDirection: 'row', alignItems: 'center', gap: 8, height: 44, paddingLeft: 9, paddingRight: 14, borderRadius: radius.md, borderWidth: 1, maxWidth: '100%' },
  ring: { width: 24, height: 24, alignItems: 'center', justifyContent: 'center' },
});
