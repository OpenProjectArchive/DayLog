import type { CollectionName, Tables } from '@/types';

import { upgradeTables } from './upgrade';

/** Photo id → JPEG as base64. */
export type Photos = Record<string, string>;

export const toBackup = (tables: Tables, photos: Photos) =>
  JSON.stringify({ app: 'daylog', version: 2, exportedAt: new Date().toISOString(), tables, photos });

type File = { app?: string; version?: number; tables?: Partial<Record<CollectionName, unknown>>; photos?: unknown };

const isObject = (value: unknown): value is Record<string, unknown> =>
  typeof value === 'object' && value !== null && !Array.isArray(value);

/** Checks the shape before anything is replaced. Returns `null` for files that are not backups. */
export function fromBackup(text: string): { tables: Tables; photos: Photos } | null {
  try {
    const data = JSON.parse(text) as File;
    if (data.app !== 'daylog' || (data.version !== 1 && data.version !== 2) || !isObject(data.tables)) return null;
    for (const rows of Object.values(data.tables)) {
      if (!isObject(rows)) return null;
      for (const [id, row] of Object.entries(rows))
        if (!isObject(row) || row.id !== id || typeof row.updatedAt !== 'string') return null;
    }
    const photos = isObject(data.photos) ? data.photos : {};
    return {
      tables: upgradeTables(data.tables as Partial<Tables>),
      photos: Object.fromEntries(Object.entries(photos).filter((p): p is [string, string] => typeof p[1] === 'string' && /^[A-Za-z0-9-]{1,100}$/.test(p[0]))),
    };
  } catch {
    return null;
  }
}
