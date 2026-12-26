import { useState } from 'react';
import { Platform, StyleSheet, View } from 'react-native';

import { Button } from '@/components/ui/button';
import { Chip, Field, Row, Toggle } from '@/components/ui/controls';
import { Pressable } from '@/components/ui/pressable';
import { Sheet } from '@/components/ui/sheet';
import { Text } from '@/components/ui/text';
import { MonthPicker } from '@/features/calendar/month-picker';
import { NewCategory } from '@/features/settings/new-category';
import { useFormat, useT } from '@/i18n';
import { nowMinutes, todayKey, weekdayOf } from '@/lib/date';
import { alive, byOrder } from '@/lib/day';
import { addTask, categoryNamed, defaultCategoryId, moveItem, skipItem, stopRepeating } from '@/stores/actions';
import { remove, update, useData } from '@/stores/data';
import { closeSheet, showToast, type SheetName } from '@/stores/ui';
import { type, useTheme } from '@/theme';
import type { Recurrence, Task } from '@/types';

import { TimeField } from './time-field';

const DURATIONS = [15, 30, 45, 60, 90, 120, 180];
const REMINDERS = [0, 5, 10, 30, 60];

type Repeat = 'none' | 'daily' | 'weekdays' | 'weekly' | 'monthly';

function repeatOf(rule: Recurrence | null): Repeat {
  if (!rule) return 'none';
  if (rule.freq !== 'weekly') return rule.freq;
  return rule.interval === 1 && rule.weekdays.join() === '1,2,3,4,5' ? 'weekdays' : 'weekly';
}

export function TaskSheet({ item, preset }: Omit<Extract<SheetName, { name: 'task' }>, 'name'>) {
  const { c, cat, accent } = useTheme();
  const t = useT();
  const f = useFormat();
  const categoryTable = useData((s) => s.tables.categories);
  const goalTable = useData((s) => s.tables.goals);
  const categories = alive(categoryTable).sort(byOrder);
  const goals = alive(goalTable).sort(byOrder);
  const task = item?.task;

  const [draft, setDraft] = useState(() => ({
    title: task?.title ?? '',
    note: task?.note ?? '',
    categoryId: task?.categoryId ?? preset?.categoryId ?? defaultCategoryId(),
    goalId: task?.goalId ?? preset?.goalId ?? null,
    date: item ? item.date : preset?.date === undefined ? todayKey() : preset.date,
    start: item ? item.start : (preset?.start ?? null),
    duration: item?.duration ?? 60,
    recurrence: task?.recurrence ?? null,
    reminder: task?.reminder ?? null,
  }));
  const [picking, setPicking] = useState(false);
  const set = (patch: Partial<typeof draft>) => setDraft((d) => ({ ...d, ...patch }));

  const setRepeat = (repeat: Repeat) => {
    const base = { interval: 1, weekdays: [], until: draft.recurrence?.until ?? null };
    const day = weekdayOf(draft.date ?? todayKey());
    const rule: Record<Repeat, Recurrence | null> = {
      none: null,
      daily: { ...base, freq: 'daily' },
      weekdays: { ...base, freq: 'weekly', weekdays: [1, 2, 3, 4, 5] },
      weekly: { ...base, freq: 'weekly', weekdays: [day] },
      monthly: { ...base, freq: 'monthly' },
    };
    set({ recurrence: rule[repeat], date: draft.date ?? todayKey() });
  };
  const repeat = repeatOf(draft.recurrence);
  const toggleDay = (day: number) => {
    const rule = draft.recurrence;
    if (!rule) return;
    const days = rule.weekdays.includes(day) ? rule.weekdays.filter((d) => d !== day) : [...rule.weekdays, day];
    if (days.length) set({ recurrence: { ...rule, weekdays: days.sort() } });
  };

  const save = (close: () => void) => {
    const title = draft.title.trim();
    if (!title) return;
    const fields = { ...draft, title, reminder: draft.start === null ? null : draft.reminder };
    if (!task || !item) addTask(fields);
    else if (item.repeating && draft.recurrence) {
      // The rule keeps its own first day; choosing another date here moves only this occurrence.
      const { date, start, duration, ...rest } = fields;
      update('tasks', task.id, rest as Partial<Task>);
      if (date !== item.date) moveItem({ ...item, task: { ...task, ...rest } }, { date: date ?? item.date, start, duration });
      else if (start !== item.start || duration !== item.duration) {
        // A day that was already moved on its own keeps being edited on its own.
        const own = item.start !== task.start || item.duration !== task.duration;
        if (own) moveItem(item, { start, duration });
        else update('tasks', task.id, { start, duration });
      }
    } else update('tasks', task.id, fields);
    close();
  };

  return (
    <Sheet
      title={task ? t('editTask') : t('newTask')}
      onClosed={closeSheet}
      footer={(close) => (
        <>
          {item && !item.repeating && (
            <Button
              kind="danger"
              label={t('delete')}
              onPress={() => {
                showToast(t('deleted'), remove('tasks', item.task.id));
                close();
              }}
            />
          )}
          <View style={{ flex: 1 }} />
          <Button label={task ? t('save') : t('add')} disabled={!draft.title.trim()} onPress={() => save(close)} style={{ minWidth: 110 }} />
        </>
      )}>
      {(close) => (
        <>
          <Field
            placeholder={t('taskPlaceholder')}
            value={draft.title}
            onChangeText={(title) => set({ title })}
            autoFocus={!task && Platform.OS !== 'android'}
            returnKeyType="done"
            onSubmitEditing={() => save(close)}
            inputStyle={[type.heading, { minHeight: 52 }]}
          />

          <View style={styles.wrap}>
            {categories.map((category) => (
              <Chip
                key={category.id}
                label={category.name}
                color={cat(category.color)}
                selected={draft.categoryId === category.id}
                onPress={() => set({ categoryId: category.id })}
              />
            ))}
            <NewCategory onAdd={(name) => set({ categoryId: categoryNamed(name).id })} />
          </View>

          <View>
            <Row
              icon="calendar"
              title={draft.date ? f.date(draft.date, 'long') : t('noDate')}
              onPress={() => setPicking(!picking)}
              right={
                draft.date && !draft.recurrence ? (
                  <Button small kind="plain" label={t('clear')} onPress={() => set({ date: null, start: null })} />
                ) : undefined
              }
            />
            {picking && (
              <View style={[styles.picker, { backgroundColor: c.canvas }]}>
                <MonthPicker
                  value={draft.date}
                  onChange={(date) => {
                    set({ date });
                    setPicking(false);
                  }}
                />
              </View>
            )}
            <Row
              icon="clock"
              title={t('time')}
              detail={draft.start === null ? t('noTime') : f.timeRange(draft.start, draft.duration)}
              right={
                <Toggle
                  label={t('time')}
                  value={draft.start !== null}
                  onChange={(on) =>
                    set({
                      start: on ? Math.min(1380, Math.ceil((nowMinutes() + 1) / 30) * 30) : null,
                      date: draft.date ?? todayKey(),
                    })
                  }
                />
              }
            />
            {draft.start !== null && (
              <View style={{ gap: 12, paddingBottom: 8, paddingLeft: 34 }}>
                <TimeField label={t('startTime')} value={draft.start} onChange={(start) => set({ start })} />
                <View style={styles.wrap}>
                  {DURATIONS.map((m) => (
                    <Chip key={m} label={f.duration(m)} selected={draft.duration === m} onPress={() => set({ duration: m })} />
                  ))}
                  {!DURATIONS.includes(draft.duration) && <Chip label={f.duration(draft.duration)} selected onPress={() => {}} />}
                </View>
                <View style={styles.wrap}>
                  <Chip icon="bell" label={t('noReminder')} selected={draft.reminder === null} onPress={() => set({ reminder: null })} />
                  {REMINDERS.map((m) => (
                    <Chip
                      key={m}
                      label={m === 0 ? t('atStart') : t('before', { time: f.duration(m) })}
                      selected={draft.reminder === m}
                      onPress={() => set({ reminder: m })}
                    />
                  ))}
                </View>
              </View>
            )}
          </View>

          <View style={{ gap: 9 }}>
            <Text variant="smallStrong" tone="ink2">
              {t('repeat')}
            </Text>
            <View style={styles.wrap}>
              {(['none', 'daily', 'weekdays', 'weekly', 'monthly'] as const).map((r) => (
                <Chip key={r} label={t(`repeat_${r}`)} selected={repeat === r} onPress={() => setRepeat(r)} />
              ))}
            </View>
            {repeat === 'weekly' && (
              <View style={{ flexDirection: 'row', gap: 6 }}>
                {[1, 2, 3, 4, 5, 6, 0].map((day) => {
                  const on = draft.recurrence!.weekdays.includes(day);
                  return (
                    <Pressable
                      key={day}
                      accessibilityRole="checkbox"
                      accessibilityLabel={f.weekdayName(day)}
                      accessibilityState={{ checked: on }}
                      aria-checked={on}
                      onPress={() => toggleDay(day)}
                      style={[styles.day, { backgroundColor: on ? accent.strong : c.sunken }]}>
                      <Text variant="smallStrong" tone={on ? 'onAccent' : 'ink2'}>
                        {f.weekdayName(day)}
                      </Text>
                    </Pressable>
                  );
                })}
              </View>
            )}
            {item?.repeating && (
              <Text variant="small" tone="ink3">
                {t('repeatNote')}
              </Text>
            )}
          </View>

          {goals.length > 0 && (
            <View style={{ gap: 9 }}>
              <Text variant="smallStrong" tone="ink2">
                {t('goal')}
              </Text>
              <View style={styles.wrap}>
                {goals.map((goal) => (
                  <Chip
                    key={goal.id}
                    label={goal.title}
                    color={cat(goal.color)}
                    selected={draft.goalId === goal.id}
                    onPress={() => set({ goalId: draft.goalId === goal.id ? null : goal.id })}
                  />
                ))}
              </View>
            </View>
          )}

          <Field label={t('note')} multiline value={draft.note} onChangeText={(note) => set({ note })} />

          {item?.repeating && (
            <View>
              <Row
                icon="right"
                title={t('skipOnce')}
                onPress={() => {
                  showToast(t('skipped'), skipItem(item));
                  close();
                }}
              />
              <Row
                icon="trash"
                danger
                title={t('stopRepeat')}
                onPress={() => {
                  showToast(t('deleted'), stopRepeating(item));
                  close();
                }}
              />
            </View>
          )}
        </>
      )}
    </Sheet>
  );
}

const styles = StyleSheet.create({
  wrap: { flexDirection: 'row', flexWrap: 'wrap', gap: 7 },
  picker: { borderRadius: 12, padding: 10, marginVertical: 4 },
  day: { width: 38, height: 38, borderRadius: 10, alignItems: 'center', justifyContent: 'center' },
});
