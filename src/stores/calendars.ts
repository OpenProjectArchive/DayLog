import { create } from 'zustand';
import { persist } from 'zustand/middleware';

import type { ExternalEvent } from '@/types';

import { appStorage } from './storage';

type CalendarState = {
  /** From the phone's calendar app; refreshed, never edited here. */
  device: ExternalEvent[];
  /** From .ics files. */
  imported: ExternalEvent[];
  events: ExternalEvent[];
};

export const useCalendars = create<CalendarState>()(
  persist((): CalendarState => ({ device: [], imported: [], events: [] }), {
    name: 'daylog.calendars',
    version: 1,
    storage: appStorage<CalendarState>(),
  }),
);

export function setEvents(patch: Partial<Pick<CalendarState, 'device' | 'imported'>>) {
  useCalendars.setState((s) => {
    const next = { device: s.device, imported: s.imported, ...patch };
    return { ...next, events: [...next.device, ...next.imported] };
  });
}
