import { createFormat } from '@/i18n/format';
import type { Language } from '@/stores/settings';
import { categoryHex, type Scheme } from '@/theme/tokens';
import type { DateKey, Tables } from '@/types';

import { addDays } from './date';
import { itemsOn } from './day';
import { buildStrip } from './strip';

type Ink = Record<Scheme, string>;

/** One hour between 6:00 and midnight. */
export type WidgetBar = { color: Ink | null; done: boolean };
export type WidgetItem = { key: string; title: string; time: string; done: boolean; color: Ink };
export type WidgetDay = { date: DateKey; number: string; weekday: string; bars: WidgetBar[]; items: WidgetItem[] };

/** Everything a widget draws. It runs apart from the app, so nothing else can reach it. */
export type WidgetProps = {
  days: WidgetDay[];
  /** What was ticked on the widget since the app last looked: `date/key` and the new state. */
  ticks: Record<string, boolean>;
  text: { count: string; empty: string; done: string; open: string };
  colors: Record<Scheme, { surface: string; ink: string; ink2: string; line: string; accent: string }>;
};

const FROM = 6;
/** Android lists scroll, but the whole lot has to fit into one small message. */
const MOST = 12;

export function widgetDays(tables: Tables, from: DateKey, count: number, language: Language): WidgetDay[] {
  const f = createFormat(language);
  return Array.from({ length: count }, (_, i) => {
    const date = addDays(from, i);
    const items = itemsOn(tables, date);
    const { cells } = buildStrip(items, tables.categories);
    return {
      date,
      number: String(Number(date.slice(8))),
      weekday: f.weekdayLong(date),
      bars: Array.from({ length: 24 - FROM }, (_hour, h) => {
        const half = [cells[(h + FROM) * 2]!, cells[(h + FROM) * 2 + 1]!];
        const color = half.find((c) => c.color)?.color;
        return { color: color ? categoryHex[color] : null, done: half.some((c) => c.done) };
      }),
      items: items
        .map((item) => ({
          key: item.key,
          title: item.task.title.slice(0, 80),
          time: item.start === null ? '' : f.time(item.start),
          done: item.done,
          color: categoryHex[tables.categories[item.task.categoryId]?.color ?? 'periwinkle'],
        }))
        // What is left comes first; the count still needs the rest.
        .sort((a, b) => Number(a.done) - Number(b.done)),
    };
  });
}

/** Long days keep every state for the count, but only the first titles. */
export const trimDays = (days: WidgetDay[]): WidgetDay[] =>
  days.map((d) => ({ ...d, items: d.items.map((item, i) => (i < MOST ? item : { ...item, title: '' })) }));

export function ticksOf(props: unknown): Record<string, boolean> {
  const ticks = (props as Partial<WidgetProps> | null | undefined)?.ticks;
  if (!ticks || typeof ticks !== 'object') return {};
  return Object.fromEntries(Object.entries(ticks).filter(([key, on]) => key.includes('/') && typeof on === 'boolean'));
}

/** Reads one value out of an Android preferences file. */
export function preference(xml: string, name: string): unknown {
  const found = xml.match(new RegExp(`<string name="${name}">([\\s\\S]*?)</string>`))?.[1];
  if (!found) return null;
  const text = found
    .replace(/&#(\d+);/g, (_, code: string) => String.fromCodePoint(Number(code)))
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"')
    .replace(/&apos;/g, "'")
    .replace(/&amp;/g, '&');
  try {
    return JSON.parse(text);
  } catch {
    return null;
  }
}
