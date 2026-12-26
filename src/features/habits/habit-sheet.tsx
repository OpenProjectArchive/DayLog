import { useState } from 'react';
import { StyleSheet, View } from 'react-native';

import { ColorPicker } from '@/components/color-picker';
import { Button, IconButton } from '@/components/ui/button';
import { Chip, Field } from '@/components/ui/controls';
import { Pressable } from '@/components/ui/pressable';
import { Sheet } from '@/components/ui/sheet';
import { Text } from '@/components/ui/text';
import { ShareHabit } from '@/features/social/together';
import { useFormat, useT } from '@/i18n';
import { todayKey } from '@/lib/date';
import { leaveHabit, sharedOf } from '@/services/together';
import { insert, nextOrder, remove, update, useData } from '@/stores/data';
import { useSocial } from '@/stores/social';
import { closeSheet, showToast } from '@/stores/ui';
import { type, useTheme } from '@/theme';

const EVERY = [0, 1, 2, 3, 4, 5, 6];

export function HabitSheet({ habitId }: { habitId?: string }) {
  const t = useT();
  const f = useFormat();
  const { c, accent } = useTheme();
  const habit = useData((s) => (habitId ? s.tables.habits[habitId] : undefined));
  const [title, setTitle] = useState(habit?.title ?? '');
  const [color, setColor] = useState(habit?.color ?? 'mint');
  const [weekdays, setWeekdays] = useState(habit?.weekdays ?? EVERY);
  const [target, setTarget] = useState(habit?.target ?? 1);

  const save = (close: () => void) => {
    const name = title.trim();
    if (!name) return;
    const fields = { title: name, color, weekdays, target };
    if (habit) update('habits', habit.id, fields);
    else insert('habits', { ...fields, startDate: todayKey(), order: nextOrder('habits'), sharedId: null });
    close();
  };

  return (
    <Sheet
      title={habit ? t('editHabit') : t('newHabit')}
      onClosed={closeSheet}
      footer={(close) => (
        <>
          {habit && (
            <Button
              kind="danger"
              label={t('delete')}
              onPress={() => {
                const shared = sharedOf(habit, useSocial.getState().shared);
                if (shared) void leaveHabit(shared);
                showToast(t('deleted'), remove('habits', habit.id));
                close();
              }}
            />
          )}
          <View style={{ flex: 1 }} />
          <Button label={habit ? t('save') : t('add')} disabled={!title.trim()} onPress={() => save(close)} style={{ minWidth: 110 }} />
        </>
      )}>
      {(close) => (
        <>
          <Field
            placeholder={t('habitPlaceholder')}
            value={title}
            onChangeText={setTitle}
            autoFocus={!habit}
            onSubmitEditing={() => save(close)}
            inputStyle={[type.heading, { minHeight: 52 }]}
          />
          <ColorPicker value={color} onChange={setColor} />
          <View style={{ gap: 9 }}>
            <Text variant="smallStrong" tone="ink2">
              {t('days')}
            </Text>
            <View style={{ flexDirection: 'row', gap: 6 }}>
              {[1, 2, 3, 4, 5, 6, 0].map((day) => {
                const on = weekdays.includes(day);
                return (
                  <Pressable
                    key={day}
                    accessibilityRole="checkbox"
                    accessibilityLabel={f.weekdayName(day)}
                    accessibilityState={{ checked: on }}
                    aria-checked={on}
                    onPress={() => {
                      const next = on ? weekdays.filter((d) => d !== day) : [...weekdays, day].sort();
                      if (next.length) setWeekdays(next);
                    }}
                    style={[styles.day, { backgroundColor: on ? accent.strong : c.sunken }]}>
                    <Text variant="smallStrong" tone={on ? 'onAccent' : 'ink2'}>
                      {f.weekdayName(day)}
                    </Text>
                  </Pressable>
                );
              })}
            </View>
            <View style={{ flexDirection: 'row', gap: 7 }}>
              <Chip label={t('everyDay')} selected={weekdays.length === 7} onPress={() => setWeekdays(EVERY)} />
              <Chip label={t('repeat_weekdays')} selected={weekdays.join() === '1,2,3,4,5'} onPress={() => setWeekdays([1, 2, 3, 4, 5])} />
            </View>
          </View>
          <View style={{ gap: 9 }}>
            <Text variant="smallStrong" tone="ink2">
              {t('timesPerDay')}
            </Text>
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }}>
              <IconButton name="left" label={t('fewer')} onPress={() => setTarget(Math.max(1, target - 1))} style={{ backgroundColor: c.sunken }} />
              <Text variant="heading" tabular style={{ minWidth: 34, textAlign: 'center' }}>
                {target}
              </Text>
              <IconButton name="right" label={t('moreLabel')} onPress={() => setTarget(Math.min(20, target + 1))} style={{ backgroundColor: c.sunken }} />
            </View>
          </View>
          {habit && <ShareHabit habit={habit} />}
        </>
      )}
    </Sheet>
  );
}

const styles = StyleSheet.create({
  day: { width: 38, height: 38, borderRadius: 10, alignItems: 'center', justifyContent: 'center' },
});
