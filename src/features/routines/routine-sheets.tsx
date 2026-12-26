import { useState } from 'react';
import { StyleSheet, TextInput, View } from 'react-native';

import { Button, IconButton } from '@/components/ui/button';
import { Chip, Empty, Field, Row, Toggle } from '@/components/ui/controls';
import { Icon } from '@/components/ui/icon';
import { Pressable } from '@/components/ui/pressable';
import { ReorderList } from '@/components/ui/reorder-list';
import { Sheet } from '@/components/ui/sheet';
import { Text } from '@/components/ui/text';
import { categoryIdFor } from '@/features/planner/composer';
import { NewCategory } from '@/features/settings/new-category';
import { TimeField } from '@/features/tasks/time-field';
import { haptic } from '@/hooks/haptics';
import { useFormat, useT } from '@/i18n';
import { todayKey } from '@/lib/date';
import { alive, byOrder } from '@/lib/day';
import { newId } from '@/lib/id';
import { parseTask } from '@/lib/planner/parse';
import { keepFocus } from '@/lib/pointer';
import { applyRoutine, categoryNamed, defaultCategoryId, routineItemsFrom } from '@/stores/actions';
import { insert, nextOrder, remove, reorder, update, useData } from '@/stores/data';
import { closeSheet, openSheet, showToast } from '@/stores/ui';
import { type, useTheme } from '@/theme';
import type { DateKey, RoutineItem } from '@/types';

const DURATIONS = [10, 15, 30, 45, 60, 90];

/** Pick a routine for the day, or go on to write one. */
export function RoutinesSheet({ date }: { date: DateKey }) {
  const { c } = useTheme();
  const t = useT();
  const f = useFormat();
  const table = useData((s) => s.tables.routines);
  const routines = alive(table).sort(byOrder);
  const dayHasTasks = useData(() => routineItemsFrom(date).length > 0);

  return (
    <Sheet
      title={t('routines')}
      onClosed={closeSheet}
      footer={() => (
        <>
          {dayHasTasks && (
            <Button
              kind="plain"
              label={t('routineFromDay')}
              onPress={() => openSheet({ name: 'routine', date, items: routineItemsFrom(date) })}
              style={{ flexShrink: 1 }}
            />
          )}
          <View style={{ flex: 1 }} />
          <Button icon="plus" label={t('newRoutine')} onPress={() => openSheet({ name: 'routine', date })} />
        </>
      )}>
      {(close) =>
        routines.length ? (
          <View style={{ gap: 10 }}>
            <Text variant="small" tone="ink3">
              {t('routinesHint', { date: f.date(date, 'short') })}
            </Text>
            <ReorderList items={routines} rowHeight={66} nameOf={(r) => r.title} onReorder={(ids) => reorder('routines', ids)}>
              {(routine) => (
                <View style={styles.routine}>
                  <Pressable
                    accessibilityRole="button"
                    accessibilityLabel={`${routine.title}, ${t('edit')}`}
                    onPress={() => openSheet({ name: 'routine', date, routineId: routine.id })}
                    style={({ hovered }) => [styles.routineText, hovered && { backgroundColor: c.hover }]}>
                    <Text variant="bodyStrong" numberOfLines={1}>
                      {routine.title}
                    </Text>
                    <Text variant="small" tone="ink3" numberOfLines={1}>
                      {routine.items.map((i) => i.title).join(', ') || t('emptyRoutine')}
                    </Text>
                  </Pressable>
                  <Button
                    small
                    kind="secondary"
                    label={t('putIn', { count: routine.items.length })}
                    disabled={!routine.items.length}
                    onPress={() => {
                      const { added, undo } = applyRoutine(routine.id, date);
                      if (added) haptic.done();
                      showToast(
                        added ? t('routineAdded', { count: added, date: f.date(date, 'short') }) : t('routineThere'),
                        added ? undo : undefined,
                      );
                      close();
                    }}
                  />
                </View>
              )}
            </ReorderList>
          </View>
        ) : (
          <Empty title={t('noRoutines')} detail={t('noRoutinesHint')} />
        )
      }
    </Sheet>
  );
}

export function RoutineSheet({ date, routineId, items: given }: { date: DateKey; routineId?: string; items?: RoutineItem[] }) {
  const { c, cat, accent } = useTheme();
  const t = useT();
  const f = useFormat();
  const routine = useData((s) => (routineId ? s.tables.routines[routineId] : undefined));
  const table = useData((s) => s.tables.categories);
  const categories = alive(table).sort(byOrder);
  const [title, setTitle] = useState(routine?.title ?? '');
  const [items, setItems] = useState<RoutineItem[]>(routine?.items ?? given ?? []);
  const [text, setText] = useState('');
  const [openId, setOpenId] = useState<string | null>(null);
  const open = items.find((i) => i.id === openId);
  const change = (id: string, patch: Partial<RoutineItem>) =>
    setItems((list) => list.map((i) => (i.id === id ? { ...i, ...patch } : i)));

  /** "7am stretching 15 minutes" is understood here as it is in the quick entry. */
  const withTyped = () => {
    if (!text.trim()) return items;
    const parsed = parseTask(text, { today: todayKey(), categories: categories.map((k) => k.name) });
    return [
      ...items,
      {
        id: newId(),
        title: parsed.title || text.trim(),
        categoryId: categoryIdFor(parsed.category) ?? items.at(-1)?.categoryId ?? defaultCategoryId(),
        start: parsed.start,
        duration: parsed.duration ?? 30,
      },
    ];
  };
  const add = () => {
    setItems(withTyped());
    setText('');
  };

  const save = (close: () => void) => {
    const list = withTyped().flatMap((i) => (i.title.trim() ? [{ ...i, title: i.title.trim() }] : []));
    const fields = { title: title.trim() || t('routine'), items: list };
    if (routine) update('routines', routine.id, fields);
    else insert('routines', { ...fields, order: nextOrder('routines') });
    close();
  };

  return (
    <Sheet
      title={routine ? t('editRoutine') : t('newRoutine')}
      onClosed={() => openSheet({ name: 'routines', date })}
      footer={(close) => (
        <>
          {routine && (
            <Button
              kind="danger"
              label={t('delete')}
              onPress={() => {
                const undo = remove('routines', routine.id);
                openSheet({ name: 'routines', date });
                showToast(t('deleted'), undo);
              }}
            />
          )}
          <View style={{ flex: 1 }} />
          <Button
            label={t('save')}
            disabled={!items.length && !text.trim()}
            onPress={() => save(close)}
            style={{ minWidth: 110 }}
          />
        </>
      )}>
      {() => (
        <>
          <Field
            placeholder={t('routinePlaceholder')}
            value={title}
            onChangeText={setTitle}
            autoFocus={!routine && !given}
            maxLength={60}
            inputStyle={[type.heading, { minHeight: 52 }]}
          />
          <View>
            <ReorderList
              items={items}
              rowHeight={48}
              nameOf={(i) => i.title}
              onReorder={(ids) => setItems(ids.map((id) => items.find((i) => i.id === id)!))}>
              {(item) => (
                <View style={styles.item}>
                  <Pressable
                    accessibilityRole="button"
                    accessibilityLabel={`${item.title}, ${t('edit')}`}
                    accessibilityState={{ expanded: item.id === openId }}
                    aria-expanded={item.id === openId}
                    onPress={() => setOpenId(item.id === openId ? null : item.id)}
                    style={({ hovered }) => [
                      styles.itemText,
                      hovered && { backgroundColor: c.hover },
                      item.id === openId && { backgroundColor: accent.soft },
                    ]}>
                    <View style={[styles.mark, { backgroundColor: cat(table[item.categoryId]?.color) }]} />
                    <Text variant="bodyMedium" numberOfLines={1} style={{ flex: 1 }}>
                      {item.title}
                    </Text>
                    <Text variant="small" tone="ink3" tabular>
                      {item.start === null ? '' : f.timeRange(item.start, item.duration)}
                    </Text>
                  </Pressable>
                  <IconButton
                    name="close"
                    size={15}
                    color={c.ink3}
                    label={`${item.title}, ${t('remove')}`}
                    onPress={() => setItems(items.filter((i) => i.id !== item.id))}
                  />
                </View>
              )}
            </ReorderList>
            <View style={styles.add}>
              <Icon name="plus" size={16} color={c.ink3} weight={2} />
              <TextInput
                accessibilityLabel={t('addRoutineItem')}
                placeholder={t('routineItemPlaceholder')}
                placeholderTextColor={c.ink3}
                value={text}
                onChangeText={setText}
                {...keepFocus}
                returnKeyType="done"
                onSubmitEditing={add}
                selectionColor={accent.mark}
                style={[type.body, styles.input, { color: c.ink }]}
              />
              {text.trim() ? <Button small kind="plain" label={t('add')} onPress={add} /> : null}
            </View>
          </View>

          {open && (
            <View style={[styles.editor, { backgroundColor: c.canvas }]}>
              <Field value={open.title} accessibilityLabel={t('taskPlaceholder')} onChangeText={(v) => change(open.id, { title: v })} />
              <View style={styles.wrap}>
                {categories.map((k) => (
                  <Chip
                    key={k.id}
                    label={k.name}
                    color={cat(k.color)}
                    selected={open.categoryId === k.id}
                    onPress={() => change(open.id, { categoryId: k.id })}
                  />
                ))}
                <NewCategory onAdd={(name) => change(open.id, { categoryId: categoryNamed(name).id })} />
              </View>
              <Row
                icon="clock"
                title={t('time')}
                right={
                  <Toggle label={t('time')} value={open.start !== null} onChange={(on) => change(open.id, { start: on ? 480 : null })} />
                }
              />
              {open.start !== null && (
                <>
                  <TimeField label={t('startTime')} value={open.start} onChange={(start) => change(open.id, { start })} />
                  <View style={styles.wrap}>
                    {[...new Set([...DURATIONS, open.duration])].sort((a, b) => a - b).map((m) => (
                      <Chip key={m} label={f.duration(m)} selected={open.duration === m} onPress={() => change(open.id, { duration: m })} />
                    ))}
                  </View>
                </>
              )}
            </View>
          )}
        </>
      )}
    </Sheet>
  );
}

const styles = StyleSheet.create({
  routine: { flex: 1, flexDirection: 'row', alignItems: 'center', gap: 8 },
  routineText: { flex: 1, gap: 2, paddingVertical: 9, paddingHorizontal: 8, marginLeft: -8, borderRadius: 8 },
  item: { flex: 1, flexDirection: 'row', alignItems: 'center', gap: 2 },
  itemText: { flex: 1, flexDirection: 'row', alignItems: 'center', gap: 12, minHeight: 40, paddingHorizontal: 8, marginLeft: -8, borderRadius: 8 },
  mark: { width: 10, height: 10, borderRadius: 3.5 },
  add: { flexDirection: 'row', alignItems: 'center', gap: 9, minHeight: 48 },
  input: { flex: 1, minWidth: 0, paddingVertical: 10, outlineWidth: 0 },
  editor: { borderRadius: 12, padding: 14, gap: 12 },
  wrap: { flexDirection: 'row', flexWrap: 'wrap', gap: 7 },
});
