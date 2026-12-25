import type { Category, ExternalEvent, Recurrence, Task } from '@/types';

import { addDays, dateAt, diffDays, fromKey, toKey } from './date';

const pad = (n: number) => String(n).padStart(2, '0');
const DAYS = ['SU', 'MO', 'TU', 'WE', 'TH', 'FR', 'SA'];

const escape = (s: string) =>
  s.replace(/\\/g, '\\\\').replace(/;/g, '\\;').replace(/,/g, '\\,').replace(/\r?\n/g, '\\n');
const unescape = (s: string) =>
  s.replace(/\\([nN,;\\])/g, (_, ch: string) => (ch === 'n' || ch === 'N' ? '\n' : ch));

const localStamp = (d: Date) =>
  `${d.getFullYear()}${pad(d.getMonth() + 1)}${pad(d.getDate())}T${pad(d.getHours())}${pad(d.getMinutes())}00`;
const utcStamp = (d: Date) => d.toISOString().replace(/[-:]|\.\d{3}/g, '');

/** Lines longer than 75 bytes must be folded; Hangul takes three bytes a character. */
function fold(line: string): string {
  let out = '';
  let bytes = 0;
  for (const ch of line) {
    const code = ch.codePointAt(0)!;
    const size = code < 0x80 ? 1 : code < 0x800 ? 2 : code < 0x10000 ? 3 : 4;
    if (bytes + size > 73) {
      out += '\r\n ';
      bytes = 1;
    }
    out += ch;
    bytes += size;
  }
  return out;
}

function ruleText(rule: Recurrence): string {
  const parts = [`FREQ=${rule.freq.toUpperCase()}`];
  if (rule.interval > 1) parts.push(`INTERVAL=${rule.interval}`);
  if (rule.freq === 'weekly' && rule.weekdays.length)
    parts.push(`BYDAY=${rule.weekdays.map((d) => DAYS[d]).join(',')}`);
  if (rule.until) parts.push(`UNTIL=${rule.until.replace(/-/g, '')}T235959`);
  return parts.join(';');
}

export function toIcs(tasks: Task[], categories: Record<string, Category>): string {
  const lines = ['BEGIN:VCALENDAR', 'VERSION:2.0', 'PRODID:-//Daylog//Daylog//KO', 'CALSCALE:GREGORIAN'];
  for (const task of tasks) {
    if (task.deletedAt || !task.date) continue;
    lines.push('BEGIN:VEVENT', `UID:${task.id}@daylog`, `DTSTAMP:${utcStamp(new Date(task.updatedAt))}`);
    if (task.start === null) {
      lines.push(
        `DTSTART;VALUE=DATE:${task.date.replace(/-/g, '')}`,
        `DTEND;VALUE=DATE:${addDays(task.date, 1).replace(/-/g, '')}`,
      );
    } else {
      lines.push(
        `DTSTART:${localStamp(dateAt(task.date, task.start))}`,
        `DTEND:${localStamp(dateAt(task.date, task.start + task.duration))}`,
      );
    }
    if (task.recurrence) lines.push(`RRULE:${ruleText(task.recurrence)}`);
    lines.push(`SUMMARY:${escape(task.title)}`);
    if (task.note) lines.push(`DESCRIPTION:${escape(task.note)}`);
    const category = categories[task.categoryId];
    if (category) lines.push(`CATEGORIES:${escape(category.name)}`);
    lines.push('END:VEVENT');
  }
  lines.push('END:VCALENDAR');
  return `${lines.map(fold).join('\r\n')}\r\n`;
}

function parseStamp(value: string): { date: Date; allDay: boolean } | null {
  const m = /^(\d{4})(\d{2})(\d{2})(?:T(\d{2})(\d{2})(\d{2})?(Z)?)?$/.exec(value.trim());
  if (!m) return null;
  const [y, mo, d] = [Number(m[1]), Number(m[2]) - 1, Number(m[3])];
  if (m[4] === undefined) return { date: new Date(y, mo, d, 12), allDay: true };
  const [h, mi] = [Number(m[4]), Number(m[5])];
  return {
    date: m[7] ? new Date(Date.UTC(y, mo, d, h, mi)) : new Date(y, mo, d, h, mi),
    allDay: false,
  };
}

/**
 * Reads events from an .ics file. Repeating events contribute their first date only, and times
 * with a TZID are taken as local time.
 */
export function fromIcs(text: string, source: string): ExternalEvent[] {
  const lines = text.replace(/\r?\n[ \t]/g, '').split(/\r?\n/);
  const events: ExternalEvent[] = [];
  let current: Record<string, string> | null = null;
  let nested = 0;

  for (const line of lines) {
    if (line === 'BEGIN:VEVENT') {
      current = {};
      nested = 0;
    } else if (line === 'END:VEVENT' && current) {
      const start = parseStamp(current.DTSTART ?? '');
      const end = parseStamp(current.DTEND ?? '');
      if (start) {
        const title = unescape(current.SUMMARY ?? '');
        const uid = current.UID ?? `${current.DTSTART}-${title}`;
        const first = toKey(start.date);
        if (start.allDay) {
          const length = end ? Math.max(1, diffDays(first, toKey(end.date))) : 1;
          for (let i = 0; i < Math.min(length, 31); i++) {
            events.push({ id: `${uid}#${i}`, title, date: addDays(first, i), start: null, duration: 0, source });
          }
        } else {
          const minutes = start.date.getHours() * 60 + start.date.getMinutes();
          const length = end ? Math.round((end.date.getTime() - start.date.getTime()) / 60_000) : 60;
          events.push({
            id: uid,
            title,
            date: first,
            start: minutes,
            duration: Math.min(Math.max(15, length), 1440 - minutes),
            source,
          });
        }
      }
      current = null;
    } else if (current) {
      if (line.startsWith('BEGIN:')) nested++;
      else if (line.startsWith('END:')) nested--;
      else if (nested === 0) {
        const colon = line.indexOf(':');
        if (colon > 0) current[line.slice(0, colon).split(';')[0]!.toUpperCase()] = line.slice(colon + 1);
      }
    }
  }
  return events;
}

export const icsFileName = () => `daylog-${toKey(fromKey(toKey(new Date())))}.ics`;
