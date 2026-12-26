import { useEffect, useState } from 'react';
import { StyleSheet, View } from 'react-native';
import Animated, { Easing, useAnimatedStyle, useReducedMotion, useSharedValue, withTiming } from 'react-native-reanimated';
import Svg, { Circle, Line, Rect } from 'react-native-svg';

import { clock } from '@/lib/date';
import { SLOTS, type Strip } from '@/lib/strip';
import { useSettings } from '@/stores/settings';
import { deep, tint, useTheme, type Palette } from '@/theme';
import type { Minutes } from '@/types';

import { Text } from './ui/text';

/** Open time takes the colour of the light outside. */
export function daylight(slot: number, c: Palette): string {
  const hour = slot / 2;
  if (hour < 6 || hour >= 20) return c.night;
  if (hour < 8 || hour >= 17.5) return c.peach;
  return c.sky;
}

/**
 * Daylog's signature: a day drawn as half-hour bars. Short bars are open time, tall pale bars are
 * plans, tall solid bars are finished, and dots above mark the moment something was ticked off.
 */
export function DayStrip({
  strip,
  height = 44,
  now,
  labels,
  reveal,
  label,
}: {
  strip: Strip;
  height?: number;
  now?: Minutes | null;
  labels?: boolean;
  /** Draws the day from left to right when it first appears. */
  reveal?: boolean;
  label: string;
}) {
  const { c, cat } = useTheme();
  const still = useReducedMotion();
  const dayStart = useSettings((s) => s.dayStart);
  const dayEnd = useSettings((s) => s.dayEnd);
  const [width, setWidth] = useState(0);

  // Widen the usual hours when something happens outside them.
  const used = strip.cells.flatMap((cell, i) => (cell.color ? [i] : [])).concat(strip.dots.map((d) => d.slot));
  const first = Math.min(Math.floor(dayStart / 30), ...used);
  const last = Math.max(Math.ceil(dayEnd / 30), ...used.map((i) => i + 1));
  const count = Math.min(SLOTS, last) - first;

  const progress = useSharedValue(reveal && !still ? 0 : 1);
  useEffect(() => {
    progress.set(withTiming(1, { duration: 700, easing: Easing.out(Easing.cubic) }));
  }, [progress]);
  const clip = useAnimatedStyle(() => ({ width: `${progress.get() * 100}%` }));

  const step = width / count;
  const bar = Math.max(1.5, Math.min(step * 0.52, Math.max(7, height * 0.085)));
  const dotR = Math.min(2.4, height / 16);
  const top = dotR * 2 + 3;
  const full = height - top;
  const x = (slot: number) => (slot - first) * step + (step - bar) / 2;
  const markX = (hour: number) => Math.min(width - 36, Math.max(0, (hour * 2 - first) * step - 18));
  const marks = [0, 4, 8, 12, 16, 20, 24]
    .filter((hour) => hour * 2 >= first && hour * 2 <= first + count)
    // The labels at both ends are pushed inwards; a neighbour they would touch gives way.
    .filter((hour, i, all) => i === 0 || i === all.length - 1 || (markX(hour) - markX(all[0]!) >= 46 && markX(all.at(-1)!) - markX(hour) >= 46));
  const nowX = now != null && now >= first * 30 && now <= last * 30 ? Math.min(width - dotR - 1.5, Math.max(dotR + 1.5, (now / 30 - first) * step)) : null;

  return (
    <View accessible accessibilityRole="image" accessibilityLabel={label}>
      <View style={{ height }} onLayout={(e) => setWidth(e.nativeEvent.layout.width)}>
        {width > 0 && (
          <Animated.View style={[{ height, overflow: 'hidden' }, clip]}>
            <Svg width={width} height={height}>
              {Array.from({ length: count }, (_, i) => {
                const slot = first + i;
                const cell = strip.cells[slot]!;
                const h = cell.color ? full : full * 0.36;
                const fill = cell.color
                  ? cell.done ? cat(cell.color) : tint(cat(cell.color), 0.27)
                  : daylight(slot, c);
                return (
                  <Rect key={slot} x={x(slot)} y={height - h} width={bar} height={h} rx={bar / 2} fill={fill} />
                );
              })}
              {strip.dots.map((dot, i) => (
                <Circle key={i} cx={x(dot.slot) + bar / 2} cy={dotR + 0.5} r={dotR} fill={deep(cat(dot.color))} />
              ))}
              {nowX !== null && (
                <>
                  <Line x1={nowX} x2={nowX} y1={top - 1} y2={height} stroke={c.ink} strokeWidth={1.5} />
                  <Circle cx={nowX} cy={top - 1} r={dotR + 0.6} fill={c.ink} stroke={c.canvas} strokeWidth={1.5} />
                </>
              )}
            </Svg>
          </Animated.View>
        )}
      </View>
      {labels && (
        <View style={styles.labels}>
          {width > 0 &&
            marks.map((hour) => (
              <Text
                key={hour}
                variant="micro"
                tone="ink3"
                tabular
                style={[styles.mark, { left: markX(hour) }]}>
                {hour === 24 ? '24:00' : clock(hour * 60)}
              </Text>
            ))}
        </View>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  labels: { height: 14, marginTop: 7 },
  mark: { position: 'absolute', width: 36, textAlign: 'center' },
});
