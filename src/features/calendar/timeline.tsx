import { useCallback, useLayoutEffect, useState } from 'react';
import { StyleSheet, View, type GestureResponderEvent } from 'react-native';
import { GestureDetector, usePanGesture } from 'react-native-gesture-handler';
import Animated, { useAnimatedStyle, useSharedValue, withSpring } from 'react-native-reanimated';
import { scheduleOnRN } from 'react-native-worklets';

import { Icon } from '@/components/ui/icon';
import { Pressable } from '@/components/ui/pressable';
import { Text } from '@/components/ui/text';
import { justDragged, noteDragEnd, useDropTarget } from '@/features/tasks/drag';
import { haptic } from '@/hooks/haptics';
import { useNow } from '@/hooks/use-now';
import { useFormat, useT } from '@/i18n';
import { clamp, clock, snap } from '@/lib/date';
import { layoutBlocks } from '@/lib/day';
import { pointerKind } from '@/lib/pointer';
import { moveItem } from '@/stores/actions';
import { useData } from '@/stores/data';
import { useSettings } from '@/stores/settings';
import { openSheet } from '@/stores/ui';
import { deep, motion, tint, useTheme, withAlpha } from '@/theme';
import type { DateKey, DayItem, ExternalEvent, Minutes } from '@/types';

export const GUTTER = 48;
const HOUR = 56;

type Block =
  | { kind: 'task'; start: Minutes; duration: Minutes; item: DayItem }
  | { kind: 'event'; start: Minutes; duration: Minutes; event: ExternalEvent };

/** Hours to draw: the user's day, widened to include anything outside it. */
export function useHours(days: { items: DayItem[]; events: ExternalEvent[] }[]) {
  const dayStart = useSettings((s) => s.dayStart);
  const dayEnd = useSettings((s) => s.dayEnd);
  let from = dayStart;
  let to = dayEnd;
  for (const day of days) {
    for (const b of [...day.items, ...day.events]) {
      if (b.start === null) continue;
      from = Math.min(from, b.start);
      to = Math.max(to, b.start + b.duration);
    }
  }
  return { from: Math.floor(from / 60) * 60, to: Math.min(1440, Math.ceil(to / 60) * 60) };
}

export function HourLines({ from, to }: { from: Minutes; to: Minutes }) {
  const { c } = useTheme();
  return (
    <>
      {Array.from({ length: (to - from) / 60 + 1 }, (_, i) => (
        <View key={i} style={[styles.hour, { top: i * HOUR }]}>
          <Text variant="micro" tone="ink3" tabular style={styles.hourLabel}>
            {from + i * 60 === 1440 ? '24:00' : clock(from + i * 60)}
          </Text>
          <View style={{ flex: 1, height: 1, backgroundColor: c.line }} />
        </View>
      ))}
    </>
  );
}

export const timelineHeight = (from: Minutes, to: Minutes) => ((to - from) / 60) * HOUR + 14;

/** One day's column: tap to add, drag to move, pull the lower edge to change the length. */
export function DayColumn({
  date,
  items,
  events,
  from,
  to,
  dense,
}: {
  date: DateKey;
  items: DayItem[];
  events: ExternalEvent[];
  from: Minutes;
  to: Minutes;
  dense?: boolean;
}) {
  const { c, accent } = useTheme();
  const t = useT();
  const { today, minutes } = useNow();
  const [preview, setPreview] = useState<Minutes | null>(null);
  const toMinutes = (y: number) => clamp(snap(from + (y / HOUR) * 60), from, to - 15);

  const { ref, over } = useDropTarget({
    onHover: (at, rect) => setPreview(at ? toMinutes(at.y - rect.y) : null),
    onDrop: (item, at, rect) => {
      haptic.done();
      moveItem(item, { date, start: toMinutes(at.y - rect.y) });
    },
  });

  const blocks: Block[] = [
    ...items
      .filter((i) => i.start !== null)
      .map((item): Block => ({ kind: 'task', start: item.start!, duration: item.duration, item })),
    ...events
      .filter((e) => e.start !== null)
      .map((event): Block => ({ kind: 'event', start: event.start!, duration: event.duration, event })),
  ];

  const addAt = (e: GestureResponderEvent) => {
    if (justDragged()) return;
    const native = e.nativeEvent as unknown as { locationY?: number; offsetY?: number };
    const y = native.locationY ?? native.offsetY ?? 0;
    openSheet({ name: 'task', preset: { date, start: clamp(snap(from + (y / HOUR) * 60, 30), from, to - 30) } });
  };

  return (
    <View ref={ref} collapsable={false} style={{ height: ((to - from) / 60) * HOUR }}>
      <Pressable
        accessibilityLabel={t('addAtTime')}
        tabIndex={-1}
        onPress={addAt}
        style={({ hovered }) => [StyleSheet.absoluteFill, hovered && dense && { backgroundColor: withAlpha(accent.mark, 0.03) }]}
      />
      {over && preview !== null && (
        <View style={[styles.preview, { top: ((preview - from) / 60) * HOUR, backgroundColor: accent.soft, borderColor: accent.mark }]}>
          <Text variant="micro" tone="accent" tabular>
            {clock(preview)}
          </Text>
        </View>
      )}
      {layoutBlocks(blocks).map(({ item: block, column, columns }) => {
        const frame = {
          left: `${(column / columns) * 100}%` as const,
          width: `${100 / columns}%` as const,
        };
        const top = ((block.start - from) / 60) * HOUR;
        const height = Math.max(20, (block.duration / 60) * HOUR);
        return block.kind === 'task' ? (
          <TaskBlock key={block.item.key} item={block.item} top={top} height={height} frame={frame} from={from} to={to} dense={dense} />
        ) : (
          <EventBlock key={block.event.id} event={block.event} top={top} height={height} frame={frame} dense={dense} />
        );
      })}
      {date === today && minutes >= from && minutes <= to && (
        <View style={[styles.now, { top: ((minutes - from) / 60) * HOUR - 4 }]}>
          <View style={[styles.nowDot, { backgroundColor: c.ink }]} />
          <View style={{ flex: 1, height: 1.5, backgroundColor: c.ink }} />
        </View>
      )}
    </View>
  );
}

type Frame = { left: `${number}%`; width: `${number}%` };

function TaskBlock({
  item,
  top,
  height,
  frame,
  from,
  to,
  dense,
}: {
  item: DayItem;
  top: number;
  height: number;
  frame: Frame;
  from: Minutes;
  to: Minutes;
  dense?: boolean;
}) {
  const { c, cat, scheme } = useTheme();
  const f = useFormat();
  const t = useT();
  const color = cat(useData((s) => s.tables.categories[item.task.categoryId]?.color));
  const shift = useSharedValue(0);
  const stretch = useSharedValue(0);
  const lifted = useSharedValue(0);
  // The web handler restarts `translationY` when the drag activates, which loses the first stretch
  // of a quick movement, so both drags measure from where the pointer went down.
  const grabbed = useSharedValue(0);
  const start = item.start!;
  const [hovered, setHovered] = useState(false);
  const [ghost, setGhost] = useState<{ start: Minutes; duration: Minutes } | null>(null);

  useLayoutEffect(() => {
    shift.set(0);
    stretch.set(0);
  }, [start, item.duration, shift, stretch]);

  const step = HOUR / 4;
  const minShift = ((from - start) / 60) * HOUR;
  const maxShift = ((to - start - item.duration) / 60) * HOUR;
  const maxStretch = ((to - start - item.duration) / 60) * HOUR;
  const minStretch = ((15 - item.duration) / 60) * HOUR;

  const track = useCallback(
    (dy: number, dh: number) =>
      setGhost({ start: start + Math.round(dy / step) * 15, duration: item.duration + Math.round(dh / step) * 15 }),
    [start, item.duration, step],
  );
  const lift = useCallback(() => haptic.lift(), []);
  const commit = useCallback(
    (dy: number, dh: number) => {
      noteDragEnd();
      setGhost(null);
      const next = { start: start + Math.round(dy / step) * 15, duration: item.duration + Math.round(dh / step) * 15 };
      if (next.start !== start || next.duration !== item.duration) moveItem(item, next);
      else {
        shift.set(0);
        stretch.set(0);
      }
    },
    [item, start, step, shift, stretch],
  );
  const reset = useCallback(() => {
    setGhost(null);
    shift.set(withSpring(0, motion.snappy));
    stretch.set(withSpring(0, motion.snappy));
  }, [shift, stretch]);

  const move = usePanGesture({
    activateAfterLongPress: pointerKind === 'native' ? 220 : undefined,
    minDistance: pointerKind === 'native' ? undefined : 4,
    onBegin: (e) => {
      'worklet';
      grabbed.set(e.absoluteY);
    },
    onActivate: () => {
      'worklet';
      lifted.set(withSpring(1, motion.snappy));
      scheduleOnRN(lift);
    },
    onUpdate: (e) => {
      'worklet';
      const next = Math.min(maxShift, Math.max(minShift, Math.round((e.absoluteY - grabbed.get()) / step) * step));
      if (next !== shift.get()) {
        shift.set(next);
        scheduleOnRN(track, next, 0);
      }
    },
    onDeactivate: (e) => {
      'worklet';
      lifted.set(withSpring(0, motion.snappy));
      if (e.canceled) scheduleOnRN(reset);
      else scheduleOnRN(commit, Math.min(maxShift, Math.max(minShift, Math.round((e.absoluteY - grabbed.get()) / step) * step)), 0);
    },
  });
  const resize = usePanGesture({
    minDistance: 2,
    onBegin: (e) => {
      'worklet';
      grabbed.set(e.absoluteY);
    },
    onUpdate: (e) => {
      'worklet';
      const next = Math.min(maxStretch, Math.max(minStretch, Math.round((e.absoluteY - grabbed.get()) / step) * step));
      if (next !== stretch.get()) {
        stretch.set(next);
        scheduleOnRN(track, 0, next);
      }
    },
    onDeactivate: (e) => {
      'worklet';
      if (e.canceled) scheduleOnRN(reset);
      else scheduleOnRN(commit, 0, Math.min(maxStretch, Math.max(minStretch, Math.round((e.absoluteY - grabbed.get()) / step) * step)));
    },
  });

  const style = useAnimatedStyle(() => ({
    height: height + stretch.get(),
    zIndex: lifted.get() > 0 ? 5 : 1,
    transform: [{ translateY: shift.get() }, { scale: 1 + lifted.get() * 0.015 }],
  }));

  const shown = ghost ?? { start, duration: item.duration };
  const timeText = f.timeRange(shown.start, shown.duration);
  const roomy = height >= 44;
  const body = (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={`${item.task.title}, ${timeText}`}
      accessibilityHint={t('editHint')}
      onPress={() => {
        if (!justDragged()) openSheet({ name: 'task', item });
      }}
      style={({ hovered }) => [
        styles.block,
        { backgroundColor: c.surface },
        hovered && { opacity: 0.88 },
      ]}>
      <View style={[StyleSheet.absoluteFill, { backgroundColor: tint(color, (scheme === 'dark' ? 0.24 : 0.14) * (item.done ? 0.5 : 1)) }]} />
      <View style={{ width: 3, backgroundColor: item.done ? withAlpha(color, 0.45) : color }} />
      <View style={[styles.blockText, roomy ? { paddingTop: 5 } : styles.blockShort, dense && { paddingHorizontal: 5 }]}>
        <View style={{ flexDirection: 'row', alignItems: 'flex-start', gap: 4, flexShrink: 1 }}>
          {item.done && (
            <View style={{ flexShrink: 0, height: dense ? 14 : 18, justifyContent: 'center' }}>
              <Icon name="check" size={dense ? 11 : 14} color={deep(color)} weight={2.8} />
            </View>
          )}
          <Text
            variant={dense ? 'micro' : 'smallStrong'}
            tone={item.done ? 'ink2' : 'ink'}
            numberOfLines={roomy && height > 62 ? 2 : 1}
            style={{ flexShrink: 1 }}>
            {item.task.title}
          </Text>
        </View>
        {(roomy || !dense) && (
          <Text variant="micro" tone="ink2" tabular numberOfLines={1}>
            {dense ? clock(shown.start) : timeText}
          </Text>
        )}
      </View>
    </Pressable>
  );

  return (
    <Animated.View
      onPointerEnter={() => setHovered(true)}
      onPointerLeave={() => setHovered(false)}
      style={[styles.frame, frame, { top }, style]}>
      {pointerKind === 'touch-web' ? (
        <>
          {body}
          <GestureDetector gesture={move} touchAction="none">
            <View style={styles.grip}>
              {[0, 1, 2].map((i) => (
                <View key={i} style={{ width: 12, height: 1.5, borderRadius: 1, backgroundColor: deep(color) }} />
              ))}
            </View>
          </GestureDetector>
        </>
      ) : (
        <GestureDetector gesture={move}>
          <View style={{ flex: 1 }}>{body}</View>
        </GestureDetector>
      )}
      {!dense && (
        <GestureDetector gesture={resize} touchAction="none">
          <View style={[styles.resize, pointerKind === 'mouse' && ({ cursor: 'ns-resize' } as object)]}>
            {(pointerKind !== 'mouse' || hovered || ghost) && (
              <View style={{ width: 18, height: 2.5, borderRadius: 2, backgroundColor: withAlpha(color, 0.6) }} />
            )}
          </View>
        </GestureDetector>
      )}
    </Animated.View>
  );
}

function EventBlock({
  event,
  top,
  height,
  frame,
  dense,
}: {
  event: ExternalEvent;
  top: number;
  height: number;
  frame: Frame;
  dense?: boolean;
}) {
  const { c } = useTheme();
  const f = useFormat();
  return (
    <View
      accessible
      accessibilityLabel={`${event.source}: ${event.title}, ${f.timeRange(event.start!, event.duration)}`}
      style={[styles.frame, frame, { top, height }]}>
      <View style={[styles.block, { backgroundColor: c.surface, borderWidth: 1, borderColor: c.lineStrong }]}>
        <View style={[styles.blockText, height >= 44 ? { paddingTop: 5 } : styles.blockShort]}>
          <Text variant={dense ? 'micro' : 'small'} tone="ink2" numberOfLines={1} style={{ flexShrink: 1 }}>
            {event.title}
          </Text>
          {!dense && (
            <Text variant="micro" tone="ink3" numberOfLines={1}>
              {event.source}
            </Text>
          )}
        </View>
      </View>
    </View>
  );
}

export function Timeline({ date, items, events }: { date: DateKey; items: DayItem[]; events: ExternalEvent[] }) {
  const { from, to } = useHours([{ items, events }]);
  return (
    <View style={{ height: timelineHeight(from, to), marginTop: 8 }}>
      <HourLines from={from} to={to} />
      <View style={{ position: 'absolute', left: GUTTER, right: 0, top: 0 }}>
        <DayColumn date={date} items={items} events={events} from={from} to={to} />
      </View>
    </View>
  );
}

/** Where to scroll so the useful part of the day is in view. */
export function initialScroll(from: Minutes, focus: Minutes) {
  return Math.max(0, ((focus - from) / 60 - 1) * HOUR);
}

const styles = StyleSheet.create({
  hour: { position: 'absolute', left: 0, right: 0, flexDirection: 'row', alignItems: 'center', height: 14, marginTop: -7, pointerEvents: 'none' },
  hourLabel: { width: GUTTER - 10, marginRight: 10, textAlign: 'right' },
  frame: { position: 'absolute', paddingRight: 3, paddingBottom: 2 },
  block: { flex: 1, flexDirection: 'row', borderRadius: 6, overflow: 'hidden' },
  blockText: { flex: 1, paddingHorizontal: 9, gap: 1 },
  blockShort: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  grip: { position: 'absolute', right: 3, top: 0, width: 34, bottom: 10, alignItems: 'center', justifyContent: 'center', gap: 3 },
  resize: { position: 'absolute', left: 0, right: 0, bottom: 0, height: 11, alignItems: 'center', justifyContent: 'center' },
  preview: { position: 'absolute', left: 0, right: 3, height: HOUR, borderRadius: 6, borderWidth: 1, padding: 6, pointerEvents: 'none' },
  now: { position: 'absolute', left: -4, right: 0, flexDirection: 'row', alignItems: 'center', height: 8, pointerEvents: 'none', zIndex: 4 },
  nowDot: { width: 8, height: 8, borderRadius: 4 },
});
