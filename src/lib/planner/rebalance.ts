import type { DateKey, DayItem, ExternalEvent, Minutes, Tables } from '@/types';

import { addDays, range } from '../date';
import { freeSlots, itemsByDate, overdueItems, type Slot } from '../day';

export type PlanReason = 'overdue' | 'unscheduled' | 'overloaded';

export type Move = {
  item: DayItem;
  toDate: DateKey;
  toStart: Minutes;
  duration: Minutes;
  reason: PlanReason;
};

export type RebalanceInput = {
  tables: Pick<Tables, 'tasks' | 'occurrences' | 'goals' | 'milestones'>;
  events: ExternalEvent[];
  today: DateKey;
  now: Minutes;
  dayStart: Minutes;
  dayEnd: Minutes;
  /** Most planned minutes a single day should hold. */
  capacity: Minutes;
  horizon?: number;
  /** Item keys, most important first. Replaces the default order when given. */
  priority?: string[];
};

const BREAK = 10;
const ceil15 = (m: Minutes) => Math.ceil(m / 15) * 15;

/**
 * Finds times for unfinished work without touching anything already on the clock.
 *
 * Overdue tasks come first (goal deadlines, then age), then today's tasks with no time. Each takes
 * the earliest gap that fits on a day still under capacity. Work that fits nowhere is reported.
 */
export function rebalance(input: RebalanceInput): { moves: Move[]; unplaced: DayItem[] } {
  const { tables, events, today, now, dayStart, dayEnd, capacity, horizon = 7 } = input;
  const days = range(today, horizon);
  const byDate = itemsByDate(tables, days);

  const load = new Map<DateKey, Minutes>();
  const slots = new Map<DateKey, Slot[]>();
  for (const date of days) {
    const open = (byDate[date] ?? []).filter((i) => !i.done);
    const timed = open.filter((i) => i.start !== null);
    // Untimed work on later days still uses up that day; today's is about to be placed below.
    const counted = date === today ? timed : open;
    const dayEvents = events.filter((e) => e.date === date);
    load.set(
      date,
      counted.reduce((sum, i) => sum + i.duration, 0) +
        dayEvents.reduce((sum, e) => sum + (e.start === null ? 0 : e.duration), 0),
    );
    const from = date === today ? Math.max(dayStart, ceil15(now + 5)) : dayStart;
    slots.set(date, freeSlots(timed, dayEvents, from, dayEnd));
  }

  const dueOf = (item: DayItem): DateKey => {
    const goal = item.task.goalId ? tables.goals[item.task.goalId] : undefined;
    return (goal && !goal.deletedAt && goal.dueDate) || '9999-12-31';
  };
  const overdue = overdueItems(tables, today).sort(
    (a, b) => dueOf(a).localeCompare(dueOf(b)) || a.date.localeCompare(b.date),
  );
  const untimed = (byDate[today] ?? [])
    .filter((i) => !i.done && i.start === null)
    .sort((a, b) => dueOf(a).localeCompare(dueOf(b)));

  const queue: { item: DayItem; reason: PlanReason }[] = [
    ...overdue.map((item) => ({ item, reason: 'overdue' as const })),
    ...untimed.map((item) => ({ item, reason: 'unscheduled' as const })),
  ];

  if (input.priority) {
    const rank = new Map(input.priority.map((key, i) => [key, i]));
    queue.sort((a, b) => (rank.get(a.item.key) ?? 999) - (rank.get(b.item.key) ?? 999));
  }

  const moves: Move[] = [];
  const unplaced: DayItem[] = [];

  for (const { item, reason } of queue) {
    const need = Math.max(15, item.duration);
    let placed = false;
    for (const date of days) {
      // Repeating tasks stay on their own day.
      if (item.repeating && date !== item.date) continue;
      const used = load.get(date)!;
      if (used > 0 && used + need > capacity) continue;
      const list = slots.get(date)!;
      const index = list.findIndex((s) => s.end - ceil15(s.start) >= need);
      if (index === -1) continue;

      const slot = list[index]!;
      const start = ceil15(slot.start);
      const rest = { start: start + need + BREAK, end: slot.end };
      list.splice(index, 1, ...(rest.end - rest.start >= 15 ? [rest] : []));
      load.set(date, used + need);
      moves.push({
        item,
        toDate: date,
        toStart: start,
        duration: item.duration,
        reason: reason === 'unscheduled' && date !== today ? 'overloaded' : reason,
      });
      placed = true;
      break;
    }
    if (!placed) unplaced.push(item);
  }
  return { moves, unplaced };
}

/** Even checkpoints between two dates, always finishing on the last one. */
export function spreadDates(from: DateKey, to: DateKey, count: number): DateKey[] {
  if (count <= 0) return [];
  const span = Math.max(0, Math.round((Date.parse(to) - Date.parse(from)) / 86_400_000));
  return Array.from({ length: count }, (_, i) =>
    addDays(from, Math.round((span * (i + 1)) / count)),
  );
}
