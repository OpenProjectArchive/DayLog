/// <reference types="vite/types/importMeta.d.ts" />
import { PGlite } from '@electric-sql/pglite';
import { beforeAll, describe, expect, it } from 'vitest';

import { fromRow, tableNames, toRow } from '@/lib/rows';
import type { CollectionName } from '@/types';

import { make } from './factory';

const ann = '00000000-0000-4000-8000-00000000000a';
const ben = '00000000-0000-4000-8000-00000000000b';
const cat = '00000000-0000-4000-8000-00000000000c';

const migrations = import.meta.glob<string>('../supabase/migrations/*.sql', { query: '?raw', import: 'default', eager: true });

let db: PGlite;

/** What a hosted project already has before the first migration. */
const project = `
  create role anon; create role authenticated; create role service_role;
  create schema auth;
  create table auth.users (id uuid primary key);
  create function auth.uid() returns uuid language sql stable as
    $$ select nullif(current_setting('request.uid', true), '')::uuid $$;
  grant usage on schema auth to authenticated, anon;
  grant usage on schema public to authenticated, anon;
  alter default privileges in schema public grant all on tables to anon, authenticated;
  create publication supabase_realtime;
  create schema storage;
  create table storage.buckets (id text primary key, name text, public boolean, file_size_limit bigint, allowed_mime_types text[]);
  create table storage.objects (id uuid primary key default gen_random_uuid(), bucket_id text references storage.buckets, name text);
  alter table storage.objects enable row level security;
  create function storage.foldername(name text) returns text[] language sql immutable as
    $$ select (string_to_array(name, '/'))[1:array_length(string_to_array(name, '/'), 1) - 1] $$;
  grant usage on schema storage to authenticated, anon;
  grant select, insert, update, delete on storage.objects to authenticated, anon;
`;

async function as<T = Record<string, unknown>>(who: string | null, sql: string, params: unknown[] = []) {
  return db.transaction(async (tx) => {
    await tx.query(`select set_config('request.uid', $1, true)`, [who ?? '']);
    await tx.exec(`set local role ${who ? 'authenticated' : 'anon'}`);
    return (await tx.query<T>(sql, params)).rows;
  });
}

/** Sends rows the way the REST API does for an upsert. */
function upsert(who: string, name: CollectionName, entity: object) {
  const row = toRow(entity, who);
  const columns = Object.keys(row).map((c) => `"${c}"`);
  const table = `public.${tableNames[name]}`;
  return as(
    who,
    `insert into ${table} (${columns}) select ${columns} from json_populate_recordset(null::${table}, $1::json)
     on conflict (user_id, id) do update set ${columns.map((c) => `${c} = excluded.${c}`)}`,
    [JSON.stringify([row])],
  );
}
const read = async (who: string, name: CollectionName, id: string) =>
  (await as<{ row: Record<string, unknown> }>(who, `select row_to_json(t) as row from public.${tableNames[name]} t where id = $1`, [id])).map((r) => r.row);

beforeAll(async () => {
  db = new PGlite();
  await db.exec(project);
  await db.query(`insert into auth.users values ($1)`, [cat]);
  for (const file of Object.keys(migrations).sort()) await db.exec(migrations[file]!);
  await db.query(`insert into auth.users values ($1), ($2)`, [ann, ben]);
}, 60_000);

describe('synced rows', () => {
  const samples = {
    categories: make('categories', 'c'),
    goals: make('goals', 'g', { dueDate: '2027-01-31' }),
    milestones: make('milestones', 'm', { doneAt: '2026-12-02T03:04:05.678Z' }),
    tasks: make('tasks', 't', {
      start: 570, reminder: 10, order: 1.5,
      recurrence: { freq: 'weekly', interval: 1, weekdays: [1, 3], until: null },
      steps: [{ id: 's1', title: '첫 단계' }], stepsDone: ['s1'],
    }),
    occurrences: make('occurrences', 't:2026-12-24', { skipped: true }),
    habits: make('habits', 'h', { weekdays: [1, 2, 3], sharedId: '00000000-0000-4000-8000-0000000000aa' }),
    habitLogs: make('habitLogs', 'h:2026-12-24'),
    focusSessions: make('focusSessions', 'f', { startedAt: '2026-12-24T00:00:00.000Z' }),
    reflections: make('reflections', 'r', { mood: 4, good: '좋은 하루 🌤', photo: 'a1-b2' }),
    routines: make('routines', 'rt', { items: [{ id: 'i', title: '스트레칭', categoryId: 'c', start: 420, duration: 10 }] }),
  };

  it.each(Object.entries(samples))('%s come back as they were sent', async (name, entity) => {
    await upsert(ann, name as CollectionName, entity);
    const [row] = await read(ann, name as CollectionName, entity.id);
    expect(fromRow(row!)).toEqual(entity);
  });

  it('keeps the newest edit whichever arrives last', async () => {
    await upsert(ann, 'tasks', make('tasks', 'race', { title: 'newer', updatedAt: '2026-05-02T00:00:00.000Z' }));
    await upsert(ann, 'tasks', make('tasks', 'race', { title: 'older', updatedAt: '2026-05-01T00:00:00.000Z' }));
    expect((await read(ann, 'tasks', 'race'))[0]!.title).toBe('newer');
    await upsert(ann, 'tasks', make('tasks', 'race', { title: 'newest', updatedAt: '2026-05-03T00:00:00.000Z' }));
    expect((await read(ann, 'tasks', 'race'))[0]!.title).toBe('newest');
  });

  it('does not let a fast clock win forever', async () => {
    await upsert(ann, 'tasks', make('tasks', 'clock', { updatedAt: '2099-01-01T00:00:00.000Z' }));
    const at = Date.parse((await read(ann, 'tasks', 'clock'))[0]!.updated_at as string);
    expect(at).toBeLessThan(Date.now() + 6 * 60_000);
  });

  it('accepts values beyond the limits after trimming them', async () => {
    await upsert(ann, 'tasks', make('tasks', 'long', { title: '🌤'.repeat(700), duration: 5000 }));
    expect((await read(ann, 'tasks', 'long'))[0]).toMatchObject({ title: '🌤'.repeat(500), duration: 1440 });
  });

  it('hides rows from everyone else', async () => {
    expect(await read(ben, 'tasks', 't')).toEqual([]);
    await expect(as(null, 'select * from public.tasks')).rejects.toThrow(/permission denied/);
    await expect(
      as(ben, `insert into public.categories (user_id, id, name, color, updated_at) values ($1, 'x', 'x', 'teal', now())`, [ann]),
    ).rejects.toThrow(/row-level security/);
  });
});

describe('friends', () => {
  const handle = async (id: string) =>
    (await db.query<{ handle: string }>('select handle from public.profiles where id = $1', [id])).rows[0]!.handle;
  const share = (who: string, date = 'current_date') =>
    as(who, `insert into public.day_shares (user_id, date, done, total, strip, items) values ($1, ${date}, 1, 2, '{}', '[]')`, [who]);
  const seen = async (who: string, table: string) => (await as(who, `select * from public.${table}`)).length;

  it('gives every account a profile, older ones included', async () => {
    for (const id of [ann, ben, cat]) expect(await handle(id)).toMatch(/^user_[0-9a-f]{8}$/);
  });

  it('finds people by exact handle only', async () => {
    expect(await as(ann, 'select id from public.find_profile($1)', [await handle(ben)])).toEqual([{ id: ben }]);
    expect(await as(ann, `select id from public.find_profile('user_%')`)).toEqual([]);
    expect(await seen(ann, 'profiles')).toBe(1);
    await expect(as(null, `select * from public.find_profile('x')`)).rejects.toThrow(/permission denied/);
  });

  it('needs the other person to accept', async () => {
    await share(ben);
    await as(ann, 'insert into public.friendships (requester, addressee) values ($1, $2)', [ann, ben]);
    // Asking back, accepting for them, or arriving already accepted are all refused.
    await expect(as(ben, 'insert into public.friendships (requester, addressee) values ($1, $2)', [ben, ann])).rejects.toThrow(/duplicate key/);
    await as(ann, `update public.friendships set status = 'accepted'`);
    expect(await as(ann, 'select status from public.friendships')).toEqual([{ status: 'pending' }]);
    await expect(
      as(ann, `insert into public.friendships (requester, addressee, status) values ($1, $2, 'accepted')`, [ann, cat]),
    ).rejects.toThrow(/permission denied/);
    expect(await seen(ann, 'day_shares')).toBe(0);
    await expect(as(ann, `insert into public.cheers values ($1, $2, current_date, 'heart')`, [ann, ben])).rejects.toThrow();
    expect(await as(ann, `select public.claim_notice($1, 'request') as ok`, [ben])).toEqual([{ ok: true }]);
    expect(await as(ann, `select public.claim_notice($1, 'request') as ok`, [ben])).toEqual([{ ok: false }]);

    await as(ben, `update public.friendships set status = 'accepted' where requester = $1`, [ann]);
    expect(await seen(ann, 'day_shares')).toBe(1);
    expect(await seen(ann, 'profiles')).toBe(2);
    expect(await seen(cat, 'day_shares')).toBe(0);
  });

  it('lets friends cheer once per kind, and strangers not at all', async () => {
    const cheer = (from: string, to: string) =>
      as(from, `insert into public.cheers (from_user, to_user, date, kind) values ($1, $2, current_date, 'heart')`, [from, to]);
    expect(await as(ann, `select public.claim_notice($1, 'cheer') as ok`, [ben])).toEqual([{ ok: false }]);
    await cheer(ann, ben);
    expect(await as(ann, `select public.claim_notice($1, 'cheer') as ok`, [ben])).toEqual([{ ok: true }]);
    await expect(cheer(ann, ben)).rejects.toThrow(/duplicate key/);
    await expect(cheer(cat, ben)).rejects.toThrow(/row-level security/);
    expect(await seen(ben, 'cheers')).toBe(1);
    expect(await seen(cat, 'cheers')).toBe(0);
  });

  it('forgets shared days after a week', async () => {
    await share(cat, 'current_date - 8');
    await share(cat);
    expect(await seen(cat, 'day_shares')).toBe(1);
  });

  it('shows friends that a timer runs, and nobody else', async () => {
    const room = '00000000-0000-4000-8000-0000000000b0';
    await expect(as(ann, `select public.claim_notice($1, 'focus') as ok`, [ben])).resolves.toEqual([{ ok: false }]);
    await as(ann, `insert into public.focus_now values ($1, $2, now() + interval '25 minutes')`, [ann, room]);
    expect(await as(ben, 'select user_id, room from public.focus_now')).toEqual([{ user_id: ann, room }]);
    expect(await seen(cat, 'focus_now')).toBe(0);
    expect(await as(ann, `select public.claim_notice($1, 'focus') as ok`, [ben])).toEqual([{ ok: true }]);
    await expect(as(ben, `insert into public.focus_now values ($1, $2, now())`, [cat, room])).rejects.toThrow(/row-level security/);
    await expect(as(ben, `insert into public.focus_now values ($1, $2, now() + interval '3 days')`, [ben, room])).rejects.toThrow(/row-level security/);
  });

  it('keeps a shared habit among the people in it', async () => {
    const habit = '00000000-0000-4000-8000-0000000000aa';
    const member = (by: string, who: string, joined: boolean) =>
      as(by, 'insert into public.shared_habit_members (habit_id, user_id, joined) values ($1, $2, $3)', [habit, who, joined]);
    const day = (who: string) =>
      as(who, `insert into public.shared_habit_days values ($1, $2, current_date, true) on conflict (habit_id, user_id, date) do update set done = excluded.done`, [habit, who]);

    await as(ann, `insert into public.shared_habits (id, owner, title, color, weekdays, target) values ($1, $2, '산책', 'mint', '{1,2}', 1)`, [habit, ann]);
    await member(ann, ann, true);
    await member(ann, ben, false);
    // Only friends can be asked, only by the owner, and nobody is signed up by someone else.
    await expect(member(ann, cat, false)).rejects.toThrow(/row-level security/);
    await expect(member(cat, cat, true)).rejects.toThrow(/row-level security/);
    expect(await as(ann, `select public.claim_notice($1, 'habit') as ok`, [ben])).toEqual([{ ok: true }]);
    await day(ann);
    expect(await as(ben, 'select title from public.shared_habits')).toEqual([{ title: '산책' }]);
    expect(await seen(ben, 'shared_habit_days')).toBe(0);
    await expect(day(ben)).rejects.toThrow(/row-level security/);

    await as(ben, 'update public.shared_habit_members set joined = true where habit_id = $1', [habit]);
    await day(ben);
    await day(ben);
    expect(await seen(ann, 'shared_habit_days')).toBe(2);
    for (const table of ['shared_habits', 'shared_habit_members', 'shared_habit_days']) expect(await seen(cat, table)).toBe(0);
  });

  it('leaves each other’s habits when the friendship ends', async () => {
    await as(ben, 'delete from public.friendships');
    expect(await seen(ben, 'shared_habits')).toBe(0);
    expect(await as(ann, 'select user_id from public.shared_habit_members')).toEqual([{ user_id: ann }]);
    expect(await seen(ben, 'focus_now')).toBe(0);
    await as(ann, 'insert into public.friendships (requester, addressee) values ($1, $2)', [ann, ben]);
    await as(ben, `update public.friendships set status = 'accepted'`);
  });

  it('stops sharing when the friendship ends', async () => {
    await as(ann, `insert into public.activities (user_id, kind, title) values ($1, 'goal', 'Done')`, [ann]);
    expect(await seen(ben, 'activities')).toBe(1);
    await as(ann, 'delete from public.friendships');
    expect(await seen(ben, 'activities')).toBe(0);
    expect(await seen(ann, 'day_shares')).toBe(0);
  });
});

it('keeps photos in their owner’s folder', async () => {
  const put = (who: string, name: string) => as(who, `insert into storage.objects (bucket_id, name) values ('photos', $1)`, [name]);
  await put(ann, `${ann}/p.jpg`);
  await expect(put(ben, `${ann}/q.jpg`)).rejects.toThrow(/row-level security/);
  await expect(put(ben, 'p.jpg')).rejects.toThrow(/row-level security/);
  expect(await as(ben, 'select name from storage.objects')).toEqual([]);
  expect(await as(ann, 'select name from storage.objects')).toHaveLength(1);
});

describe('accounts', () => {
  it('moves a phone to whoever signed in on it last', async () => {
    const save = (who: string) => as(who, `select public.save_push_token('tok', 'ios', 'ko')`);
    await save(ann);
    await save(ben);
    expect(await as(ann, 'select * from public.push_tokens')).toEqual([]);
    expect(await as(ben, 'select token from public.push_tokens')).toEqual([{ token: 'tok' }]);
  });

  it('stops AI requests at the daily limit', async () => {
    const results: unknown[] = [];
    for (let i = 0; i < 41; i++) results.push((await as<{ ok: boolean }>(ann, 'select public.use_ai_request() as ok'))[0]!.ok);
    expect(results.filter(Boolean)).toHaveLength(40);
    expect(results.at(-1)).toBe(false);
    await expect(as(ann, 'select * from private.ai_usage')).rejects.toThrow(/permission denied/);
  });

  it('leaves nothing behind when an account is deleted', async () => {
    await db.query('delete from auth.users where id = $1', [ann]);
    for (const table of [...Object.values(tableNames), 'activities'])
      expect((await db.query(`select 1 from public.${table} where user_id = $1`, [ann])).rows).toEqual([]);
  });
});
