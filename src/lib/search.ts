import type { DateKey, Tables } from '@/types';

import { alive } from './day';

export type HitKind = 'task' | 'journal' | 'goal' | 'habit' | 'routine';
export type Hit = {
  key: string;
  kind: HitKind;
  /** Record to open: the task, reflection, goal, habit or routine. */
  id: string;
  title: string;
  /** Where the words were found, when that is not the title. */
  text: string;
  date: DateKey | null;
};

const INITIALS = 'ㄱㄲㄴㄷㄸㄹㅁㅂㅃㅅㅆㅇㅈㅉㅊㅋㅌㅍㅎ';

/** First consonant of every syllable, so that ㄴㅁ finds 논문. One character in, one out. */
const initialsOf = (text: string) =>
  text.replace(/[가-힣]/g, (ch) => INITIALS[Math.floor((ch.charCodeAt(0) - 0xac00) / 588)]!);

const plain = (text: string) => text.normalize('NFC').toLowerCase();

export const wordsOf = (query: string) => [...new Set(plain(query).split(/\s+/).filter(Boolean))];

const findWord = (text: string, word: string, from = 0) =>
  (/^[ㄱ-ㅎ]+$/.test(word) ? initialsOf(text) : text).indexOf(word, from);

/** Pieces of `text` in order, those that match a word marked. */
export function highlight(text: string, words: string[]): { text: string; hit: boolean }[] {
  const source = text.normalize('NFC');
  const low = plain(source);
  // Lower-casing changes the length of a few letters; then nothing can be marked safely.
  if (low.length !== source.length) return [{ text: source, hit: false }];
  const marked = new Array<boolean>(source.length).fill(false);
  for (const word of words)
    for (let at = findWord(low, word); at >= 0; at = findWord(low, word, at + word.length))
      marked.fill(true, at, at + word.length);
  const out: { text: string; hit: boolean }[] = [];
  for (let i = 0; i < source.length; i++) {
    const last = out.at(-1);
    if (last && last.hit === marked[i]) last.text += source[i];
    else out.push({ text: source[i]!, hit: marked[i]! });
  }
  return out;
}

/** A line or so around the first match. */
function excerpt(text: string, words: string[]): string {
  const line = text.normalize('NFC').replace(/\s+/g, ' ').trim();
  const at = Math.min(...words.map((w) => findWord(plain(line), w)).filter((i) => i >= 0), line.length);
  const from = at > 40 ? at - 24 : 0;
  const cut = line.slice(from, from + 140);
  return `${from ? '…' : ''}${cut}${from + 140 < line.length ? '…' : ''}`;
}

/** Every word has to appear somewhere in the record. Newest first; records without a day come last. */
export function search(tables: Tables, query: string): Hit[] {
  const words = wordsOf(query);
  if (!words.length) return [];
  const hits: Hit[] = [];
  const look = (kind: HitKind, id: string, title: string, date: DateKey | null, rest: string[]) => {
    const all = plain([title, ...rest].join('\n'));
    if (!words.every((w) => findWord(all, w) >= 0)) return;
    const missing = words.filter((w) => findWord(plain(title), w) < 0);
    const where = missing.length ? rest.find((r) => missing.some((w) => findWord(plain(r), w) >= 0)) : undefined;
    hits.push({ key: `${kind}/${id}`, kind, id, title, text: where ? excerpt(where, missing) : '', date });
  };

  for (const t of alive(tables.tasks)) look('task', t.id, t.title, t.date, [t.note, ...t.steps.map((s) => s.title)]);
  for (const r of alive(tables.reflections)) look('journal', r.id, '', r.date, [r.good, r.hard, r.tomorrow]);
  const steps = alive(tables.milestones);
  for (const g of alive(tables.goals))
    look('goal', g.id, g.title, g.startDate, [g.why, ...steps.filter((m) => m.goalId === g.id).map((m) => m.title)]);
  for (const h of alive(tables.habits)) look('habit', h.id, h.title, null, []);
  for (const r of alive(tables.routines)) look('routine', r.id, r.title, null, r.items.map((i) => i.title));

  return hits.sort((a, b) => (b.date ?? '').localeCompare(a.date ?? ''));
}
