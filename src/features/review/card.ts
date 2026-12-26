import { daylight } from '@/components/day-strip';
import { glyphs, type IconName } from '@/components/ui/icon';
import type { createFormat } from '@/i18n/format';
import type { Key, Vars } from '@/i18n';
import type { Review, Span } from '@/lib/review';
import type { Strip } from '@/lib/strip';
import { fonts, tint, withAlpha, type Theme } from '@/theme';
import type { Mood } from '@/types';

export const CARD = { width: 360, height: 480 };
const PAD = 28;
const INNER = CARD.width - PAD * 2;

/** What the card is made of. The screen, the phone's image and the browser's image all draw this one list. */
export type Shape =
  | { kind: 'rect'; x: number; y: number; w: number; h: number; r: number; fill: string }
  | { kind: 'circle'; x: number; y: number; r: number; fill?: string; stroke?: string; weight?: number }
  | { kind: 'path'; d: string; x: number; y: number; scale: number; stroke: string; weight: number }
  | { kind: 'text'; x: number; y: number; text: string; size: number; font: keyof typeof fonts; fill: string; anchor?: 'middle' | 'end'; spacing?: number };

function icon(name: IconName, x: number, y: number, size: number, color: string): Shape[] {
  const scale = size / 24;
  const glyph: { d?: string[]; dots?: number[][]; rings?: number[][] } = glyphs[name];
  return [
    ...(glyph.rings ?? []).map(([cx, cy, r]): Shape => ({ kind: 'circle', x: x + cx! * scale, y: y + cy! * scale, r: r! * scale, stroke: color, weight: 1.7 * scale })),
    ...(glyph.d ?? []).map((d): Shape => ({ kind: 'path', d, x, y, scale, stroke: color, weight: 1.7 })),
    ...(glyph.dots ?? []).map(([cx, cy, r]): Shape => ({ kind: 'circle', x: x + cx! * scale, y: y + cy! * scale, r: r! * scale, fill: color })),
  ];
}

const clip = (text: string, longest: number) => (text.length > longest ? `${text.slice(0, longest - 1)}…` : text);

export function drawCard({
  review,
  span,
  theme,
  t,
  f,
  moodIcon,
  moodColor,
}: {
  review: Review;
  span: Span;
  theme: Theme;
  t: (key: Key, vars?: Vars) => string;
  f: ReturnType<typeof createFormat>;
  moodIcon: Record<Mood, IconName>;
  moodColor: (mood: Mood) => string;
}): Shape[] {
  const { c, accent, cat } = theme;
  const out: Shape[] = [{ kind: 'rect', x: 0, y: 0, w: CARD.width, h: CARD.height, r: 0, fill: c.surface }];
  const text = (x: number, y: number, value: string, size: number, font: keyof typeof fonts, fill: string, more: { anchor?: 'middle' | 'end'; spacing?: number } = {}) =>
    out.push({ kind: 'text', x, y, text: value, size, font, fill, ...more });

  // Logo
  const bar = (x: number, y: number, h: number, fill: string) => out.push({ kind: 'rect', x: PAD + x, y: 28 + y, w: 2.6, h, r: 1.3, fill });
  bar(0, 6, 7.4, c.sky);
  bar(4.6, 0.4, 13, accent.mark);
  bar(9.2, 3.4, 10, accent.mark);
  out.push({ kind: 'circle', x: PAD + 15.2, y: 40, r: 1.7, fill: c.ink });
  text(PAD + 23, 41.5, 'daylog.', 14, 'bold', c.ink, { spacing: -0.6 });
  text(CARD.width - PAD, 41, t(span === 'week' ? 'weekReview' : 'monthReview'), 11, 'medium', c.ink3, { anchor: 'end' });

  // What the period came to
  text(PAD, 85, span === 'week' ? f.span(review.from, review.to) : f.month(review.from), 23, 'bold', c.ink, { spacing: -0.7 });
  text(PAD, 145, String(review.done), 50, 'bold', accent.strong, { spacing: -2.2 });
  text(PAD, 165, t('finishedOf', { total: review.total, done: review.done }), 12.5, 'medium', c.ink2, { spacing: -0.1 });
  if (review.doneBefore !== null) {
    const more = review.done - review.doneBefore;
    const key = more === 0 ? 'sameCount' : more > 0 ? 'moreThanBefore' : 'fewerThanBefore';
    text(CARD.width - PAD, 165, t(key, { count: Math.abs(more), before: t(span === 'week' ? (review.partial ? 'lastWeekSoFar' : 'lastWeek') : review.partial ? 'lastMonthSoFar' : 'lastMonth') }), 11.5, 'regular', c.ink3, { anchor: 'end' });
  }

  // The days themselves
  const top = 188;
  if (span === 'week') {
    const row = 25;
    const used = review.days.flatMap((d) => d.strip.cells.flatMap((cell, i) => (cell.color ? [i] : [])));
    const first = Math.min(14, ...used);
    const last = Math.max(46, ...used.map((i) => i + 1));
    review.days.forEach((day, i) => {
      const y = top + i * row;
      text(PAD, y + 14.5, f.weekday(day.date), 10.5, 'medium', day.future ? c.lineStrong : c.ink3);
      strip(day.strip, { x: PAD + 30, y, w: INNER - 58, h: 17 }, first, last, day.future);
      if (day.mood) out.push(...icon(moodIcon[day.mood], CARD.width - PAD - 17, y + 1, 17, moodColor(day.mood)));
    });
  } else {
    const gap = 5;
    const w = (INNER - gap * 6) / 7;
    const offset = review.lead;
    const rows = Math.ceil((offset + review.days.length) / 7);
    const h = (170 - gap * (rows - 1)) / rows;
    const steps = [0, 0.3, 0.52, 0.76, 1];
    review.days.forEach((day, i) => {
      const at = i + offset;
      const x = PAD + (at % 7) * (w + gap);
      const y = top + Math.floor(at / 7) * (h + gap);
      out.push({ kind: 'rect', x, y, w, h, r: 6, fill: day.level ? withAlpha(accent.mark, steps[day.level]!) : c.sunken });
      const dark = day.level >= 3;
      text(x + 6, y + 13, String(Number(day.date.slice(8))), 9, 'medium', dark ? accent.on : day.future ? c.lineStrong : c.ink3);
      if (day.mood && h >= 26) out.push(...icon(moodIcon[day.mood], x + w - 17, y + h - 16, 13, dark ? accent.on : moodColor(day.mood)));
    });
  }

  function strip(day: Strip, box: { x: number; y: number; w: number; h: number }, first: number, last: number, future: boolean) {
    const step = box.w / (last - first);
    const width = Math.min(4, step * 0.56);
    for (let slot = first; slot < last; slot++) {
      const cell = day.cells[slot]!;
      const h = cell.color && !future ? box.h : box.h * 0.36;
      const fill = cell.color && !future ? (cell.done ? cat(cell.color) : tint(cat(cell.color), 0.27)) : daylight(slot, c);
      out.push({ kind: 'rect', x: box.x + (slot - first) * step, y: box.y + box.h - h, w: width, h, r: width / 2, fill: future ? c.sunken : fill });
    }
  }

  // Three figures
  const third = INNER / 3;
  const figure = (i: number, label: string, value: string) => {
    if (i) out.push({ kind: 'rect', x: PAD + third * i - 1, y: 382, w: 1, h: 32, r: 0, fill: c.line });
    text(PAD + third * i + (i ? 12 : 0), 391, label, 10.5, 'medium', c.ink3);
    if (value) text(PAD + third * i + (i ? 12 : 0), 412, value, 16, 'bold', c.ink, { spacing: -0.4 });
  };
  figure(0, t('focusTime'), f.duration(review.focusMinutes));
  figure(1, t('habitRate'), review.habits === null ? '–' : `${Math.round(review.habits * 100)}%`);
  figure(2, t('usualWeather'), review.mood ? '' : '–');
  if (review.mood) {
    out.push(...icon(moodIcon[review.mood], PAD + third * 2 + 11, 396, 19, moodColor(review.mood)));
    text(PAD + third * 2 + 34, 411, t(`mood_${review.mood}`), 13, 'semibold', c.ink, { spacing: -0.3 });
  }

  // Where it went
  const shown = review.categories.slice(0, 4);
  const sum = shown.reduce((n, k) => n + k.count, 0);
  let x = PAD;
  shown.forEach((k, i) => {
    const w = ((INNER - 2 * (shown.length - 1)) * k.count) / sum;
    out.push({ kind: 'rect', x, y: 434, w, h: 6, r: Math.min(3, w / 2), fill: cat(k.color) });
    x += w + 2;
    const at = PAD + (INNER / 4) * i;
    out.push({ kind: 'rect', x: at, y: 450, w: 7, h: 7, r: 2.4, fill: cat(k.color) });
    text(at + 11, 457, clip(k.name, 7), 10, 'medium', c.ink2);
  });
  return out;
}
