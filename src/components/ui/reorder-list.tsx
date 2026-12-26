import { useEffect, useState, type ReactNode } from 'react';
import { Platform, StyleSheet, View } from 'react-native';
import { GestureDetector, usePanGesture } from 'react-native-gesture-handler';
import Animated, { useAnimatedStyle, useSharedValue, withSpring } from 'react-native-reanimated';
import { scheduleOnRN } from 'react-native-worklets';

import { haptic } from '@/hooks/haptics';
import { useT } from '@/i18n';
import { pointerKind } from '@/lib/pointer';
import { motion, radius, useTheme } from '@/theme';

import { Icon } from './icon';
import { Pressable } from './pressable';

/** Puts `id` at `index` and closes the gap it left. */
function placed(ids: string[], id: string, index: number): string[] {
  const rest = ids.filter((x) => x !== id);
  return [...rest.slice(0, index), id, ...rest.slice(index)];
}

/**
 * Rows of one height with a grip at the end. Drag the grip, or focus it and use the arrow keys.
 * `onReorder` gets the new order once, when the row is let go.
 */
export function ReorderList<T extends { id: string }>({
  items,
  rowHeight,
  nameOf,
  onReorder,
  children,
}: {
  items: T[];
  rowHeight: number;
  nameOf: (item: T) => string;
  onReorder: (ids: string[]) => void;
  children: (item: T) => ReactNode;
}) {
  const [held, setHeld] = useState<{ id: string; index: number } | null>(null);
  const ids = items.map((i) => i.id);
  const shown = held ? placed(ids, held.id, held.index) : ids;

  const drop = (id: string, index: number, cancelled: boolean) => {
    setHeld(null);
    if (!cancelled && ids[index] !== id) onReorder(placed(ids, id, index));
  };
  const nudge = (id: string, by: number) => {
    const index = ids.indexOf(id) + by;
    if (index < 0 || index >= ids.length) return;
    haptic.tick();
    onReorder(placed(ids, id, index));
  };

  return (
    <View style={{ height: items.length * rowHeight }}>
      {items.map((item) => (
        <Slot
          key={item.id}
          name={nameOf(item)}
          index={shown.indexOf(item.id)}
          count={items.length}
          rowHeight={rowHeight}
          held={held?.id === item.id}
          onMove={(index) => {
            haptic.tick();
            setHeld({ id: item.id, index });
          }}
          onDrop={(index, cancelled) => drop(item.id, index, cancelled)}
          onNudge={(by) => nudge(item.id, by)}>
          {children(item)}
        </Slot>
      ))}
    </View>
  );
}

function Slot({
  name,
  index,
  count,
  rowHeight,
  held,
  onMove,
  onDrop,
  onNudge,
  children,
}: {
  name: string;
  index: number;
  count: number;
  rowHeight: number;
  held: boolean;
  onMove: (index: number) => void;
  onDrop: (index: number, cancelled: boolean) => void;
  onNudge: (by: number) => void;
  children: ReactNode;
}) {
  const { c } = useTheme();
  const t = useT();
  const y = useSharedValue(index * rowHeight);
  const from = useSharedValue(0);
  const at = useSharedValue(index);

  useEffect(() => {
    if (!held) y.set(withSpring(index * rowHeight, motion.snappy));
  }, [held, index, rowHeight, y]);

  const pan = usePanGesture({
    enabled: count > 1,
    // On a phone a quick swipe over the grip still scrolls the page.
    activateAfterLongPress: pointerKind === 'native' ? 120 : undefined,
    minDistance: pointerKind === 'native' ? undefined : 3,
    onActivate: () => {
      'worklet';
      from.set(y.get());
      at.set(index);
      scheduleOnRN(onMove, index);
    },
    onUpdate: (e) => {
      'worklet';
      const next = Math.min((count - 1) * rowHeight, Math.max(0, from.get() + e.translationY));
      y.set(next);
      const over = Math.round(next / rowHeight);
      if (over === at.get()) return;
      at.set(over);
      scheduleOnRN(onMove, over);
    },
    onDeactivate: (e) => {
      'worklet';
      scheduleOnRN(onDrop, at.get(), e.canceled);
    },
  });

  const place = useAnimatedStyle(() => ({ transform: [{ translateY: y.get() }] }));
  const keys =
    Platform.OS === 'web'
      ? {
          onKeyDown: (e: { nativeEvent: object; preventDefault: () => void }) => {
            const { key } = e.nativeEvent as KeyboardEvent;
            if (key !== 'ArrowUp' && key !== 'ArrowDown') return;
            e.preventDefault();
            onNudge(key === 'ArrowUp' ? -1 : 1);
          },
        }
      : {};

  return (
    <Animated.View
      style={[
        styles.slot,
        { height: rowHeight, borderBottomColor: held ? 'transparent' : c.line },
        held && [styles.held, { backgroundColor: c.surface }],
        place,
      ]}>
      <View style={{ flex: 1 }}>{children}</View>
      {count > 1 && (
        <GestureDetector gesture={pan}>
          <View>
            <Pressable
              accessibilityRole="button"
              accessibilityLabel={t('reorder', { name })}
              accessibilityHint={t('reorderHint')}
              accessibilityActions={[
                { name: 'decrement', label: t('moveUp') },
                { name: 'increment', label: t('moveDown') },
              ]}
              onAccessibilityAction={(e) => onNudge(e.nativeEvent.actionName === 'decrement' ? -1 : 1)}
              {...keys}
              style={[styles.grip, Platform.OS === 'web' && ({ cursor: held ? 'grabbing' : 'grab' } as object)]}>
              <Icon name="grip" size={18} color={c.ink3} />
            </Pressable>
          </View>
        </GestureDetector>
      )}
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  slot: { position: 'absolute', left: 0, right: 0, top: 0, flexDirection: 'row', alignItems: 'center', borderBottomWidth: 1 },
  held: { zIndex: 2, borderRadius: radius.md, boxShadow: '0 8px 24px rgba(20, 23, 40, 0.14)' },
  grip: { width: 40, height: 40, borderRadius: radius.md, alignItems: 'center', justifyContent: 'center' },
});
