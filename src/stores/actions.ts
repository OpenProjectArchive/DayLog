import { addDays, todayKey } from '@/lib/date';
import { alive, byOrder, habitLogId, itemsOn, occurrenceId } from '@/lib/day';
import { habitCount } from '@/lib/stats';
import { categoryColors, type CategoryColor } from '@/theme/tokens';
import type { DateKey, DayItem, Minutes, Occurrence, Reflection, Task } from '@/types';

import { getTables, insert, nextOrder, remove, update, useData } from './data';

export type TaskDraft = Partial<
  Pick<Task, 'note' | 'categoryId' | 'goalId' | 'date' | 'start' | 'duration' | 'recurrence' | 'reminder'>
> & { title: string };

export function defaultCategoryId(): string {
  const first = alive(getTables().categories).sort(byOrder)[0];
  return (
    first?.id ??
    insert('categories', { name: 'Daylog', color: 'lilac', order: 1, visibility: 'private' }).id
  );
}

export const addTask = (draft: TaskDraft) =>
  insert('tasks', {
    note: '',
    goalId: null,
    date: null,
    start: null,
    duration: 60,
    recurrence: null,
    reminder: null,
    ...draft,
    categoryId: draft.categoryId ?? defaultCategoryId(),
    doneAt: null,
    order: nextOrder('tasks'),
  });

function changeOccurrence(item: DayItem, patch: Partial<Occurrence>) {
  const id = occurrenceId(item.task.id, item.date);
  const existing = getTables().occurrences[id];
  const base =
    existing && !existing.deletedAt
      ? existing
      : { doneAt: null, skipped: false, start: null, duration: null };
  insert(
    'occurrences',
    {
      doneAt: base.doneAt,
      skipped: base.skipped,
      start: base.start,
      duration: base.duration,
      ...patch,
      taskId: item.task.id,
      date: item.date,
    },
    id,
  );
}

export function toggleDone(item: DayItem) {
  const doneAt = item.done ? null : new Date().toISOString();
  if (item.repeating) changeOccurrence(item, { doneAt });
  else update('tasks', item.task.id, { doneAt });
}

/** Moves an item in time. A repeating task changes only on this day; its rule stays as it was. */
export function moveItem(
  item: DayItem,
  to: { date?: DateKey; start?: Minutes | null; duration?: Minutes },
) {
  const date = to.date ?? item.date;
  const start = to.start === undefined ? item.start : to.start;
  const duration = to.duration ?? item.duration;

  if (!item.repeating) {
    update('tasks', item.task.id, { date, start, duration });
    return;
  }
  if (date === item.date && start !== null) {
    changeOccurrence(item, { start, duration });
    return;
  }
  changeOccurrence(item, { skipped: true });
  addTask({
    title: item.task.title,
    note: item.task.note,
    categoryId: item.task.categoryId,
    goalId: item.task.goalId,
    reminder: item.task.reminder,
    date,
    start,
    duration,
  });
}

export function skipItem(item: DayItem): () => void {
  changeOccurrence(item, { skipped: true });
  return () => changeOccurrence(item, { skipped: false });
}

export function stopRepeating(item: DayItem): () => void {
  const { recurrence, date } = item.task;
  if (!recurrence || !date) return () => {};
  if (item.date <= date) return remove('tasks', item.task.id);
  update('tasks', item.task.id, { recurrence: { ...recurrence, until: addDays(item.date, -1) } });
  return () => update('tasks', item.task.id, { recurrence });
}

/** Tapping counts up to the target, then starts over. */
export function tapHabit(habitId: string, date: DateKey) {
  const { habits, habitLogs } = getTables();
  const habit = habits[habitId];
  if (!habit) return;
  const count = habitCount(habitLogs, habitId, date);
  insert(
    'habitLogs',
    { habitId, date, count: count >= habit.target ? 0 : count + 1 },
    habitLogId(habitId, date),
  );
}

/** The first colour no category uses yet; once all are taken, they come round again. */
export const freshColor = (used: CategoryColor[]) =>
  categoryColors.find((color) => !used.includes(color)) ?? categoryColors[used.length % categoryColors.length]!;

/** Finds a category by name, or makes it. */
export function categoryNamed(name: string) {
  const list = alive(getTables().categories);
  return (
    list.find((k) => k.name.toLowerCase() === name.toLowerCase()) ?? addCategory(name, freshColor(list.map((k) => k.color)))
  );
}

export function addCategory(name: string, color: CategoryColor) {
  return insert('categories', { name, color, order: nextOrder('categories'), visibility: 'private' });
}

/** Deletes a category and hands its tasks and goals to another one. */
export function removeCategory(id: string, moveTo: string): () => void {
  const moved = alive(getTables().tasks).filter((t) => t.categoryId === id);
  const goals = alive(getTables().goals).filter((g) => g.categoryId === id);
  for (const task of moved) update('tasks', task.id, { categoryId: moveTo });
  for (const goal of goals) update('goals', goal.id, { categoryId: moveTo });
  const undo = remove('categories', id);
  return () => {
    undo();
    for (const task of moved) update('tasks', task.id, { categoryId: id });
    for (const goal of goals) update('goals', goal.id, { categoryId: id });
  };
}

export function removeGoal(id: string): () => void {
  const linked = alive(getTables().tasks).filter((t) => t.goalId === id);
  for (const task of linked) update('tasks', task.id, { goalId: null });
  const steps = alive(getTables().milestones).filter((m) => m.goalId === id);
  const undoSteps = remove('milestones', ...steps.map((m) => m.id));
  const undoGoal = remove('goals', id);
  return () => {
    undoGoal();
    undoSteps();
    for (const task of linked) update('tasks', task.id, { goalId: id });
  };
}

/** Turns a goal step into a task on its due date, linked back to the goal. */
export function scheduleMilestone(milestoneId: string) {
  const { milestones, goals } = getTables();
  const step = milestones[milestoneId];
  const goal = step && goals[step.goalId];
  if (!step || !goal) return;
  addTask({
    title: step.title,
    goalId: goal.id,
    categoryId: goal.categoryId ?? undefined,
    date: step.dueDate ?? todayKey(),
  });
}

export function saveReflection(
  date: DateKey,
  patch: Partial<Pick<Reflection, 'mood' | 'good' | 'hard' | 'tomorrow'>>,
) {
  const existing = getTables().reflections[date];
  const base =
    existing && !existing.deletedAt
      ? existing
      : { mood: null, good: '', hard: '', tomorrow: '', tomorrowTaskId: null };
  insert(
    'reflections',
    {
      mood: base.mood,
      good: base.good,
      hard: base.hard,
      tomorrow: base.tomorrow,
      tomorrowTaskId: base.tomorrowTaskId,
      ...patch,
      date,
    },
    date,
  );
}

/** "One thing for tomorrow" becomes a real task the next day; editing the line edits that task. */
export function commitTomorrow(date: DateKey) {
  const entry = getTables().reflections[date];
  if (!entry || entry.deletedAt) return;
  const title = entry.tomorrow.trim();
  const task = entry.tomorrowTaskId ? getTables().tasks[entry.tomorrowTaskId] : undefined;
  const live = task && !task.deletedAt ? task : undefined;
  if (live) {
    if (!title) remove('tasks', live.id);
    else if (live.title !== title) update('tasks', live.id, { title });
    if (!title) update('reflections', date, { tomorrowTaskId: null });
    return;
  }
  // A task the user deleted on purpose is not brought back by the same words.
  if (!title || (task && task.title === title)) return;
  const created = addTask({ title, date: addDays(date, 1) });
  update('reflections', date, { tomorrowTaskId: created.id });
}

export const itemsFor = (date: DateKey) => itemsOn(useData.getState().tables, date);
