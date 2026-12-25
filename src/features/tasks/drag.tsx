import {
  createContext,
  use,
  useCallback,
  useEffect,
  useId,
  useMemo,
  useRef,
  useState,
  type ReactNode,
  type RefObject,
  type ComponentRef,
} from 'react';
import { StyleSheet, View } from 'react-native';
import { GestureDetector, usePanGesture } from 'react-native-gesture-handler';
import Animated, { useAnimatedStyle, useSharedValue, withSpring, type SharedValue } from 'react-native-reanimated';
import { scheduleOnRN } from 'react-native-worklets';

import { haptic } from '@/hooks/haptics';
import { pointerKind } from '@/lib/pointer';
import { useData } from '@/stores/data';
import { motion, radius, useTheme } from '@/theme';
import type { DayItem } from '@/types';

import { Text } from '@/components/ui/text';

type Rect = { x: number; y: number; width: number; height: number };
type Point = { x: number; y: number };
type Target = {
  ref: RefObject<ComponentRef<typeof View> | null>;
  onDrop: (item: DayItem, at: Point, rect: Rect) => void;
  /** Called while hovering, for a live preview; `null` when the item leaves. */
  onHover?: (at: Point | null, rect: Rect) => void;
};

type DragContext = {
  register: (id: string, target: Target) => () => void;
  begin: (item: DayItem) => void;
  moveTo: (x: number, y: number) => void;
  end: (x: number, y: number, cancelled: boolean) => void;
  x: SharedValue<number>;
  y: SharedValue<number>;
  hoveredId: string | null;
  dragging: DayItem | null;
};

let lastDragEnd = 0;
/** The browser sends a click after a drag; presses this soon after one are not real taps. */
export const justDragged = () => Date.now() - lastDragEnd < 250;
export const noteDragEnd = () => {
  lastDragEnd = Date.now();
};

const Context = createContext<DragContext | null>(null);

/** Lets a task be picked up anywhere and dropped on a day, a month cell or the timeline. */
export function DragProvider({ children }: { children: ReactNode }) {
  const { c, cat } = useTheme();
  const categories = useData((s) => s.tables.categories);
  const targets = useRef(new Map<string, Target>());
  const rects = useRef(new Map<string, Rect>());
  const hovered = useRef<string | null>(null);
  const item = useRef<DayItem | null>(null);
  const [dragging, setDragging] = useState<DayItem | null>(null);
  const [hoveredId, setHoveredId] = useState<string | null>(null);
  const x = useSharedValue(0);
  const y = useSharedValue(0);
  const lift = useSharedValue(0);

  const register = useCallback((id: string, target: Target) => {
    targets.current.set(id, target);
    return () => {
      targets.current.delete(id);
      rects.current.delete(id);
    };
  }, []);

  /** The smallest target under the pointer wins, so a day cell beats the panel behind it. */
  const hit = useCallback((px: number, py: number) => {
    let best: { id: string; rect: Rect } | null = null;
    for (const [id, rect] of rects.current) {
      const inside = px >= rect.x && px <= rect.x + rect.width && py >= rect.y && py <= rect.y + rect.height;
      if (inside && (!best || rect.width * rect.height < best.rect.width * best.rect.height)) best = { id, rect };
    }
    return best;
  }, []);

  const begin = useCallback(
    (next: DayItem) => {
      haptic.lift();
      item.current = next;
      setDragging(next);
      lift.set(withSpring(1, motion.snappy));
      rects.current.clear();
      for (const [id, target] of targets.current) {
        target.ref.current?.measureInWindow((rx, ry, width, height) => {
          if (width > 0 && height > 0) rects.current.set(id, { x: rx, y: ry, width, height });
        });
      }
    },
    [lift],
  );

  const moveTo = useCallback(
    (px: number, py: number) => {
      const over = hit(px, py);
      const id = over?.id ?? null;
      if (id !== hovered.current) {
        const left = hovered.current;
        if (left) targets.current.get(left)?.onHover?.(null, rects.current.get(left)!);
        hovered.current = id;
        setHoveredId(id);
        if (id) haptic.tick();
      }
      if (over) targets.current.get(over.id)?.onHover?.({ x: px, y: py }, over.rect);
    },
    [hit],
  );

  const end = useCallback(
    (px: number, py: number, cancelled: boolean) => {
      noteDragEnd();
      const over = cancelled ? null : hit(px, py);
      const left = hovered.current;
      if (left && rects.current.has(left)) targets.current.get(left)?.onHover?.(null, rects.current.get(left)!);
      if (over && item.current) targets.current.get(over.id)?.onDrop(item.current, { x: px, y: py }, over.rect);
      item.current = null;
      hovered.current = null;
      lift.set(0);
      setDragging(null);
      setHoveredId(null);
    },
    [hit, lift],
  );

  const ghost = useAnimatedStyle(() => ({
    transform: [{ translateX: x.get() + 12 }, { translateY: y.get() - 22 }, { scale: 0.96 + lift.get() * 0.04 }],
  }));

  const value = useMemo(
    () => ({ register, begin, moveTo, end, x, y, hoveredId, dragging }),
    [register, begin, moveTo, end, x, y, hoveredId, dragging],
  );

  return (
    <Context value={value}>
      <View style={{ flex: 1 }}>
        {children}
        {dragging && (
          <Animated.View
            style={[styles.ghost, { backgroundColor: c.surface, borderColor: c.lineStrong }, ghost]}>
            <View style={[styles.mark, { backgroundColor: cat(categories[dragging.task.categoryId]?.color) }]} />
            <Text variant="bodyMedium" numberOfLines={1} style={{ flexShrink: 1 }}>
              {dragging.task.title}
            </Text>
          </Animated.View>
        )}
      </View>
    </Context>
  );
}

export function useDrag() {
  const context = use(Context);
  if (!context) throw new Error('useDrag needs a DragProvider above it');
  return context;
}

export function useDropTarget(target: Omit<Target, 'ref'>) {
  const id = useId();
  const ref = useRef<ComponentRef<typeof View>>(null);
  const { register, hoveredId } = useDrag();
  const latest = useRef(target);
  useEffect(() => {
    latest.current = target;
  });
  useEffect(
    () =>
      register(id, {
        ref,
        onDrop: (...args) => latest.current.onDrop(...args),
        onHover: (...args) => latest.current.onHover?.(...args),
      }),
    [id, register],
  );
  return { ref, over: hoveredId === id };
}

export function Draggable({ item, children }: { item: DayItem; children: ReactNode }) {
  const { begin, moveTo, end, x, y } = useDrag();
  const enabled = pointerKind !== 'touch-web' && !item.done;
  const start = useCallback(() => begin(item), [begin, item]);
  const pan = usePanGesture({
    enabled,
    activateAfterLongPress: pointerKind === 'native' ? 260 : undefined,
    minDistance: pointerKind === 'native' ? undefined : 6,
    onActivate: (e) => {
      'worklet';
      x.set(e.absoluteX);
      y.set(e.absoluteY);
      scheduleOnRN(start);
    },
    onUpdate: (e) => {
      'worklet';
      x.set(e.absoluteX);
      y.set(e.absoluteY);
      scheduleOnRN(moveTo, e.absoluteX, e.absoluteY);
    },
    onDeactivate: (e) => {
      'worklet';
      scheduleOnRN(end, e.absoluteX, e.absoluteY, e.canceled);
    },
  });
  if (pointerKind === 'touch-web') return children;
  return (
    <GestureDetector gesture={pan}>
      <View>{children}</View>
    </GestureDetector>
  );
}

const styles = StyleSheet.create({
  ghost: {
    position: 'absolute',
    left: 0,
    top: 0,
    zIndex: 100,
    pointerEvents: 'none',
    maxWidth: 260,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 9,
    paddingHorizontal: 13,
    paddingVertical: 10,
    borderWidth: 1,
    borderRadius: radius.md,
    boxShadow: '0 10px 28px rgba(20, 23, 40, 0.16)',
  },
  mark: { width: 9, height: 9, borderRadius: 3 },
});
