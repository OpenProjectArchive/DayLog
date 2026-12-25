import { useState } from 'react';
import { StyleSheet, View } from 'react-native';
import Animated, { FadeOut, LinearTransition } from 'react-native-reanimated';

import { Check } from '@/components/ui/check';
import { Icon } from '@/components/ui/icon';
import { Pressable } from '@/components/ui/pressable';
import { Text } from '@/components/ui/text';
import { haptic } from '@/hooks/haptics';
import { useFormat, useT } from '@/i18n';
import { addDays } from '@/lib/date';
import { pointerKind } from '@/lib/pointer';
import { moveItem, toggleDone } from '@/stores/actions';
import { useData } from '@/stores/data';
import { openSheet, showToast } from '@/stores/ui';
import { radius, useTheme } from '@/theme';
import type { DayItem } from '@/types';

import { Draggable, justDragged } from './drag';

/** `wide` moves the time to a column on the right, so titles read as one calm list. */
export function TaskRow({ item, showDate, wide }: { item: DayItem; showDate?: boolean; wide?: boolean }) {
  const { c, cat } = useTheme();
  const t = useT();
  const f = useFormat();
  const [hovered, setHovered] = useState(false);
  const color = cat(useData((s) => s.tables.categories[item.task.categoryId]?.color));
  const goal = useData((s) => (item.task.goalId ? s.tables.goals[item.task.goalId] : undefined));

  const time = item.start !== null && f.timeRange(item.start, item.duration);
  const facts = [showDate && f.date(item.date, 'short'), time, goal && !goal.deletedAt && goal.title].filter(Boolean);
  const meta = wide ? facts.filter((x) => x !== time) : facts;
  const icons = (item.repeating || (item.task.reminder !== null && item.start !== null)) && (
    <>
      {item.repeating && <Icon name="repeat" size={13} color={c.ink3} />}
      {item.task.reminder !== null && item.start !== null && <Icon name="bell" size={13} color={c.ink3} />}
    </>
  );

  const postpone = () => {
    const undoTo = { date: item.date, start: item.start };
    moveItem(item, { date: addDays(item.date, 1) });
    showToast(t('movedTomorrow'), item.repeating ? undefined : () => moveItem({ ...item, date: addDays(item.date, 1) }, undoTo));
  };

  return (
    <Animated.View layout={LinearTransition.duration(200)} exiting={FadeOut.duration(120)}>
      <Draggable item={item}>
        <View
          onPointerEnter={() => setHovered(pointerKind === 'mouse')}
          onPointerLeave={() => setHovered(false)}
          style={[styles.row, hovered && { backgroundColor: c.hover }]}>
          <Pressable
            accessibilityRole="checkbox"
            accessibilityLabel={item.task.title}
            accessibilityState={{ checked: item.done }}
            aria-checked={item.done}
            hitSlop={{ top: 11, bottom: 11, left: 12, right: 8 }}
            onPress={() => {
              if (item.done) haptic.tick();
              else haptic.done();
              toggleDone(item);
            }}>
            <Check quiet done={item.done} color={color} />
          </Pressable>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={[item.task.title, ...facts].join(', ')}
            accessibilityHint={t('editHint')}
            onPress={() => {
              if (!justDragged()) openSheet({ name: 'task', item });
            }}
            style={styles.text}>
            <Text variant="bodyMedium" tone={item.done ? 'ink3' : 'ink'}>
              {item.task.title}
            </Text>
            {(meta.length > 0 || (!wide && icons)) && (
              <View style={styles.meta}>
                {meta.length > 0 && (
                  <Text variant="small" tone="ink3" tabular numberOfLines={1} style={{ flexShrink: 1 }}>
                    {meta.join(' · ')}
                  </Text>
                )}
                {!wide && icons}
              </View>
            )}
          </Pressable>
          {hovered && !item.done && (
            <Pressable
              accessibilityRole="button"
              onPress={postpone}
              style={({ hovered: on }) => [styles.later, { backgroundColor: on ? c.line : c.sunken }]}>
              <Text variant="micro" tone="ink2">
                {t('toTomorrow')}
              </Text>
            </Pressable>
          )}
          {wide && (time || icons) && (
            <View style={[styles.meta, { pointerEvents: 'none' }]}>
              {icons}
              {time && (
                <Text variant="small" tone={item.done ? 'ink3' : 'ink2'} tabular>
                  {time}
                </Text>
              )}
            </View>
          )}
        </View>
      </Draggable>
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', alignItems: 'center', gap: 12, minHeight: 46, paddingHorizontal: 10, marginHorizontal: -10, borderRadius: radius.md },
  text: { flex: 1, minHeight: 46, justifyContent: 'center', gap: 1, paddingVertical: 7, borderRadius: 6 },
  meta: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  later: { paddingHorizontal: 9, height: 26, borderRadius: 6, justifyContent: 'center' },
});
