import { AppState } from 'react-native';

import { fromRow, tableNames, toRow } from '@/lib/rows';
import {
  clearData,
  collectionNames,
  markSent,
  mergeRemote,
  useData,
  type RemoteChange,
} from '@/stores/data';
import { useSession } from '@/stores/session';
import type { CollectionName, Synced } from '@/types';

import { forgetPhotos, tidyPhotos, uploadPhotos } from './photos';
import { supabase } from './supabase';

const PUSH_SIZE = 200;
const PULL_SIZE = 500;
/** Re-reads a little: rows from slow transactions can land with an earlier server time. */
const OVERLAP_MS = 10_000;

/**
 * Decides what happens to the data on this device when an account signs in. Local work made while
 * signed out joins the account; samples and another account's data do not.
 */
async function claim(userId: string) {
  const { ownerId, sample, tables } = useData.getState();
  if (ownerId === userId) return;
  if (sample || ownerId !== null) {
    clearData();
    await forgetPhotos();
  } else {
    const dirty: Record<string, string> = {};
    for (const name of collectionNames)
      for (const row of Object.values(tables[name])) dirty[`${name}/${row.id}`] = row.updatedAt;
    useData.setState({ dirty });
  }
  useData.setState({ ownerId: userId, cursor: null });
}

async function push(userId: string) {
  if (!supabase) return;
  const { dirty, tables } = useData.getState();
  for (const name of collectionNames) {
    const keys = Object.keys(dirty).filter((k) => k.startsWith(`${name}/`));
    for (let i = 0; i < keys.length; i += PUSH_SIZE) {
      const sent: Record<string, string> = {};
      const rows = keys.slice(i, i + PUSH_SIZE).flatMap((key) => {
        const row = (tables[name] as Record<string, Synced>)[key.slice(name.length + 1)];
        if (!row) return [];
        sent[key] = row.updatedAt;
        return [toRow(row, userId)];
      });
      if (!rows.length) continue;
      const { error } = await supabase.from(tableNames[name]).upsert(rows, { onConflict: 'user_id,id' });
      if (error) throw error;
      markSent(sent);
    }
  }
}

async function pull(userId: string) {
  if (!supabase) return;
  const { cursor } = useData.getState();
  const since = cursor ? new Date(Date.parse(cursor) - OVERLAP_MS).toISOString() : '1970-01-01T00:00:00Z';
  const changes: RemoteChange[] = [];
  let newest = cursor;

  const readTable = async (name: CollectionName) => {
    for (let from = 0; ; from += PULL_SIZE) {
      const { data, error } = await supabase!
        .from(tableNames[name])
        .select('*')
        .eq('user_id', userId)
        .gt('synced_at', since)
        .order('synced_at')
        .order('id')
        .range(from, from + PULL_SIZE - 1);
      if (error) throw error;
      for (const row of data as Record<string, unknown>[]) {
        const at = row.synced_at as string;
        if (!newest || Date.parse(at) > Date.parse(newest)) newest = at;
        changes.push({ collection: name, row: fromRow(row) } as RemoteChange);
      }
      if (data.length < PULL_SIZE) return;
    }
  };
  await Promise.all(collectionNames.map(readTable));
  if (changes.length || newest !== cursor) mergeRemote(changes, newest);
}

let running: Promise<void> | null = null;
let again = false;

/** One sync at a time; a request made during a run starts one more afterwards. */
export function syncNow(): Promise<void> {
  if (running) {
    again = true;
    return running;
  }
  running = run().finally(() => {
    running = null;
    if (again) {
      again = false;
      void syncNow();
    }
  });
  return running;
}

async function run() {
  const { userId } = useSession.getState();
  if (!supabase || !userId) return;
  useSession.setState({ sync: 'syncing' });
  try {
    await claim(userId);
    // A photo that does not go through must not hold back everything else.
    const photos = await uploadPhotos(userId).then(() => null, (error: unknown) => error ?? new Error('upload'));
    await push(userId);
    await pull(userId);
    if (photos) throw photos;
    await tidyPhotos(userId);
    useSession.setState({ sync: 'idle', lastSync: Date.now() });
  } catch (error) {
    const offline =
      (typeof navigator !== 'undefined' && navigator.onLine === false) ||
      /network|fetch|timed? ?out/i.test((error as Error).message ?? '');
    if (!offline) console.warn('Sync failed', error);
    useSession.setState({ sync: offline ? 'offline' : 'error' });
  }
}

/** Keeps the device and the server together for as long as someone is signed in. */
export function startSync(userId: string) {
  void syncNow();
  let timer: ReturnType<typeof setTimeout> | undefined;
  const soon = (ms: number) => {
    clearTimeout(timer);
    timer = setTimeout(() => void syncNow(), ms);
  };
  const unsubscribe = useData.subscribe((state, previous) => {
    if (state.dirty !== previous.dirty && Object.keys(state.dirty).length) soon(1500);
  });
  const appState = AppState.addEventListener('change', (state) => {
    if (state === 'active') soon(200);
  });
  const interval = setInterval(() => soon(0), 120_000);

  const channel = supabase?.channel(`own:${userId}`);
  for (const table of ['tasks', 'occurrences', 'habit_logs', 'reflections', 'goals', 'milestones', 'routines']) {
    channel?.on(
      'postgres_changes',
      { event: '*', schema: 'public', table, filter: `user_id=eq.${userId}` },
      () => soon(800),
    );
  }
  channel?.subscribe();

  return () => {
    clearTimeout(timer);
    clearInterval(interval);
    unsubscribe();
    appState.remove();
    if (channel) void supabase?.removeChannel(channel);
  };
}
