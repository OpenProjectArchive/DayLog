import { useState } from 'react';
import { StyleSheet, TextInput, View } from 'react-native';
import Animated, { FadeIn, LinearTransition } from 'react-native-reanimated';

import { Screen } from '@/components/screen';
import { Button, IconButton } from '@/components/ui/button';
import { Check } from '@/components/ui/check';
import { Empty } from '@/components/ui/controls';
import { Icon } from '@/components/ui/icon';
import { Pressable } from '@/components/ui/pressable';
import { Text } from '@/components/ui/text';
import { GrowTabs } from '@/features/goals/grow-tabs';
import { GoalTrack } from '@/features/goals/track';
import { TaskRow } from '@/features/tasks/task-row';
import { haptic } from '@/hooks/haptics';
import { useNow } from '@/hooks/use-now';
import { useFormat, useT } from '@/i18n';
import { diffDays } from '@/lib/date';
import { alive, byOrder, resolveItem } from '@/lib/day';
import { spreadDates } from '@/lib/planner/rebalance';
import { keepFocus } from '@/lib/pointer';
import { goalProgress } from '@/lib/stats';
import { breakdownGoal, plannerErrorKey, usePlannerReady } from '@/services/ai';
import { shareMilestone } from '@/services/social';
import { scheduleMilestone } from '@/stores/actions';
import { insert, nextOrder, remove, update, useData } from '@/stores/data';
import { openSheet, showToast } from '@/stores/ui';
import { type, useLayout, useTheme } from '@/theme';
import type { DateKey, DayItem, Goal, Milestone } from '@/types';

export default function GoalsScreen() {
  const t = useT();
  const goals = useData((s) => s.tables.goals);
  const list = alive(goals).sort(byOrder);
  const { today } = useNow();
  const { isPhone } = useLayout();
  const [open, setOpen] = useState<string | null>(list[0]?.id ?? null);
  const add = () => openSheet({ name: 'goal' });

  return (
    <Screen
      title={t('goals')}
      lead={t('goalsLead')}
      actions={isPhone ? <IconButton name="plus" size={22} label={t('newGoal')} onPress={add} /> : <Button small icon="plus" label={t('newGoal')} onPress={add} />}>
      <GrowTabs value="goals" />
      {list.length === 0 && (
        <Empty title={t('noGoals')} detail={t('noGoalsHint')} action={<Button icon="plus" label={t('newGoal')} onPress={add} />} />
      )}
      {list.map((goal) => (
        <GoalBlock key={goal.id} goal={goal} today={today} open={open === goal.id} onToggle={() => setOpen(open === goal.id ? null : goal.id)} />
      ))}
    </Screen>
  );
}

function GoalBlock({ goal, today, open, onToggle }: { goal: Goal; today: DateKey; open: boolean; onToggle: () => void }) {
  const { c, cat } = useTheme();
  const f = useFormat();
  const milestoneTable = useData((s) => s.tables.milestones);
  const tasks = useData((s) => s.tables.tasks);
  const steps = alive(milestoneTable)
    .filter((m) => m.goalId === goal.id)
    .sort(byOrder);
  const progress = goalProgress({ milestones: milestoneTable, tasks }, goal.id);
  const left = goal.dueDate ? diffDays(today, goal.dueDate) : null;

  return (
    <Animated.View layout={LinearTransition.duration(220)} style={[styles.block, { borderTopColor: c.line }]}>
      <Pressable
        accessibilityRole="button"
        accessibilityState={{ expanded: open }}
        aria-expanded={open}
        onPress={onToggle}
        style={{ gap: 14, borderRadius: 6 }}>
        <View style={{ flexDirection: 'row', alignItems: 'flex-start', gap: 16 }}>
          <View style={{ flex: 1, gap: 3 }}>
            <Text variant="title">{goal.title}</Text>
            {!!goal.why && (
              <Text variant="body" tone="ink3" numberOfLines={open ? undefined : 1}>
                {goal.why}
              </Text>
            )}
          </View>
          <View style={{ alignItems: 'flex-end', gap: 1 }}>
            <Text variant="title" tabular>
              {Math.round(progress.ratio * 100)}%
            </Text>
            {left !== null && (
              <Text variant="small" tone={left < 0 ? 'danger' : left <= 7 ? 'peach' : 'ink3'} tabular>
                {f.dday(left)}
              </Text>
            )}
          </View>
        </View>
        <GoalTrack goal={goal} steps={steps} today={today} ratio={progress.ratio} color={cat(goal.color)} />
      </Pressable>
      {open && <GoalDetail goal={goal} steps={steps} today={today} />}
    </Animated.View>
  );
}

function GoalDetail({ goal, steps, today }: { goal: Goal; steps: Milestone[]; today: DateKey }) {
  const { c, cat, accent } = useTheme();
  const t = useT();
  const f = useFormat();
  const tables = useData((s) => s.tables);
  const [title, setTitle] = useState('');
  const [busy, setBusy] = useState(false);
  const aiReady = usePlannerReady();
  const linked = alive(tables.tasks)
    .filter((task) => task.goalId === goal.id && task.date)
    .map((task) => resolveItem(task, task.recurrence ? today : task.date!, tables.occurrences))
    .filter((i): i is DayItem => !!i && (!i.done || i.date >= today))
    .sort((a, b) => a.date.localeCompare(b.date))
    .slice(0, 6);
  const undated = steps.filter((s) => !s.doneAt && !s.dueDate);

  const addStep = (name: string, dueDate: DateKey | null = null) =>
    insert('milestones', { goalId: goal.id, title: name, dueDate, doneAt: null, order: nextOrder('milestones') });

  const submit = () => {
    if (title.trim()) addStep(title.trim());
    setTitle('');
  };

  const spread = () => {
    if (!goal.dueDate) return;
    const dates = spreadDates(today, goal.dueDate, undated.length);
    undated.forEach((step, i) => update('milestones', step.id, { dueDate: dates[i]! }));
    showToast(t('spreadDone'), () => undated.forEach((step) => update('milestones', step.id, { dueDate: null })));
  };

  const breakDown = async () => {
    setBusy(true);
    try {
      const result = await breakdownGoal(goal, steps, today);
      const added = result.map((s) => addStep(s.title, s.dueDate));
      showToast(t('stepsAdded', { count: added.length }), () => remove('milestones', ...added.map((a) => a.id)));
    } catch (error) {
      showToast(t(plannerErrorKey(error)));
    } finally {
      setBusy(false);
    }
  };

  return (
    <Animated.View entering={FadeIn.duration(200)} style={{ marginTop: 18 }}>
      {steps.map((step) => (
        <View key={step.id} style={styles.step}>
          <Pressable
            accessibilityRole="checkbox"
            accessibilityLabel={step.title}
            accessibilityState={{ checked: !!step.doneAt }}
            aria-checked={!!step.doneAt}
            hitSlop={10}
            onPress={() => {
              haptic.done();
              update('milestones', step.id, { doneAt: step.doneAt ? null : new Date().toISOString() });
              if (!step.doneAt) void shareMilestone(goal, step);
            }}>
            <Check quiet done={!!step.doneAt} color={cat(goal.color)} />
          </Pressable>
          <View style={{ flex: 1 }}>
            <Text variant="bodyMedium" tone={step.doneAt ? 'ink3' : 'ink'}>
              {step.title}
            </Text>
            {step.dueDate && (
              <Text variant="small" tone={!step.doneAt && step.dueDate < today ? 'danger' : 'ink3'}>
                {t('until', { date: f.date(step.dueDate, 'short') })}
              </Text>
            )}
          </View>
          {!step.doneAt && (
            <Button
              small
              kind="plain"
              label={t('makeTask')}
              onPress={() => {
                scheduleMilestone(step.id);
                showToast(t('addedTo', { date: f.date(step.dueDate ?? today, 'short') }));
              }}
            />
          )}
          <IconButton
            name="close"
            size={15}
            label={`${step.title}, ${t('delete')}`}
            onPress={() => showToast(t('deleted'), remove('milestones', step.id))}
          />
        </View>
      ))}
      <View style={styles.step}>
        <View style={{ width: 22, alignItems: 'center' }}>
          <Icon name="plus" size={18} color={c.ink3} />
        </View>
        <TextInput
          accessibilityLabel={t('addStep')}
          value={title}
          onChangeText={setTitle}
          onSubmitEditing={submit}
          onBlur={submit}
          {...keepFocus}
          placeholder={t('addStep')}
          placeholderTextColor={c.ink3}
          selectionColor={accent.mark}
          style={[type.body, { flex: 1, color: c.ink, paddingVertical: 10, outlineWidth: 0 }]}
        />
      </View>
      <View style={styles.tools}>
        {aiReady && <Button small kind="secondary" icon="planner" label={t('breakDown')} busy={busy} onPress={breakDown} />}
        {goal.dueDate && goal.dueDate > today && undated.length > 0 && (
          <Button small kind="secondary" icon="calendar" label={t('spreadSteps')} onPress={spread} />
        )}
        <Button small kind="secondary" icon="plus" label={t('addLinkedTask')} onPress={() => openSheet({ name: 'task', preset: { goalId: goal.id, categoryId: goal.categoryId ?? undefined } })} />
        <Button small kind="secondary" icon="edit" label={t('edit')} onPress={() => openSheet({ name: 'goal', goalId: goal.id })} />
      </View>
      {linked.length > 0 && (
        <View style={{ marginTop: 20 }}>
          <Text variant="smallStrong" tone="ink2">
            {t('linkedTasks')}
          </Text>
          {linked.map((item) => (
            <TaskRow key={item.key} item={item} showDate />
          ))}
        </View>
      )}
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  block: { borderTopWidth: 1, paddingTop: 20, paddingBottom: 26 },
  step: { flexDirection: 'row', alignItems: 'center', gap: 12, minHeight: 46 },
  tools: { flexDirection: 'row', flexWrap: 'wrap', gap: 8, marginTop: 10 },
});
