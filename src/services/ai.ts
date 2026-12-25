import { FunctionsHttpError } from '@supabase/supabase-js';

import { nowMinutes, todayKey } from '@/lib/date';
import { alive } from '@/lib/day';
import type { ParsedTask } from '@/lib/planner/parse';
import { getTables } from '@/stores/data';
import { useSession } from '@/stores/session';
import { useSettings } from '@/stores/settings';
import type { DateKey, Goal, Milestone } from '@/types';
import type { Move } from '@/lib/planner/rebalance';

import { supabase } from './supabase';

/** Claude runs on the server, so the AI planner needs a signed-in account. */
export const usePlannerReady = () => useSession((s) => s.status === 'signedIn');

export class PlannerError extends Error {
  constructor(readonly kind: 'limit' | 'offline' | 'failed') {
    super(kind);
  }
}
export const plannerErrorKey = (error: unknown) =>
  error instanceof PlannerError && error.kind !== 'failed'
    ? error.kind === 'limit'
      ? ('aiLimit' as const)
      : ('aiOffline' as const)
    : ('aiFailed' as const);

async function call<T>(body: object): Promise<T> {
  if (!supabase) throw new PlannerError('failed');
  const { data, error } = await supabase.functions.invoke<T>('ai-planner', {
    body: { ...body, today: todayKey(), now: nowMinutes(), language: useSettings.getState().language },
  });
  if (error) {
    if (error instanceof FunctionsHttpError)
      throw new PlannerError((error.context as Response).status === 429 ? 'limit' : 'failed');
    throw new PlannerError('offline');
  }
  if (!data) throw new PlannerError('failed');
  return data;
}

const isDate = (s: string | null): s is DateKey => !!s && /^\d{4}-\d{2}-\d{2}$/.test(s) && !Number.isNaN(Date.parse(s));

/** Reads free-form text, including things the on-device parser cannot. */
export async function planText(text: string): Promise<ParsedTask[]> {
  const categories = alive(getTables().categories).map((c) => c.name);
  const { tasks } = await call<{ tasks: ParsedTask[] }>({ action: 'parse', text, categories });
  return tasks
    .filter((task) => task.title.trim())
    .map((task) => ({ ...task, date: isDate(task.date) ? task.date : null }));
}

export async function breakdownGoal(
  goal: Goal,
  steps: Milestone[],
  today: DateKey,
): Promise<{ title: string; dueDate: DateKey | null }[]> {
  const result = await call<{ steps: { title: string; dueDate: string | null }[] }>({
    action: 'breakdown',
    goal: { title: goal.title, why: goal.why, dueDate: goal.dueDate },
    existing: steps.map((s) => s.title),
  });
  return result.steps.map((s) => ({
    title: s.title,
    dueDate: isDate(s.dueDate) && s.dueDate >= today && (!goal.dueDate || s.dueDate <= goal.dueDate) ? s.dueDate : null,
  }));
}

/**
 * Lets Claude choose an order for work the scheduler has already found room for. It only ranks; the
 * times still come from the on-device scheduler, so a suggestion can never overlap anything.
 */
export async function rankMoves(moves: Move[]): Promise<{ order: string[]; note: string }> {
  const { goals, categories } = getTables();
  return call({
    action: 'rank',
    tasks: moves.map((m) => ({
      id: m.item.key,
      title: m.item.task.title,
      note: m.item.task.note.slice(0, 200),
      plannedFor: m.item.date,
      minutes: m.duration,
      category: categories[m.item.task.categoryId]?.name ?? null,
      goal: m.item.task.goalId ? (goals[m.item.task.goalId]?.title ?? null) : null,
      goalDue: m.item.task.goalId ? (goals[m.item.task.goalId]?.dueDate ?? null) : null,
    })),
  });
}
