import type { CollectionName, Tables } from '@/types';

/** What later versions added, with the value older rows get. */
const added: Record<CollectionName, object> = {
  categories: {},
  tasks: { steps: [], stepsDone: [] },
  occurrences: { stepsDone: [] },
  goals: {},
  milestones: {},
  habits: { sharedId: null },
  habitLogs: {},
  focusSessions: {},
  reflections: { photo: null },
  routines: {},
};

/** Brings records saved by an earlier version, or an older backup, up to the current shape. */
export function upgradeTables(saved: Partial<Tables>): Tables {
  const names = Object.keys(added) as CollectionName[];
  return Object.fromEntries(
    names.map((name) => [
      name,
      Object.fromEntries(Object.entries(saved[name] ?? {}).map(([id, row]) => [id, { ...added[name], ...row }])),
    ]),
  ) as unknown as Tables;
}
