import type { Collections, CollectionName } from '@/types';

export const tableNames: Record<CollectionName, string> = {
  categories: 'categories',
  goals: 'goals',
  milestones: 'milestones',
  tasks: 'tasks',
  occurrences: 'occurrences',
  habits: 'habits',
  habitLogs: 'habit_logs',
  focusSessions: 'focus_sessions',
  reflections: 'reflections',
  routines: 'routines',
};

type Row = Record<string, unknown>;

const toSnake = (key: string) =>
  key === 'order' ? 'position' : key.replace(/[A-Z]/g, (ch) => `_${ch.toLowerCase()}`);
const toCamel = (key: string) =>
  key === 'position' ? 'order' : key.replace(/_([a-z])/g, (_, ch: string) => ch.toUpperCase());

const timestamps = new Set(['updatedAt', 'deletedAt', 'doneAt', 'startedAt']);

/** The database's own limits. One refused row would hold back everything sent with it. */
const longest: Record<string, number> = {
  name: 100, title: 500, label: 500, why: 5000, tomorrow: 5000, note: 20_000, good: 20_000, hard: 20_000,
};
const between: Record<string, [number, number]> = {
  start: [0, 1440], duration: [0, 1440], reminder: [0, 10_080], seconds: [0, 86_400], target: [1, 1000], count: [0, 1_000_000],
};

type Part = { title: string };
/** Lists stored inside a row: steps of a task, tasks of a routine. */
const parts = new Set(['steps', 'items']);

function fit(key: string, value: unknown): unknown {
  if (parts.has(key) && Array.isArray(value))
    return (value as Part[]).slice(0, 100).map((part) => ({ ...part, title: fit('title', part.title) }));
  if (typeof value === 'string' && longest[key]) {
    const text = value.replaceAll('\0', '');
    // By character, so an emoji is never cut in half.
    return text.length > longest[key] ? Array.from(text).slice(0, longest[key]).join('') : text;
  }
  if (typeof value === 'number' && between[key])
    return Math.min(between[key][1], Math.max(between[key][0], Math.round(value)));
  return value;
}

export function toRow(entity: object, userId: string): Row {
  const row: Row = { user_id: userId };
  for (const [key, value] of Object.entries(entity)) row[toSnake(key)] = fit(key, value);
  return row;
}

export function fromRow<K extends CollectionName>(row: Row): Collections[K] {
  const entity: Row = {};
  for (const [key, value] of Object.entries(row)) {
    if (key === 'user_id' || key === 'synced_at') continue;
    const name = toCamel(key);
    // Postgres writes +00:00 and microseconds; keep one spelling on the client.
    entity[name] = timestamps.has(name) && value ? new Date(value as string).toISOString() : value;
  }
  return entity as unknown as Collections[K];
}
