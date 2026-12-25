import { describe, expect, it } from 'vitest';

import { addMonths, monthGrid, startOfWeek } from '@/lib/date';
import { freeSlots, itemsByDate, itemsOn, layoutBlocks, occurrenceId, overdueItems } from '@/lib/day';
import { nextOccurrence, occursOn } from '@/lib/recurrence';
import type { Recurrence } from '@/types';

import { make, tables } from './factory';

const rule = (patch: Partial<Recurrence>): Recurrence => ({
  freq: 'daily', interval: 1, weekdays: [], until: null, ...patch,
});

describe('dates', () => {
  it('clamps month arithmetic to the last day', () => {
    expect(addMonths('2026-01-31', 1)).toBe('2026-02-28');
    expect(addMonths('2026-12-24', 1)).toBe('2027-01-24');
    expect(addMonths('2026-01-15', -1)).toBe('2025-12-15');
  });
  it('builds whole weeks around a month', () => {
    const grid = monthGrid('2026-12-24', 1);
    expect(grid[0]).toBe('2026-11-30');
    expect(grid.at(-1)).toBe('2027-01-03');
    expect(monthGrid('2026-02-10', 0)).toHaveLength(28);
  });
  it('respects the first day of the week', () => {
    expect(startOfWeek('2026-12-27', 1)).toBe('2026-12-21');
    expect(startOfWeek('2026-12-27', 0)).toBe('2026-12-27');
  });
});

describe('recurrence', () => {
  it('repeats on chosen weekdays, every other week', () => {
    const r = rule({ freq: 'weekly', interval: 2, weekdays: [1, 3] });
    const on = (d: string) => occursOn(r, '2026-12-07', d);
    expect([on('2026-12-07'), on('2026-12-09'), on('2026-12-14'), on('2026-12-21')]).toEqual([true, true, false, true]);
  });
  it('puts a rule for the 31st on the last day of short months', () => {
    const r = rule({ freq: 'monthly' });
    expect(occursOn(r, '2026-01-31', '2026-02-28')).toBe(true);
    expect(occursOn(r, '2026-01-31', '2026-03-31')).toBe(true);
    expect(occursOn(r, '2026-01-31', '2026-03-28')).toBe(false);
  });
  it('stops after the until date', () => {
    const r = rule({ until: '2026-12-25' });
    expect(occursOn(r, '2026-12-24', '2026-12-25')).toBe(true);
    expect(nextOccurrence(r, '2026-12-24', '2026-12-26')).toBeNull();
  });
});

describe('days', () => {
  const repeating = make('tasks', 'r', { date: '2026-12-01', start: 540, recurrence: rule({}) });

  it('applies per-day changes to repeating tasks only on that day', () => {
    const data = tables({
      tasks: [repeating],
      occurrences: [
        make('occurrences', occurrenceId('r', '2026-12-24'), { taskId: 'r', doneAt: 'x', start: 600 }),
        make('occurrences', occurrenceId('r', '2026-12-25'), { taskId: 'r', date: '2026-12-25', skipped: true }),
      ],
    });
    expect(itemsOn(data, '2026-12-24')[0]).toMatchObject({ done: true, start: 600, duration: 60 });
    expect(itemsOn(data, '2026-12-25')).toHaveLength(0);
    expect(itemsOn(data, '2026-12-26')[0]).toMatchObject({ done: false, start: 540 });
  });
  it('gives the same answer one day at a time or in bulk', () => {
    const data = tables({ tasks: [repeating, make('tasks', 'a'), make('tasks', 'b', { start: 480 })] });
    const bulk = itemsByDate(data, ['2026-12-23', '2026-12-24']);
    expect(bulk['2026-12-24']).toEqual(itemsOn(data, '2026-12-24'));
    expect(bulk['2026-12-24']!.map((i) => i.task.id)).toEqual(['b', 'r', 'a']);
  });
  it('lists only unfinished one-off tasks as overdue', () => {
    const data = tables({
      tasks: [
        repeating,
        make('tasks', 'old', { date: '2026-12-20' }),
        make('tasks', 'done', { date: '2026-12-20', doneAt: 'x' }),
        make('tasks', 'gone', { date: '2026-12-20', deletedAt: 'x' }),
      ],
    });
    expect(overdueItems(data, '2026-12-24').map((i) => i.task.id)).toEqual(['old']);
  });
  it('sets overlapping blocks side by side and leaves others full width', () => {
    const placed = layoutBlocks([
      { id: 'a', start: 540, duration: 60 },
      { id: 'b', start: 570, duration: 60 },
      { id: 'c', start: 700, duration: 30 },
    ]);
    expect(placed.map((p) => [p.item.id, p.column, p.columns])).toEqual([['a', 0, 2], ['b', 1, 2], ['c', 0, 1]]);
  });
  it('finds the gaps in a day', () => {
    const slots = freeSlots([{ start: 600, duration: 60 }], [{ start: 630, duration: 90 }], 540, 780);
    expect(slots).toEqual([{ start: 540, end: 600 }, { start: 720, end: 780 }]);
  });
});
