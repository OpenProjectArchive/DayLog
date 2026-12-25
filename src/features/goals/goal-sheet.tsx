import { useState } from 'react';
import { View } from 'react-native';

import { ColorPicker } from '@/components/color-picker';
import { Button } from '@/components/ui/button';
import { Chip, Field, Row } from '@/components/ui/controls';
import { Sheet } from '@/components/ui/sheet';
import { Text } from '@/components/ui/text';
import { MonthPicker } from '@/features/calendar/month-picker';
import { useFormat, useT } from '@/i18n';
import { todayKey } from '@/lib/date';
import { alive, byOrder } from '@/lib/day';
import { removeGoal } from '@/stores/actions';
import { insert, nextOrder, update, useData } from '@/stores/data';
import { closeSheet, showToast } from '@/stores/ui';
import { type, useTheme, type CategoryColor } from '@/theme';

export function GoalSheet({ goalId }: { goalId?: string }) {
  const { c, cat } = useTheme();
  const t = useT();
  const f = useFormat();
  const goal = useData((s) => (goalId ? s.tables.goals[goalId] : undefined));
  const table = useData((s) => s.tables.categories);
  const categories = alive(table).sort(byOrder);
  const [draft, setDraft] = useState({
    title: goal?.title ?? '',
    why: goal?.why ?? '',
    color: goal?.color ?? ('periwinkle' as CategoryColor),
    categoryId: goal?.categoryId ?? null,
    dueDate: goal?.dueDate ?? null,
  });
  const [picking, setPicking] = useState(false);
  const set = (patch: Partial<typeof draft>) => setDraft((d) => ({ ...d, ...patch }));

  const save = (close: () => void) => {
    const fields = { ...draft, title: draft.title.trim(), why: draft.why.trim() };
    if (!fields.title) return;
    if (goal) update('goals', goal.id, fields);
    else insert('goals', { ...fields, startDate: todayKey(), order: nextOrder('goals') });
    close();
  };

  return (
    <Sheet
      title={goal ? t('editGoal') : t('newGoal')}
      onClosed={closeSheet}
      footer={(close) => (
        <>
          {goal && (
            <Button
              kind="danger"
              label={t('delete')}
              onPress={() => {
                showToast(t('deleted'), removeGoal(goal.id));
                close();
              }}
            />
          )}
          <View style={{ flex: 1 }} />
          <Button label={goal ? t('save') : t('add')} disabled={!draft.title.trim()} onPress={() => save(close)} style={{ minWidth: 110 }} />
        </>
      )}>
      {() => (
        <>
          <Field
            placeholder={t('goalPlaceholder')}
            value={draft.title}
            onChangeText={(title) => set({ title })}
            autoFocus={!goal}
            inputStyle={[type.heading, { minHeight: 52 }]}
          />
          <Field label={t('why')} placeholder={t('whyPlaceholder')} value={draft.why} onChangeText={(why) => set({ why })} multiline />
          <View>
            <Row
              icon="calendar"
              title={draft.dueDate ? t('until', { date: f.date(draft.dueDate, 'long') }) : t('noDeadline')}
              onPress={() => setPicking(!picking)}
              right={draft.dueDate ? <Button small kind="plain" label={t('clear')} onPress={() => set({ dueDate: null })} /> : undefined}
            />
            {picking && (
              <View style={{ backgroundColor: c.canvas, borderRadius: 12, padding: 10 }}>
                <MonthPicker
                  value={draft.dueDate}
                  onChange={(dueDate) => {
                    set({ dueDate });
                    setPicking(false);
                  }}
                />
              </View>
            )}
          </View>
          <ColorPicker value={draft.color} onChange={(color) => set({ color })} />
          <View style={{ gap: 9 }}>
            <Text variant="smallStrong" tone="ink2">
              {t('goalCategory')}
            </Text>
            <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 7 }}>
              {categories.map((k) => (
                <Chip
                  key={k.id}
                  label={k.name}
                  color={cat(k.color)}
                  selected={draft.categoryId === k.id}
                  onPress={() => set({ categoryId: draft.categoryId === k.id ? null : k.id })}
                />
              ))}
            </View>
          </View>
        </>
      )}
    </Sheet>
  );
}
