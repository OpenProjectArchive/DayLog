import { StyleSheet, View } from 'react-native';

import { Heatmap } from '@/components/heatmap';
import { Screen } from '@/components/screen';
import { Button, IconButton } from '@/components/ui/button';
import { Check } from '@/components/ui/check';
import { Empty } from '@/components/ui/controls';
import { Pressable } from '@/components/ui/pressable';
import { Text } from '@/components/ui/text';
import { GrowTabs } from '@/features/goals/grow-tabs';
import { HabitFriends, HabitInvites } from '@/features/social/together';
import { haptic } from '@/hooks/haptics';
import { useNow } from '@/hooks/use-now';
import { useFormat, useT } from '@/i18n';
import { addDays, range } from '@/lib/date';
import { alive, byOrder } from '@/lib/day';
import { habitCount, habitLevel, habitRate, habitStreak, isScheduled } from '@/lib/stats';
import { tapHabit } from '@/stores/actions';
import { useData } from '@/stores/data';
import { openSheet } from '@/stores/ui';
import { useLayout, useTheme } from '@/theme';
import type { DateKey, Habit } from '@/types';

export default function HabitsScreen() {
  const t = useT();
  const habits = useData((s) => s.tables.habits);
  const list = alive(habits).sort(byOrder);
  const { today } = useNow();
  const { isPhone } = useLayout();
  const add = () => openSheet({ name: 'habit' });

  return (
    <Screen
      title={t('habits')}
      lead={t('habitsLead')}
      actions={isPhone ? <IconButton name="plus" size={22} label={t('newHabit')} onPress={add} /> : <Button small icon="plus" label={t('newHabit')} onPress={add} />}>
      <GrowTabs value="habits" />
      <HabitInvites />
      {list.length === 0 && (
        <Empty title={t('noHabits')} detail={t('noHabitsHint')} action={<Button icon="plus" label={t('newHabit')} onPress={add} />} />
      )}
      {list.map((habit) => (
        <HabitBlock key={habit.id} habit={habit} today={today} />
      ))}
    </Screen>
  );
}

function HabitBlock({ habit, today }: { habit: Habit; today: DateKey }) {
  const { c, cat } = useTheme();
  const t = useT();
  const f = useFormat();
  const { isPhone } = useLayout();
  const logs = useData((s) => s.tables.habitLogs);
  const color = cat(habit.color);
  const streak = habitStreak(habit, logs, today);
  const rate = habitRate(habit, logs, today);
  const week = range(addDays(today, -6), 7);

  return (
    <View style={[styles.block, { borderTopColor: c.line }]}>
      <View style={[styles.top, isPhone && { flexWrap: 'wrap' }]}>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={`${habit.title}, ${t('edit')}`}
          onPress={() => openSheet({ name: 'habit', habitId: habit.id })}
          style={{ flex: 1, minWidth: 180, gap: 2, borderRadius: 6 }}>
          <Text variant="heading">{habit.title}</Text>
          <Text variant="small" tone="ink3" tabular>
            {[
              f.weekdays(habit.weekdays),
              habit.target > 1 && t('timesADay', { count: habit.target }),
              streak > 0 && t('streak', { count: streak }),
              rate !== null && t('rate30', { rate: Math.round(rate * 100) }),
            ]
              .filter(Boolean)
              .join(' · ')}
          </Text>
        </Pressable>
        <View style={{ flexDirection: 'row', gap: isPhone ? 10 : 8 }}>
          {week.map((date) => {
            const count = habitCount(logs, habit.id, date);
            const planned = isScheduled(habit, date);
            return (
              <Pressable
                key={date}
                accessibilityRole="button"
                accessibilityLabel={`${habit.title}, ${f.date(date, 'long')}, ${t('doneOf', { done: count, total: habit.target })}`}
                onPress={() => {
                  haptic.tick();
                  tapHabit(habit.id, date);
                }}
                style={[styles.day, !planned && !count && { opacity: 0.35 }]}>
                <Text variant="micro" tone={date === today ? 'accent' : 'ink3'}>
                  {f.weekday(date)}
                </Text>
                <Check done={count >= habit.target} color={color} size={26} />
                {habit.target > 1 && (
                  <Text variant="micro" tone="ink3" tabular>
                    {count}/{habit.target}
                  </Text>
                )}
              </Pressable>
            );
          })}
        </View>
      </View>
      <HabitFriends habit={habit} week={week} gap={isPhone ? 10 : 8} />
      <Heatmap
        color={color}
        level={(d) => habitLevel(habit, logs, d)}
        describe={(d) => t('doneOf', { done: habitCount(logs, habit.id, d), total: habit.target })}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  block: { borderTopWidth: 1, paddingTop: 20, paddingBottom: 24, gap: 18 },
  top: { flexDirection: 'row', alignItems: 'center', gap: 14 },
  day: { alignItems: 'center', gap: 5, borderRadius: 6 },
});
