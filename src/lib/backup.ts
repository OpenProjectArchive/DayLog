import type { CollectionName, Tables } from '@/types';

const names: CollectionName[] = [
  'categories', 'tasks', 'occurrences', 'goals', 'milestones', 'habits', 'habitLogs', 'focusSessions', 'reflections',
];

export const toBackup = (tables: Tables) =>
  JSON.stringify({ app: 'daylog', version: 1, exportedAt: new Date().toISOString(), tables }, null, 2);

/** Checks the shape before anything is replaced. Returns `null` for files that are not backups. */
export function fromBackup(text: string): Tables | null {
  try {
    const data = JSON.parse(text) as { app?: string; version?: number; tables?: Partial<Tables> };
    if (data.app !== 'daylog' || data.version !== 1 || !data.tables) return null;
    const tables = {} as Record<CollectionName, unknown>;
    for (const name of names) {
      const rows = data.tables[name] ?? {};
      if (typeof rows !== 'object' || Array.isArray(rows)) return null;
      for (const [id, row] of Object.entries(rows as Record<string, { id?: unknown; updatedAt?: unknown }>))
        if (row?.id !== id || typeof row.updatedAt !== 'string') return null;
      tables[name] = rows;
    }
    return tables as unknown as Tables;
  } catch {
    return null;
  }
}
