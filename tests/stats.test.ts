import { describe, expect, it } from 'vitest';

import { habitLogId } from '@/lib/day';
import { activeStreak, dayStats, goalProgress, habitLevel, habitRate, habitStreak } from '@/lib/stats';

import { make, tables } from './factory';

const today = '2026-12-24';
const log = (date: string, count = 1) => make('habitLogs', habitLogId('h', date), { date, count });

describe('habits', () => {
  it('does not break a streak before today is over', () => {
    const data = tables({ habitLogs: [log('2026-12-22'), log('2026-12-23')] });
    expect(habitStreak(make('habits', 'h'), data.habitLogs, today)).toBe(2);
  });
  it('skips days the habit is not planned for', () => {
    const habit = make('habits', 'h', { weekdays: [1, 3, 5] });
    const data = tables({ habitLogs: [log('2026-12-18'), log('2026-12-21'), log('2026-12-23')] });
    expect(habitStreak(habit, data.habitLogs, today)).toBe(3);
  });
  it('needs the full target to count a day', () => {
    const habit = make('habits', 'h', { target: 4, startDate: '2026-12-22' });
    const data = tables({ habitLogs: [log('2026-12-22', 4), log('2026-12-23', 2)] });
    expect(habitStreak(habit, data.habitLogs, today)).toBe(0);
    expect(habitLevel(habit, data.habitLogs, '2026-12-23')).toBe(2);
    expect(habitRate(habit, data.habitLogs, today)).toBe(0.5);
  });
});

describe('summaries', () => {
  it('adds up a day', () => {
    const data = tables({
      tasks: [make('tasks', 'a', { doneAt: 'x' }), make('tasks', 'b')],
      habits: [make('habits', 'h')],
      habitLogs: [log(today)],
      focusSessions: [make('focusSessions', 'f', { seconds: 3600 })],
    });
    const [stat] = dayStats(data, [today]);
    expect(stat).toMatchObject({ total: 2, done: 1, habitsDue: 1, habitsMet: 1, focusSeconds: 3600, byCategory: { c1: 1 } });
    expect(activeStreak([stat!])).toBe(1);
  });
  it('measures goals by steps, or by tasks when there are none', () => {
    const tasks = [make('tasks', 'a', { goalId: 'g', doneAt: 'x' }), make('tasks', 'b', { goalId: 'g' })];
    expect(goalProgress(tables({ tasks }), 'g').ratio).toBe(0.5);
    expect(goalProgress(tables({ tasks, milestones: [make('milestones', 'm', { doneAt: 'x' })] }), 'g').ratio).toBe(1);
  });
});
