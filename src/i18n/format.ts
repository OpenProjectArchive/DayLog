import { clock, diffDays, fromKey, sameMonth, todayKey, weekdayOf } from '@/lib/date';
import type { Language } from '@/stores/settings';
import type { DateKey, Minutes, Recurrence } from '@/types';

const names = {
  ko: {
    short: ['일', '월', '화', '수', '목', '금', '토'],
    long: ['일요일', '월요일', '화요일', '수요일', '목요일', '금요일', '토요일'],
  },
  en: {
    short: ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'],
    long: ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'],
  },
};
const months = [
  'January', 'February', 'March', 'April', 'May', 'June',
  'July', 'August', 'September', 'October', 'November', 'December',
];

/** Dates are written by hand rather than with `Intl`, whose locale data differs between engines. */
export function createFormat(language: Language) {
  const ko = language === 'ko';
  const { short, long } = names[language];
  const parts = (key: DateKey) => ({ y: Number(key.slice(0, 4)), m: Number(key.slice(5, 7)), d: Number(key.slice(8)) });
  const monthName = (m: number) => months[m - 1]!;
  const isWeek = (days: number[], wanted: number[]) =>
    days.length === wanted.length && wanted.every((d) => days.includes(d));

  /** `short`: Dec 24 · `medium`: Thu, Dec 24 · `long`: Thursday, December 24, with the year if not this one. */
  const date = (key: DateKey, size: 'short' | 'medium' | 'long') => {
    const { y, m, d } = parts(key);
    const other = y !== fromKey(todayKey()).getFullYear();
    if (ko) {
      const base = `${other ? `${y}년 ` : ''}${m}월 ${d}일`;
      return size === 'short' ? base : `${base} ${size === 'long' ? long[weekdayOf(key)] : `(${short[weekdayOf(key)]})`}`;
    }
    const base = `${size === 'long' ? monthName(m) : monthName(m).slice(0, 3)} ${d}${other ? `, ${y}` : ''}`;
    return size === 'short' ? base : `${size === 'long' ? long[weekdayOf(key)] : short[weekdayOf(key)]}, ${base}`;
  };

  const duration = (minutes: Minutes) => {
    const h = Math.floor(minutes / 60);
    const m = Math.round(minutes % 60);
    if (ko) return [h && `${h}시간`, (m || !h) && `${m}분`].filter(Boolean).join(' ');
    return [h && `${h}h`, (m || !h) && `${m}m`].filter(Boolean).join(' ');
  };

  const weekdays = (days: number[]) => {
    if (days.length === 7 || days.length === 0) return ko ? '매일' : 'Every day';
    if (isWeek(days, [1, 2, 3, 4, 5])) return ko ? '평일' : 'Weekdays';
    if (isWeek(days, [0, 6])) return ko ? '주말' : 'Weekends';
    const sorted = [...days].sort((a, b) => ((a + 6) % 7) - ((b + 6) % 7));
    return sorted.map((d) => short[d]).join(ko ? '·' : ', ');
  };

  /** A title as the topic of a sentence: 논문 읽기는, 수영은. */
  const topic = (title: string) => {
    if (!ko) return title;
    const last = title.trim().charCodeAt(title.trim().length - 1);
    if (last >= 0xac00 && last <= 0xd7a3) return `${title}${(last - 0xac00) % 28 ? '은' : '는'}`;
    return `${title}은(는)`;
  };

  return {
    date,
    duration,
    topic,
    weekdays,
    month: (key: DateKey) => {
      const { y, m } = parts(key);
      return ko ? `${y}년 ${m}월` : `${monthName(m)} ${y}`;
    },
    monthShort: (key: DateKey) => {
      const { m } = parts(key);
      return ko ? `${m}월` : monthName(m).slice(0, 3);
    },
    weekday: (key: DateKey) => short[weekdayOf(key)]!,
    weekdayLong: (key: DateKey) => long[weekdayOf(key)]!,
    weekdayName: (day: number) => short[day]!,
    span: (from: DateKey, to: DateKey) => {
      if (from === to) return date(from, 'short');
      const end = sameMonth(from, to) ? (ko ? `${parts(to).d}일` : `${parts(to).d}`) : date(to, 'short');
      return `${date(from, 'short')} – ${end}`;
    },
    time: (minutes: Minutes) => clock(minutes),
    timeRange: (start: Minutes, length: Minutes) =>
      `${clock(start)}–${start + length === 1440 ? '24:00' : clock(start + length)}`,
    recurrence: (rule: Recurrence) => {
      const n = rule.interval;
      if (rule.freq === 'daily') return n > 1 ? (ko ? `${n}일마다` : `Every ${n} days`) : ko ? '매일' : 'Every day';
      if (rule.freq === 'monthly') return n > 1 ? (ko ? `${n}달마다` : `Every ${n} months`) : ko ? '매달' : 'Every month';
      const days = weekdays(rule.weekdays);
      if (n > 1) return ko ? `${n}주마다 ${days}` : `Every ${n} weeks, ${days}`;
      if (rule.weekdays.length === 7 || isWeek(rule.weekdays, [1, 2, 3, 4, 5]) || isWeek(rule.weekdays, [0, 6])) return days;
      return ko ? `매주 ${days}` : `Every ${days}`;
    },
    dday: (left: number) => (left === 0 ? 'D-day' : left > 0 ? `D-${left}` : `D+${-left}`),
    ago: (iso: string) => {
      const minutes = Math.max(0, Math.round((Date.now() - Date.parse(iso)) / 60_000));
      if (minutes < 1) return ko ? '방금' : 'just now';
      if (minutes < 60) return ko ? `${minutes}분 전` : `${minutes} min ago`;
      if (minutes < 1440) return ko ? `${Math.floor(minutes / 60)}시간 전` : `${Math.floor(minutes / 60)} h ago`;
      const at = new Date(iso);
      const key = `${at.getFullYear()}-${String(at.getMonth() + 1).padStart(2, '0')}-${String(at.getDate()).padStart(2, '0')}`;
      return diffDays(key, todayKey()) === 1 ? (ko ? '어제' : 'yesterday') : date(key, 'short');
    },
  };
}
