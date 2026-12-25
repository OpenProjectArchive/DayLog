import { useMemo } from 'react';

import { alive, itemsOn, occurrenceId } from '@/lib/day';
import { buildStrip, type Strip } from '@/lib/strip';
import { useCalendars } from '@/stores/calendars';
import { useData } from '@/stores/data';
import type { DateKey } from '@/types';

/** Everything the screens need to draw one day. */
export function useDay(date: DateKey) {
  const tasks = useData((s) => s.tables.tasks);
  const occurrences = useData((s) => s.tables.occurrences);
  const categories = useData((s) => s.tables.categories);
  const focus = useData((s) => s.tables.focusSessions);
  const events = useCalendars((s) => s.events);

  return useMemo(() => {
    const items = itemsOn({ tasks, occurrences }, date);
    const dayEvents = events.filter((e) => e.date === date);
    const strip: Strip = buildStrip(items, categories, {
      focus: alive(focus).filter((s) => s.date === date),
      doneTimes: Object.fromEntries(
        items.map((i) => [i.key, occurrences[occurrenceId(i.task.id, date)]?.doneAt ?? null]),
      ),
    });
    return { items, events: dayEvents, strip, done: items.filter((i) => i.done).length };
  }, [tasks, occurrences, categories, focus, events, date]);
}
