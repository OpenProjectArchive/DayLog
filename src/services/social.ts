import { addDays, todayKey } from '@/lib/date';
import { alive, itemsOn, occurrenceId } from '@/lib/day';
import { buildStrip } from '@/lib/strip';
import { useData } from '@/stores/data';
import { useSession } from '@/stores/session';
import { useSettings } from '@/stores/settings';
import {
  cheerKinds,
  clearSocial,
  useSocial,
  type Activity,
  type CheerKind,
  type Friend,
  type Person,
  type SharedDay,
  type SharedHabit,
} from '@/stores/social';
import type { CategoryColor } from '@/theme/tokens';
import type { DateKey, Goal, Milestone } from '@/types';

import { supabase } from './supabase';

type ProfileRow = { id: string; handle: string; display_name: string; avatar_color: CategoryColor };
type FriendshipRow = { requester: string; addressee: string; status: 'pending' | 'accepted' };
type FocusRow = { user_id: string; room: string; ends_at: string };
type HabitRow = Omit<SharedHabit, 'members'>;
type MemberRow = { habit_id: string; user_id: string; joined: boolean };
type HabitDayRow = { habit_id: string; user_id: string; date: DateKey };
type CheerRow = { from_user: string; to_user: string; kind: CheerKind };

const person = (row: ProfileRow): Person => ({
  id: row.id,
  handle: row.handle,
  name: row.display_name || row.handle,
  color: row.avatar_color,
});

const noCheers = (): Record<CheerKind, number> => ({ cheer: 0, heart: 0, flame: 0 });

/** Builds the shared view of a day from categories marked "friends"; nothing else leaves the device. */
export function shareableDay(date: DateKey): SharedDay {
  const { tables } = useData.getState();
  const items = itemsOn(tables, date).filter(
    (i) => tables.categories[i.task.categoryId]?.visibility === 'friends',
  );
  return {
    date,
    done: items.filter((i) => i.done).length,
    total: items.length,
    strip: buildStrip(items, tables.categories, {
      doneTimes: Object.fromEntries(
        items.map((i) => [i.key, tables.occurrences[occurrenceId(i.task.id, date)]?.doneAt ?? null]),
      ),
    }),
    items: items.slice(0, 30).map((i) => ({
      title: i.task.title,
      done: i.done,
      color: tables.categories[i.task.categoryId]!.color,
    })),
  };
}

let lastShared = '';

export async function publishDay() {
  const { userId } = useSession.getState();
  if (!supabase || !userId) return;
  const date = todayKey();
  if (!useSettings.getState().shareDay) {
    if (lastShared !== 'off') {
      const { error } = await supabase.from('day_shares').delete().eq('user_id', userId);
      if (!error) lastShared = 'off';
    }
    return;
  }
  const { done, total, strip, items } = shareableDay(date);
  const body = JSON.stringify({ date, done, total, strip, items });
  if (body === lastShared) return;
  const { error } = await supabase
    .from('day_shares')
    .upsert({ user_id: userId, date, done, total, strip, items }, { onConflict: 'user_id,date' });
  if (!error) lastShared = body;
}

export async function saveProfile() {
  const { userId } = useSession.getState();
  if (!supabase || !userId) return;
  const { name, avatarColor } = useSettings.getState();
  await supabase.from('profiles').update({ display_name: name, avatar_color: avatarColor }).eq('id', userId);
}

export async function loadOwnProfile() {
  const { userId } = useSession.getState();
  if (!supabase || !userId) return;
  const { data } = await supabase.from('profiles').select('id, handle, display_name, avatar_color').eq('id', userId).single<ProfileRow>();
  if (!data) return;
  useSession.setState({ handle: data.handle });
  if (data.display_name && !useSettings.getState().name)
    useSettings.setState({ name: data.display_name, avatarColor: data.avatar_color });
  else await saveProfile();
}

export async function setHandle(handle: string): Promise<'ok' | 'taken' | 'invalid'> {
  const { userId } = useSession.getState();
  if (!supabase || !userId) return 'invalid';
  if (!/^[a-z0-9_]{3,20}$/.test(handle)) return 'invalid';
  const { error } = await supabase.from('profiles').update({ handle }).eq('id', userId);
  if (error) return error.code === '23505' ? 'taken' : 'invalid';
  useSession.setState({ handle });
  return 'ok';
}

export async function loadSocial() {
  const { userId } = useSession.getState();
  if (!supabase || !userId) return;
  if (useSocial.getState().state === 'idle') useSocial.setState({ state: 'loading' });
  const today = todayKey();
  try {
    const [links, members] = await Promise.all([
      supabase.from('friendships').select('requester, addressee, status').returns<FriendshipRow[]>(),
      supabase.from('shared_habit_members').select('habit_id, user_id, joined').order('created_at').returns<MemberRow[]>(),
    ]);
    if (links.error) throw links.error;
    if (members.error) throw members.error;
    // Someone in the same habit is not always a friend.
    const others = [
      ...new Set([
        ...links.data.map((l) => (l.requester === userId ? l.addressee : l.requester)),
        ...members.data.map((m) => m.user_id),
      ]),
    ];
    const accepted = links.data
      .filter((l) => l.status === 'accepted')
      .map((l) => (l.requester === userId ? l.addressee : l.requester));

    const [profiles, days, cheers, activity, focus, habits, habitDays] = await Promise.all([
      supabase.from('profiles').select('id, handle, display_name, avatar_color').in('id', others).returns<ProfileRow[]>(),
      supabase.from('day_shares').select('*').in('user_id', accepted).eq('date', today),
      supabase.from('cheers').select('from_user, to_user, kind').eq('date', today).returns<CheerRow[]>(),
      supabase.from('activities').select('*').order('created_at', { ascending: false }).limit(30),
      supabase.from('focus_now').select('user_id, room, ends_at').in('user_id', accepted).gt('ends_at', new Date().toISOString()).returns<FocusRow[]>(),
      supabase.from('shared_habits').select('id, owner, title, color, weekdays, target').order('created_at').returns<HabitRow[]>(),
      supabase.from('shared_habit_days').select('habit_id, user_id, date').eq('done', true).gte('date', addDays(today, -6)).returns<HabitDayRow[]>(),
    ]);
    for (const r of [profiles, days, cheers, activity, focus, habits, habitDays]) if (r.error) throw r.error;

    const people = new Map((profiles.data ?? []).map((p) => [p.id, person(p)]));
    const { name, avatarColor } = useSettings.getState();
    people.set(userId, { id: userId, handle: useSession.getState().handle ?? '', name, color: avatarColor });
    const dayOf = new Map((days.data ?? []).map((d) => [d.user_id as string, d as unknown as SharedDay]));

    const friends: Friend[] = accepted.flatMap((id) => {
      const who = people.get(id);
      if (!who) return [];
      const got = (cheers.data ?? []).filter((c) => c.to_user === id);
      const counts = noCheers();
      for (const c of got) counts[c.kind]++;
      return [{ ...who, day: dayOf.get(id) ?? null, cheers: counts, mine: got.filter((c) => c.from_user === userId).map((c) => c.kind) }];
    });

    useSocial.setState({
      state: 'ready',
      friends: friends.sort((a, b) => a.name.localeCompare(b.name)),
      requests: links.data
        .filter((l) => l.status === 'pending')
        .flatMap((l) => {
          const incoming = l.addressee === userId;
          const who = people.get(incoming ? l.requester : l.addressee);
          return who ? [{ person: who, direction: incoming ? ('in' as const) : ('out' as const) }] : [];
        }),
      received: (cheers.data ?? [])
        .filter((c) => c.to_user === userId)
        .flatMap((c) => {
          const who = people.get(c.from_user);
          return who ? [{ person: who, kind: c.kind }] : [];
        }),
      focusing: (focus.data ?? []).flatMap((x) => {
        const who = people.get(x.user_id);
        return who ? [{ person: who, room: x.room, endsAt: Date.parse(x.ends_at) }] : [];
      }),
      shared: (habits.data ?? []).map((h) => ({
        ...h,
        members: members.data
          .filter((m) => m.habit_id === h.id)
          .flatMap((m) => {
            const who = people.get(m.user_id);
            const kept = (habitDays.data ?? []).filter((d) => d.habit_id === h.id && d.user_id === m.user_id);
            return who ? [{ person: who, me: m.user_id === userId, joined: m.joined, days: kept.map((d) => d.date) }] : [];
          }),
      })),
      activity: (activity.data ?? []).flatMap((a): Activity[] => {
        const who = people.get(a.user_id as string);
        return who ? [{ id: a.id, person: who, kind: a.kind, title: a.title, detail: a.detail, at: a.created_at }] : [];
      }),
    });
  } catch (error) {
    console.warn('Could not load friends', error);
    useSocial.setState((s) => ({ state: s.state === 'ready' ? 'ready' : 'error' }));
  }
}

export function watchSocial(userId: string) {
  if (!supabase) return () => {};
  void loadSocial();
  let timer: ReturnType<typeof setTimeout> | undefined;
  const refresh = () => {
    clearTimeout(timer);
    timer = setTimeout(() => void loadSocial(), 500);
  };
  const channel = supabase
    .channel(`social:${userId}`)
    .on('postgres_changes', { event: '*', schema: 'public', table: 'friendships' }, refresh)
    .on('postgres_changes', { event: '*', schema: 'public', table: 'day_shares' }, refresh)
    .on('postgres_changes', { event: '*', schema: 'public', table: 'cheers' }, refresh)
    .on('postgres_changes', { event: '*', schema: 'public', table: 'focus_now' }, refresh)
    .on('postgres_changes', { event: '*', schema: 'public', table: 'shared_habits' }, refresh)
    .on('postgres_changes', { event: '*', schema: 'public', table: 'shared_habit_members' }, refresh)
    .on('postgres_changes', { event: '*', schema: 'public', table: 'shared_habit_days' }, refresh)
    .subscribe();
  return () => {
    clearTimeout(timer);
    void supabase?.removeChannel(channel);
    clearSocial();
  };
}

export async function requestFriend(handle: string): Promise<'sent' | 'notFound' | 'exists' | 'error'> {
  const { userId } = useSession.getState();
  if (!supabase || !userId) return 'error';
  const { data, error } = await supabase.rpc('find_profile', { wanted: handle.trim().replace(/^@/, '').toLowerCase() });
  if (error) return 'error';
  const found = (data as ProfileRow[])[0];
  if (!found || found.id === userId) return 'notFound';
  const insert = await supabase.from('friendships').insert({ requester: userId, addressee: found.id });
  if (insert.error) return insert.error.code === '23505' ? 'exists' : 'error';
  void notify(found.id, 'request');
  await loadSocial();
  return 'sent';
}

export async function acceptFriend(id: string) {
  const { userId } = useSession.getState();
  if (!supabase || !userId) return;
  await supabase.from('friendships').update({ status: 'accepted' }).eq('requester', id).eq('addressee', userId);
  void notify(id, 'accepted');
  await loadSocial();
}

export async function removeFriend(id: string) {
  const { userId } = useSession.getState();
  if (!supabase || !userId) return;
  await supabase
    .from('friendships')
    .delete()
    .or(`and(requester.eq.${userId},addressee.eq.${id}),and(requester.eq.${id},addressee.eq.${userId})`);
  await loadSocial();
}

/** Shows at once, and is put back if the server refuses. */
export async function toggleCheer(friendId: string, kind: CheerKind) {
  const before = useSocial.getState().friends;
  const friend = before.find((f) => f.id === friendId);
  if (!friend) return;
  const on = !friend.mine.includes(kind);
  useSocial.setState({
    friends: before.map((f) =>
      f.id === friendId
        ? {
            ...f,
            mine: on ? [...f.mine, kind] : f.mine.filter((k) => k !== kind),
            cheers: { ...f.cheers, [kind]: f.cheers[kind] + (on ? 1 : -1) },
          }
        : f,
    ),
  });
  const { userId } = useSession.getState();
  if (!supabase || !userId) return; // sample friends
  const row = { from_user: userId, to_user: friendId, date: todayKey(), kind };
  const { error } = on
    ? await supabase.from('cheers').insert(row)
    : await supabase.from('cheers').delete().match(row);
  if (error) useSocial.setState({ friends: before });
  else if (on) void notify(friendId, 'cheer');
}

export async function notify(to: string, kind: 'cheer' | 'request' | 'accepted' | 'focus' | 'habit') {
  await supabase?.functions.invoke('notify', { body: { to, kind } }).catch(() => {});
}

/** Tells friends about a finished step, only for goals in a category shared with them. */
export async function shareMilestone(goal: Goal, step: Milestone) {
  const { userId } = useSession.getState();
  const { tables } = useData.getState();
  if (!supabase || !userId || !useSettings.getState().shareDay) return;
  if (!goal.categoryId || tables.categories[goal.categoryId]?.visibility !== 'friends') return;
  const left = alive(tables.milestones).some((m) => m.goalId === goal.id && !m.doneAt);
  await supabase.from('activities').insert({
    user_id: userId,
    kind: left ? 'milestone' : 'goal',
    title: left ? step.title : goal.title,
    detail: left ? goal.title : '',
  });
}

export { cheerKinds };
