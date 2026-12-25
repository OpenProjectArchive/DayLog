import type { CategoryColor } from '@/theme/tokens';
import type { DayItem, ExternalEvent, FocusSession, Tables } from '@/types';

/** One half hour: planned work, finished work, or open time. */
export type StripCell = { color: CategoryColor | null; done: boolean };
/** Something finished at a moment, shown as a dot above the bars. */
export type StripDot = { slot: number; color: CategoryColor };
export type Strip = { cells: StripCell[]; dots: StripDot[] };

export const SLOTS = 48;

export function buildStrip(
  items: DayItem[],
  categories: Tables['categories'],
  extra: { events?: ExternalEvent[]; focus?: FocusSession[]; doneTimes?: Record<string, string | null> } = {},
): Strip {
  const cells: StripCell[] = Array.from({ length: SLOTS }, () => ({ color: null, done: false }));
  const dots: StripDot[] = [];
  const paint = (start: number, duration: number, color: CategoryColor, done: boolean) => {
    const from = Math.max(0, Math.floor(start / 30));
    const to = Math.min(SLOTS, Math.ceil((start + duration) / 30));
    for (let i = from; i < to; i++) if (!cells[i]!.done) cells[i] = { color, done };
  };
  const slotOf = (iso: string) => {
    const at = new Date(iso);
    return Math.floor((at.getHours() * 60 + at.getMinutes()) / 30);
  };

  for (const item of items) {
    const color = categories[item.task.categoryId]?.color ?? 'periwinkle';
    if (item.start !== null) paint(item.start, item.duration, color, item.done);
    const doneAt = item.repeating ? extra.doneTimes?.[item.key] : item.task.doneAt;
    if (item.done && doneAt) dots.push({ slot: slotOf(doneAt), color });
  }
  for (const session of extra.focus ?? []) {
    const at = new Date(session.startedAt);
    paint(at.getHours() * 60 + at.getMinutes(), session.seconds / 60, 'periwinkle', true);
  }
  return { cells, dots };
}
