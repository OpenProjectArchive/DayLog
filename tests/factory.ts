import type { Collections, CollectionName, Tables } from '@/types';

const synced = { updatedAt: '2026-01-01T00:00:00.000Z', deletedAt: null };
const defaults: { [K in CollectionName]: Omit<Collections[K], 'id' | 'updatedAt' | 'deletedAt'> } = {
  categories: { name: 'Research', color: 'periwinkle', order: 0, visibility: 'private' },
  tasks: {
    title: 'Task', note: '', categoryId: 'c1', goalId: null, date: '2026-12-24', start: null,
    duration: 60, doneAt: null, recurrence: null, reminder: null, order: 0,
    steps: [], stepsDone: [],
  },
  occurrences: { taskId: 't', date: '2026-12-24', doneAt: null, skipped: false, start: null, duration: null, stepsDone: [] },
  goals: { title: 'Goal', why: '', color: 'teal', categoryId: null, startDate: '2026-12-01', dueDate: null, order: 0 },
  milestones: { goalId: 'g', title: 'Step', dueDate: null, doneAt: null, order: 0 },
  habits: { title: 'Habit', color: 'coral', weekdays: [0, 1, 2, 3, 4, 5, 6], target: 1, startDate: '2026-12-01', order: 0, sharedId: null },
  habitLogs: { habitId: 'h', date: '2026-12-24', count: 1 },
  focusSessions: { taskId: null, label: '', date: '2026-12-24', startedAt: '2026-12-24T00:00:00Z', seconds: 1500 },
  reflections: { date: '2026-12-24', mood: null, good: '', hard: '', tomorrow: '', tomorrowTaskId: null, photo: null },
  routines: { title: 'Morning', items: [], order: 0 },
};

export function make<K extends CollectionName>(name: K, id: string, patch: Partial<Collections[K]> = {}) {
  return { id, ...synced, ...defaults[name], ...patch } as Collections[K];
}

export function tables(rows: { [K in CollectionName]?: Collections[K][] } = {}): Tables {
  const names = Object.keys(defaults) as CollectionName[];
  return Object.fromEntries(
    names.map((n) => [n, Object.fromEntries((rows[n] ?? []).map((r) => [r.id, r]))]),
  ) as unknown as Tables;
}
