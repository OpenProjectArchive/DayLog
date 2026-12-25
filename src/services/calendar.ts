import * as Calendar from 'expo-calendar';

import { addDays, dateAt, toKey, todayKey } from '@/lib/date';
import { setEvents } from '@/stores/calendars';
import { useSettings } from '@/stores/settings';
import type { ExternalEvent } from '@/types';

export type DeviceCalendar = { id: string; title: string; color: string };

/** The phone's calendar app already holds Google, iCloud and Outlook, so reading it covers them all. */
export const deviceCalendarAvailable = true;

export async function askCalendarAccess(): Promise<boolean> {
  return (await Calendar.requestCalendarPermissions()).granted;
}

export async function listDeviceCalendars(): Promise<DeviceCalendar[]> {
  if (!(await Calendar.getCalendarPermissions()).granted) return [];
  const calendars = await Calendar.getCalendars(Calendar.EntityTypes.EVENT);
  return calendars.map((c) => ({ id: c.id, title: c.title ?? '', color: c.color ?? '#888888' }));
}

export async function refreshDeviceEvents() {
  const ids = useSettings.getState().calendarIds;
  if (!ids.length) {
    setEvents({ device: [] });
    return;
  }
  if (!(await Calendar.getCalendarPermissions()).granted) return;
  const names = new Map((await listDeviceCalendars()).map((c) => [c.id, c.title]));
  const from = addDays(todayKey(), -31);
  const events = await Calendar.listEvents(
    ids.filter((id) => names.has(id)),
    dateAt(from, 0),
    dateAt(addDays(todayKey(), 92), 0),
  );
  const result: ExternalEvent[] = [];
  for (const e of events) {
    const start = new Date(e.startDate as string);
    const end = new Date(e.endDate as string);
    const base = { title: e.title ?? '', source: names.get(e.calendarId) ?? '' };
    if (e.allDay) {
      // All-day ends are midnight after the last day on Android and late that day on iOS.
      const last = toKey(new Date(end.getTime() - 60_000));
      for (let d = toKey(start), i = 0; d <= last && i < 31; d = addDays(d, 1), i++)
        result.push({ ...base, id: `${e.id}-${d}`, date: d, start: null, duration: 0 });
      continue;
    }
    const minutes = start.getHours() * 60 + start.getMinutes();
    const length = Math.round((end.getTime() - start.getTime()) / 60_000);
    result.push({
      ...base,
      id: `${e.id}-${start.toISOString()}`,
      date: toKey(start),
      start: minutes,
      duration: Math.min(Math.max(15, length), 1440 - minutes),
    });
  }
  setEvents({ device: result });
}
