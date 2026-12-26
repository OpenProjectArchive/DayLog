import { create } from 'zustand';
import { persist } from 'zustand/middleware';

import { newId } from '@/lib/id';
import { upgradeTables } from '@/lib/upgrade';
import type { Collections, CollectionName, Synced, Tables } from '@/types';

import { appStorage, followOtherTabs } from './storage';

const NAME = 'daylog.data';

export const collectionNames: CollectionName[] = [
  'categories',
  'goals',
  'milestones',
  'tasks',
  'occurrences',
  'habits',
  'habitLogs',
  'focusSessions',
  'reflections',
  'routines',
];

export const emptyTables = (): Tables => ({
  categories: {},
  tasks: {},
  occurrences: {},
  goals: {},
  milestones: {},
  habits: {},
  habitLogs: {},
  focusSessions: {},
  reflections: {},
  routines: {},
});

export type DataState = {
  tables: Tables;
  /** `collection/id` of rows changed since they were last uploaded, with the version changed. */
  dirty: Record<string, string>;
  /** Sample data is never uploaded. */
  sample: boolean;
  /** Account this data belongs to, once it has been synced. */
  ownerId: string | null;
  /** Server clock of the newest row received. */
  cursor: string | null;
};

const initial = (): DataState => ({
  tables: emptyTables(),
  dirty: {},
  sample: false,
  ownerId: null,
  cursor: null,
});

export const useData = create<DataState>()(
  persist(initial, {
    name: NAME,
    version: 2,
    storage: appStorage<DataState>(),
    migrate: (saved) => {
      const state = saved as DataState;
      return { ...state, tables: upgradeTables(state.tables) };
    },
  }),
);
followOtherTabs(NAME, () => void useData.persist.rehydrate());

type Body<K extends CollectionName> = Omit<Collections[K], keyof Synced>;
type Change = { [K in CollectionName]: { collection: K; row: Collections[K] } }[CollectionName];

function commit(changes: Change[]) {
  if (!changes.length) return;
  useData.setState((state) => {
    const tables = { ...state.tables } as Record<CollectionName, Record<string, Synced>>;
    const dirty = { ...state.dirty };
    for (const { collection, row } of changes) {
      tables[collection] = { ...tables[collection], [row.id]: row };
      dirty[`${collection}/${row.id}`] = row.updatedAt;
    }
    return { tables: tables as unknown as Tables, dirty };
  });
}

/** Always moves forward, so quick edits in the same millisecond still replace each other. */
function stamp(previous?: string): string {
  const now = Date.now();
  const last = previous ? Date.parse(previous) : 0;
  return new Date(Math.max(now, last + 1)).toISOString();
}

export function insert<K extends CollectionName>(
  collection: K,
  body: Body<K>,
  id: string = newId(),
): Collections[K] {
  const previous = useData.getState().tables[collection][id];
  const row = { ...body, id, updatedAt: stamp(previous?.updatedAt), deletedAt: null } as Collections[K];
  commit([{ collection, row } as Change]);
  return row;
}

export function update<K extends CollectionName>(
  collection: K,
  id: string,
  patch: Partial<Body<K>> & { deletedAt?: string | null },
) {
  const previous = useData.getState().tables[collection][id];
  if (!previous) return;
  commit([{ collection, row: { ...previous, ...patch, updatedAt: stamp(previous.updatedAt) } } as Change]);
}

/** Removes a row, keeping a marker so other devices remove it too. Returns an undo. */
export function remove<K extends CollectionName>(collection: K, ...ids: string[]): () => void {
  const at = new Date().toISOString();
  const write = (deletedAt: string | null) =>
    commit(
      ids.flatMap((id) => {
        const row = useData.getState().tables[collection][id];
        return row ? [{ collection, row: { ...row, deletedAt, updatedAt: stamp(row.updatedAt) } } as Change] : [];
      }),
    );
  write(at);
  return () => write(null);
}

export function nextOrder(collection: 'categories' | 'tasks' | 'goals' | 'milestones' | 'habits' | 'routines') {
  const rows = Object.values(useData.getState().tables[collection]) as { order: number }[];
  return rows.reduce((max, row) => Math.max(max, row.order), 0) + 1;
}

/** Writes a new list order, touching only the rows that moved. */
export function reorder(collection: 'categories' | 'habits' | 'routines', ids: string[]) {
  const table = useData.getState().tables[collection];
  commit(
    ids.flatMap((id, i) => {
      const row = table[id];
      return row && row.order !== i + 1
        ? [{ collection, row: { ...row, order: i + 1, updatedAt: stamp(row.updatedAt) } } as Change]
        : [];
    }),
  );
}

/** Applies rows from the server: newest `updatedAt` wins, unsent local changes included. */
export function mergeRemote(rows: Change[], cursor: string | null) {
  useData.setState((state) => {
    const tables = { ...state.tables } as Record<CollectionName, Record<string, Synced>>;
    const dirty = { ...state.dirty };
    for (const { collection, row } of rows) {
      const local = tables[collection][row.id];
      if (local && Date.parse(local.updatedAt) >= Date.parse(row.updatedAt)) continue;
      tables[collection] = { ...tables[collection], [row.id]: row };
      delete dirty[`${collection}/${row.id}`];
    }
    return { tables: tables as unknown as Tables, dirty, cursor: cursor ?? state.cursor };
  });
}
export type RemoteChange = Change;

/** Clears the mark only if the row has not changed again during the upload. */
export function markSent(sent: Record<string, string>) {
  useData.setState((state) => {
    const dirty = { ...state.dirty };
    for (const [key, version] of Object.entries(sent)) if (dirty[key] === version) delete dirty[key];
    return { dirty };
  });
}

export function replaceData(tables: Tables, options: { sample?: boolean } = {}) {
  const dirty: Record<string, string> = {};
  if (!options.sample) {
    for (const name of collectionNames)
      for (const row of Object.values(tables[name])) dirty[`${name}/${row.id}`] = row.updatedAt;
  }
  useData.setState({ ...initial(), tables, dirty, sample: !!options.sample });
}

export const clearData = () => useData.setState(initial());
export const getTables = () => useData.getState().tables;
