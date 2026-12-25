import type { DateKey, Minutes, Recurrence } from '@/types';

import { addDays, addMonths, startOfWeek, toKey, weekdayOf } from '../date';

export type ParsedTask = {
  title: string;
  date: DateKey | null;
  start: Minutes | null;
  duration: Minutes | null;
  recurrence: Recurrence | null;
  /** Text after `#`, or a category name found in the sentence. */
  category: string | null;
  reminder: Minutes | null;
};

type Context = { today: DateKey; categories?: string[] };

const KO_DAYS = '일월화수목금토';
const EN_DAYS = ['sun', 'mon', 'tue', 'wed', 'thu', 'fri', 'sat'];
const EN_DAY =
  '(sun(?:day)?|mon(?:day)?|tue(?:s|sday)?|wed(?:nesday)?|thu(?:r|rs|rsday)?|fri(?:day)?|sat(?:urday)?)';
const KO_NUMBERS: Record<string, number> = {
  한: 1, 두: 2, 세: 3, 네: 4, 다섯: 5, 여섯: 6, 일곱: 7, 여덟: 8, 아홉: 9, 열: 10, 열한: 11, 열두: 12,
};
const KO_NUM = '(\\d{1,2}|열한|열두|한|두|세|네|다섯|여섯|일곱|여덟|아홉|열)';

const koNumber = (s: string) => KO_NUMBERS[s] ?? Number(s);
const enDay = (s: string) => EN_DAYS.indexOf(s.slice(0, 3).toLowerCase());

/** Next date with this weekday, today included. */
const upcoming = (today: DateKey, day: number) =>
  addDays(today, (day - weekdayOf(today) + 7) % 7);

/** That weekday in a given Monday-based week. */
const inWeek = (today: DateKey, weeks: number, day: number) =>
  addDays(startOfWeek(today, 1), weeks * 7 + ((day + 6) % 7));

function validDate(year: number, month: number, day: number): DateKey | null {
  const date = new Date(year, month - 1, day, 12);
  return date.getMonth() === month - 1 && date.getDate() === day ? toKey(date) : null;
}

/** Without am/pm, 1–6 means the afternoon: few people plan things for 3 a.m. */
function to24(hour: number, half: string | undefined): number | null {
  if (hour > 24) return null;
  const h = half?.toLowerCase();
  if (h && /^(오후|저녁|밤|pm|p\.m\.)$/.test(h)) {
    if (hour === 12) return h === '밤' ? 0 : 12;
    return hour < 12 ? hour + 12 : hour;
  }
  if (h && /^(오전|아침|새벽|am|a\.m\.)$/.test(h)) return hour === 12 ? 0 : hour;
  if (h === '낮') return hour < 6 ? hour + 12 : hour;
  if (hour >= 1 && hour <= 6) return hour + 12;
  return hour === 24 ? 0 : hour;
}

/**
 * Reads one Korean or English sentence into a task, entirely on the device.
 * Whatever is recognised is cut out of the sentence; the remainder becomes the title.
 */
export function parseTask(input: string, { today, categories = [] }: Context): ParsedTask {
  let text = ` ${input.trim()} `;
  const result: ParsedTask = {
    title: '',
    date: null,
    start: null,
    duration: null,
    recurrence: null,
    category: null,
    reminder: null,
  };

  const take = (pattern: RegExp): RegExpExecArray | null => {
    const match = pattern.exec(text);
    if (match) {
      text = `${text.slice(0, match.index)} ${text.slice(match.index + match[0].length)}`;
    }
    return match;
  };

  const tag = take(/\s#([^\s#]+)/);
  if (tag) {
    const name = tag[1]!;
    result.category = categories.find((c) => c.toLowerCase() === name.toLowerCase()) ?? name;
  }

  const remindBefore =
    take(/(\d{1,3})\s*(분|시간)\s*전(?:에)?\s*(?:알림|알려\s*줘?)/) ??
    take(/remind(?: me)?\s+(\d{1,3})\s*(m|h)\w*\s+(?:before|early)/i);
  if (remindBefore) {
    result.reminder = Number(remindBefore[1]) * (/시간|h/i.test(remindBefore[2]!) ? 60 : 1);
  }

  parseRecurrence(take, today, result);
  parseTimes(take, result);
  if (!result.date || result.recurrence) parseDate(take, today, result);

  if (!result.category) {
    const lower = text.toLowerCase();
    result.category = categories.find((c) => c.length > 1 && lower.includes(c.toLowerCase())) ?? null;
  }

  result.title = text
    .replace(/\s+/g, ' ')
    .trim()
    .replace(/^(?:에|까지|부터|on|at|by|for)\s+/i, '')
    .replace(/\s+(?:on|at|by|for)$/i, '')
    .replace(/\s*(?:추가해\s*줘|등록해\s*줘|잡아\s*줘|넣어\s*줘)[.!]?$/, '')
    .replace(/^[,.\s]+|[,\s]+$/g, '');

  if (result.recurrence && !result.date) result.date = today;
  if (result.start !== null && !result.date) result.date = today;
  return result;
}

type Take = (pattern: RegExp) => RegExpExecArray | null;

function parseRecurrence(take: Take, today: DateKey, result: ParsedTask) {
  const rule = (freq: Recurrence['freq'], weekdays: number[] = [], interval = 1): Recurrence => ({
    freq,
    interval,
    weekdays,
    until: null,
  });
  const startAtNext = (days: number[]) => {
    for (let i = 0; i < 7; i++) {
      const date = addDays(today, i);
      if (days.includes(weekdayOf(date))) return date;
    }
    return today;
  };

  if (take(/\s(?:평일(?:마다|\s*매일)?|every\s+weekday|weekdays)(?=\s)/i)) {
    result.recurrence = rule('weekly', [1, 2, 3, 4, 5]);
    result.date = startAtNext([1, 2, 3, 4, 5]);
    return;
  }
  if (take(/\s(?:주말마다|every\s+weekend)(?=\s)/i)) {
    result.recurrence = rule('weekly', [0, 6]);
    result.date = startAtNext([0, 6]);
    return;
  }
  const koWeekly =
    take(/\s(매주|격주)\s*((?:[일월화수목금토](?:요일)?[\s,·/]*)+)(?:마다|에)?(?=\s)/) ??
    take(/\s()((?:[일월화수목금토]요일[\s,·/]*)+)마다(?=\s)/);
  if (koWeekly) {
    const days = [...koWeekly[2]!.replace(/요일/g, '')]
      .map((ch) => KO_DAYS.indexOf(ch))
      .filter((d) => d >= 0);
    result.recurrence = rule('weekly', [...new Set(days)].sort(), koWeekly[1] === '격주' ? 2 : 1);
    result.date = startAtNext(days);
    return;
  }
  const enWeekly = take(
    new RegExp(`\\severy\\s+(other\\s+)?(${EN_DAY}(?:(?:\\s*,\\s*|\\s+and\\s+|\\s*&\\s*)${EN_DAY})*)(?=\\s)`, 'i'),
  );
  if (enWeekly) {
    const days = enWeekly[2]!
      .split(/\s*,\s*|\s+and\s+|\s*&\s*/i)
      .map(enDay)
      .filter((d) => d >= 0);
    result.recurrence = rule('weekly', [...new Set(days)].sort(), enWeekly[1] ? 2 : 1);
    result.date = startAtNext(days);
    return;
  }
  const monthly = take(/\s(?:매달|매월)\s*(\d{1,2})일(?:마다|에)?(?=\s)/);
  if (monthly) {
    const day = Number(monthly[1]);
    let first = validDate(Number(today.slice(0, 4)), Number(today.slice(5, 7)), day);
    if (first && first < today) first = addMonths(first, 1);
    if (first) {
      result.recurrence = rule('monthly');
      result.date = first;
    }
    return;
  }
  if (take(/\s(?:매일|날마다|every\s*day|daily)(?=\s)/i)) result.recurrence = rule('daily');
  else if (take(/\s(?:매주|every\s+week|weekly)(?=\s)/i)) result.recurrence = rule('weekly');
  else if (take(/\s(?:매달|매월|every\s+month|monthly)(?=\s)/i)) result.recurrence = rule('monthly');
}

function parseTimes(take: Take, result: ParsedTask) {
  const half = '(오전|오후|아침|저녁|밤|새벽|낮)?';
  const koTime = `${half}\\s*${KO_NUM}시(?!간)\\s*(?:(\\d{1,2})분|(반))?`;

  const read = (h: string | undefined, hour: string, minute?: string, halfPast?: string) => {
    const base = to24(koNumber(hour), h);
    const minutes = halfPast ? 30 : Number(minute ?? 0);
    return base === null || minutes > 59 ? null : base * 60 + minutes;
  };
  const setRange = (start: number | null, end: number | null) => {
    if (start === null || end === null) return;
    let finish = end;
    while (finish <= start) finish += 720;
    result.start = start;
    result.duration = finish - start;
  };

  const koRange = take(new RegExp(`\\s${koTime}\\s*(?:부터|에서|~|-|–)\\s*${koTime}(?:까지)?(?=\\s)`));
  if (koRange) {
    const start = read(koRange[1], koRange[2]!, koRange[3], koRange[4]);
    setRange(start, read(koRange[5] ?? koRange[1], koRange[6]!, koRange[7], koRange[8]));
    return;
  }
  const clockRange = take(/\s(\d{1,2}):(\d{2})\s*(?:~|-|–|to)\s*(\d{1,2}):(\d{2})(?=\s)/i);
  if (clockRange) {
    setRange(
      Number(clockRange[1]) * 60 + Number(clockRange[2]),
      Number(clockRange[3]) * 60 + Number(clockRange[4]),
    );
    return;
  }
  const enRange = take(
    /\s(?:from\s+)?(\d{1,2})(?::(\d{2}))?\s*(am|pm)?\s*(?:-|–|to)\s*(\d{1,2})(?::(\d{2}))?\s*(am|pm)(?=\s)/i,
  );
  if (enRange) {
    setRange(
      read(enRange[3] ?? enRange[6], enRange[1]!, enRange[2]),
      read(enRange[6], enRange[4]!, enRange[5]),
    );
    return;
  }

  const hours =
    take(new RegExp(`\\s${KO_NUM}\\s*시간\\s*(?:(반)|(\\d{1,2})\\s*분)?(?:\\s*동안)?(?=\\s)`)) ??
    take(/\s(?:for\s+)?(\d(?:\.\d)?)\s*(?:hours?|hrs?|h)()()(?=\s)/i);
  if (hours) {
    const whole = KO_NUMBERS[hours[1]!] ?? Number(hours[1]);
    result.duration = Math.round(whole * 60) + (hours[2] ? 30 : Number(hours[3] || 0));
  } else {
    const minutes = take(/\s(?:for\s+)?(\d{1,3})\s*(?:분(?:\s*동안)?|minutes?|mins?|m)(?=\s)/i);
    if (minutes) result.duration = Number(minutes[1]);
  }

  const ko = take(new RegExp(`\\s${koTime}(?:에|부터|까지)?(?=\\s)`));
  if (ko) {
    result.start = read(ko[1], ko[2]!, ko[3], ko[4]);
    return;
  }
  const en = take(/\s(?:at\s+)?(\d{1,2})(?::(\d{2}))?\s*(am|pm|a\.m\.|p\.m\.)(?=\s)/i);
  if (en) {
    result.start = read(en[3], en[1]!, en[2]);
    return;
  }
  const at = take(/\s(?:(오전|오후)\s*)?(?:at\s+)?(\d{1,2}):(\d{2})(?:에)?(?=\s)/i);
  if (at) {
    const hour = Number(at[2]);
    const base = at[1] ? to24(hour, at[1]) : hour < 24 ? hour : null;
    if (base !== null) result.start = base * 60 + Number(at[3]);
    return;
  }
  if (take(/\s(?:정오|noon)(?:에)?(?=\s)/i)) result.start = 720;
}

function parseDate(take: Take, today: DateKey, result: ParsedTask) {
  const set = (date: DateKey | null) => {
    if (date) result.date = date;
    return !!date;
  };
  const year = Number(today.slice(0, 4));
  const suffix = '(?:에|까지|부터)?(?=\\s)';

  if (take(new RegExp(`\\s(?:오늘|today)${suffix}`, 'i'))) return void set(today);
  if (take(new RegExp(`\\s(?:내일모레|모레|day after tomorrow)${suffix}`, 'i')))
    return void set(addDays(today, 2));
  if (take(new RegExp(`\\s글피${suffix}`))) return void set(addDays(today, 3));
  if (take(new RegExp(`\\s(?:내일|tomorrow|tmr)${suffix}`, 'i'))) return void set(addDays(today, 1));

  const iso = take(new RegExp(`\\s(\\d{4})-(\\d{1,2})-(\\d{1,2})${suffix}`));
  if (iso) return void set(validDate(Number(iso[1]), Number(iso[2]), Number(iso[3])));

  const monthDay =
    take(new RegExp(`\\s(\\d{1,2})월\\s*(\\d{1,2})일${suffix}`)) ??
    take(new RegExp(`\\s(\\d{1,2})/(\\d{1,2})${suffix}`));
  if (monthDay) {
    const date = validDate(year, Number(monthDay[1]), Number(monthDay[2]));
    return void set(date && date < today ? validDate(year + 1, Number(monthDay[1]), Number(monthDay[2])) : date);
  }

  const months = 'jan|feb|mar|apr|may|jun|jul|aug|sep|oct|nov|dec';
  const enDate = take(new RegExp(`\\s(?:on\\s+)?(${months})[a-z]*\\.?\\s+(\\d{1,2})(?:st|nd|rd|th)?(?=\\s)`, 'i'));
  if (enDate) {
    const month = months.split('|').indexOf(enDate[1]!.toLowerCase()) + 1;
    const date = validDate(year, month, Number(enDate[2]));
    return void set(date && date < today ? validDate(year + 1, month, Number(enDate[2])) : date);
  }

  const after = take(/\s(\d{1,3})\s*(일|주|달|개월)\s*(?:뒤|후)(?:에)?(?=\s)/) ??
    take(/\sin\s+(\d{1,3})\s*(day|week|month)s?(?=\s)/i);
  if (after) {
    const n = Number(after[1]);
    const unit = after[2]!.toLowerCase();
    if (unit === '일' || unit === 'day') return void set(addDays(today, n));
    if (unit === '주' || unit === 'week') return void set(addDays(today, n * 7));
    return void set(addMonths(today, n));
  }

  const koWeek = take(new RegExp(`\\s(이번\\s*주|다음\\s*주|다다음\\s*주)\\s*(?:([일월화수목금토])요일|([일월화수목금토]))${suffix}`));
  if (koWeek) {
    const weeks = koWeek[1]!.startsWith('다다음') ? 2 : koWeek[1]!.startsWith('다음') ? 1 : 0;
    return void set(inWeek(today, weeks, KO_DAYS.indexOf((koWeek[2] ?? koWeek[3])!)));
  }
  if (take(new RegExp(`\\s(?:다음\\s*주|next\\s+week)${suffix}`, 'i'))) return void set(inWeek(today, 1, 1));
  if (take(new RegExp(`\\s(?:이번\\s*)?주말${suffix}`))) return void set(upcoming(today, 6));

  const koDay = take(new RegExp(`\\s([일월화수목금토])요일${suffix}`));
  if (koDay) return void set(upcoming(today, KO_DAYS.indexOf(koDay[1]!)));

  const en = take(new RegExp(`\\s(?:on\\s+|by\\s+)?(next\\s+|this\\s+)?${EN_DAY}(?=\\s)`, 'i'));
  if (en) {
    const day = enDay(en[2]!);
    return void set(/next/i.test(en[1] ?? '') ? inWeek(today, 1, day) : upcoming(today, day));
  }

  const dayOnly = take(new RegExp(`\\s(\\d{1,2})일${suffix}`));
  if (dayOnly) {
    const date = validDate(year, Number(today.slice(5, 7)), Number(dayOnly[1]));
    set(date && date < today ? addMonths(date, 1) : date);
  }
}

/** One task per line; a later line without a date takes the one above it. */
export function parseMany(input: string, context: Context): ParsedTask[] {
  let previous: DateKey | null = null;
  return input
    .split(/\n|;|(?:\s*,\s*)(?=\S)|\s+그리고\s+/)
    .map((line) => line.replace(/^\s*(?:[-*•]|\d+[.)])\s+/, '').trim())
    .filter(Boolean)
    .map((line) => {
      const parsed = parseTask(line, context);
      const own = parsed.date;
      const hasDate = own !== null && !(own === context.today && !/오늘|today/i.test(line));
      if (!hasDate && !parsed.recurrence && previous) parsed.date = previous;
      if (parsed.date && !parsed.recurrence) previous = parsed.date;
      return parsed;
    })
    .filter((p) => p.title);
}
