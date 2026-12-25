import { useCallback, useEffect } from 'react';
import { StyleSheet, View } from 'react-native';
import { GestureDetector, usePanGesture } from 'react-native-gesture-handler';
import Animated, { useAnimatedStyle, useSharedValue, withSpring } from 'react-native-reanimated';
import { scheduleOnRN } from 'react-native-worklets';

import { Pressable } from '@/components/ui/pressable';
import { Text } from '@/components/ui/text';
import { haptic } from '@/hooks/haptics';
import { useFormat, useT } from '@/i18n';
import { addDays, todayKey, weekOf } from '@/lib/date';
import { itemsByDate } from '@/lib/day';
import { moveItem } from '@/stores/actions';
import { useData } from '@/stores/data';
import { useSettings } from '@/stores/settings';
import { setDate, showToast } from '@/stores/ui';
import { motion, useTheme, withAlpha } from '@/theme';
import type { DateKey } from '@/types';

import { useDropTarget } from './drag';

/** Seven days with how much of each is done. Swipe for other weeks; drop a task to move it. */
export function WeekStrip({ date }: { date: DateKey }) {
  const weekStart = useSettings((s) => s.weekStart);
  const tasks = useData((s) => s.tables.tasks);
  const occurrences = useData((s) => s.tables.occurrences);
  const week = weekOf(date, weekStart);
  const byDate = itemsByDate({ tasks, occurrences }, week);
  const x = useSharedValue(0);
  const first = week[0]!;

  const go = useCallback((weeks: number) => {
    haptic.tick();
    setDate(addDays(date, weeks * 7));
  }, [date]);

  const pan = usePanGesture({
    activeOffsetX: [-14, 14],
    failOffsetY: [-12, 12],
    onUpdate: (e) => {
      'worklet';
      x.set(e.translationX * 0.6);
    },
    onDeactivate: (e) => {
      'worklet';
      const far = Math.abs(e.translationX) > 60 || Math.abs(e.velocityX) > 500;
      if (far && !e.canceled) scheduleOnRN(go, e.translationX < 0 ? 1 : -1);
      else x.set(withSpring(0, motion.snappy));
    },
  });

  // The new week arrives from the side it was pulled from.
  useEffect(() => {
    const from = x.get();
    if (from !== 0) x.set(from < 0 ? 48 : -48);
    x.set(withSpring(0, motion.settle));
  }, [first, x]);
  const style = useAnimatedStyle(() => ({
    transform: [{ translateX: x.get() }],
    opacity: 1 - Math.min(0.6, Math.abs(x.get()) / 140),
  }));

  return (
    <GestureDetector gesture={pan} touchAction="pan-y">
      <View>
        <Animated.View style={[styles.week, style]}>
          {week.map((day) => {
            const items = byDate[day]!;
            return (
              <Day
                key={day}
                date={day}
                selected={day === date}
                total={items.length}
                done={items.filter((i) => i.done).length}
              />
            );
          })}
        </Animated.View>
      </View>
    </GestureDetector>
  );
}

function Day({ date, selected, total, done }: { date: DateKey; selected: boolean; total: number; done: number }) {
  const { c, accent } = useTheme();
  const f = useFormat();
  const t = useT();
  const isToday = date === todayKey();
  const { ref, over } = useDropTarget({
    onDrop: (item) => {
      if (item.date === date) return;
      const back = { date: item.date, start: item.start };
      moveItem(item, { date });
      showToast(
        t('movedTo', { date: f.date(date, 'short') }),
        item.repeating ? undefined : () => moveItem({ ...item, date }, back),
      );
    },
  });
  const ratio = total ? done / total : 0;

  return (
    <View ref={ref} collapsable={false} style={{ flex: 1 }}>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={`${f.date(date, 'long')}, ${t('doneOf', { done, total })}`}
        accessibilityState={{ selected }}
        onPress={() => {
          haptic.tick();
          setDate(date);
        }}
        style={({ hovered }) => [
          styles.day,
          hovered && { backgroundColor: c.hover },
          selected && { backgroundColor: accent.soft },
          over && { backgroundColor: accent.soft, boxShadow: `inset 0 0 0 1.5px ${accent.mark}` },
        ]}>
        <Text variant="micro" tone={selected ? 'accent' : 'ink3'}>
          {f.weekday(date)}
        </Text>
        <Text variant="bodyStrong" tabular tone={isToday || selected ? 'accent' : 'ink'}>
          {Number(date.slice(8))}
        </Text>
        <View style={[styles.track, { backgroundColor: total ? withAlpha(accent.mark, 0.22) : 'transparent' }]}>
          <View style={{ width: `${ratio * 100}%`, height: 3, borderRadius: 2, backgroundColor: accent.mark }} />
        </View>
      </Pressable>
    </View>
  );
}

const styles = StyleSheet.create({
  week: { flexDirection: 'row', gap: 4 },
  day: { alignItems: 'center', paddingTop: 8, paddingBottom: 9, borderRadius: 10, gap: 2 },
  track: { width: 20, height: 3, borderRadius: 2, marginTop: 4, overflow: 'hidden' },
});
