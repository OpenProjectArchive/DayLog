import { addDays, range, todayKey } from '@/lib/date';
import { alive } from '@/lib/day';
import { newId } from '@/lib/id';
import { habitCount } from '@/lib/stats';
import { getTables, insert, nextOrder, update } from '@/stores/data';
import { endsAt, useFocus } from '@/stores/focus';
import { useSession } from '@/stores/session';
import { useSettings } from '@/stores/settings';
import { useSocial, type SharedHabit } from '@/stores/social';
import type { Habit } from '@/types';

import { loadSocial, notify } from './social';
import { supabase } from './supabase';

let shownFocus: string | null = null;
let focusQueue = Promise.resolve();

/** Tells friends that a timer runs and until when. The task's name never leaves this device. */
export function publishFocus() {
  // In turn, so that a quick start and stop cannot arrive the wrong way round.
  focusQueue = focusQueue.then(sendFocus).catch((error) => console.warn('Could not share the timer', error));
  return focusQueue;
}

async function sendFocus() {
  const { userId } = useSession.getState();
  if (!supabase || !userId) return;
  const focus = useFocus.getState();
  const end = endsAt(focus);
  const show = useSettings.getState().shareFocus && focus.phase === 'focus' && end && end > Date.now() && focus.room;
  const next = show ? `${userId}/${focus.room}/${end}` : `${userId}/off`;
  if (next === shownFocus) return;
  const { error } = show
    ? await supabase.from('focus_now').upsert({ user_id: userId, room: focus.room, ends_at: new Date(end).toISOString() })
    : await supabase.from('focus_now').delete().eq('user_id', userId);
  if (!error) shownFocus = next;
}

export const inviteToFocus = async (friendId: string) => {
  // The invitation is only sent while the timer can be seen, so it has to be up first.
  await publishFocus();
  await notify(friendId, 'focus');
};

export const sharedOf = (habit: Pick<Habit, 'sharedId'>, shared: SharedHabit[]) =>
  habit.sharedId ? shared.find((s) => s.id === habit.sharedId) : undefined;

/** Starts keeping a habit together, or asks more friends to one already shared. */
export async function shareHabit(habit: Habit, friendIds: string[]): Promise<boolean> {
  const { userId } = useSession.getState();
  if (!supabase || !userId || !friendIds.length) return false;
  let id = sharedOf(habit, useSocial.getState().shared)?.id;
  if (!id) {
    id = newId();
    const { title, color, weekdays, target } = habit;
    const made = await supabase.from('shared_habits').insert({ id, owner: userId, title, color, weekdays, target });
    if (made.error) return false;
    const joined = await supabase.from('shared_habit_members').insert({ habit_id: id, user_id: userId, joined: true });
    if (joined.error) {
      await supabase.from('shared_habits').delete().eq('id', id);
      return false;
    }
    update('habits', habit.id, { sharedId: id });
  }
  const { error } = await supabase
    .from('shared_habit_members')
    .insert(friendIds.map((user) => ({ habit_id: id, user_id: user, joined: false })));
  if (!error) for (const friend of friendIds) void notify(friend, 'habit');
  await loadSocial();
  return !error;
}

export async function joinHabit(shared: SharedHabit): Promise<boolean> {
  const { userId } = useSession.getState();
  if (!supabase || !userId) return false;
  const { error } = await supabase
    .from('shared_habit_members')
    .update({ joined: true })
    .match({ habit_id: shared.id, user_id: userId });
  if (error) return false;
  if (!alive(getTables().habits).some((h) => h.sharedId === shared.id)) {
    const { title, color, weekdays, target } = shared;
    insert('habits', { title, color, weekdays, target, startDate: todayKey(), order: nextOrder('habits'), sharedId: shared.id });
  }
  await loadSocial();
  return true;
}

/** The person who started it ends it for everyone; anyone else only leaves. The habit itself stays. */
export async function leaveHabit(shared: SharedHabit) {
  const { userId } = useSession.getState();
  if (!supabase || !userId) return false;
  const { error } =
    shared.owner === userId
      ? await supabase.from('shared_habits').delete().eq('id', shared.id)
      : await supabase.from('shared_habit_members').delete().match({ habit_id: shared.id, user_id: userId });
  if (error) return false;
  for (const habit of alive(getTables().habits)) if (habit.sharedId === shared.id) update('habits', habit.id, { sharedId: null });
  await loadSocial();
  return true;
}

/** Sends the days of the past week on which the server and this device disagree. */
export async function publishHabitDays() {
  const { userId } = useSession.getState();
  if (!supabase || !userId) return;
  const { habits, habitLogs } = getTables();
  const { shared } = useSocial.getState();
  const week = range(addDays(todayKey(), -6), 7);
  const rows = alive(habits).flatMap((habit) => {
    const mine = sharedOf(habit, shared)?.members.find((m) => m.me && m.joined);
    if (!mine) return [];
    return week.flatMap((date) => {
      const done = habitCount(habitLogs, habit.id, date) >= habit.target;
      return done === mine.days.includes(date) ? [] : [{ habit_id: habit.sharedId!, user_id: userId, date, done }];
    });
  });
  if (!rows.length) return;
  const { error } = await supabase.from('shared_habit_days').upsert(rows, { onConflict: 'habit_id,user_id,date' });
  if (error) return;
  useSocial.setState((s) => ({
    shared: s.shared.map((k) => ({
      ...k,
      members: k.members.map((m) => {
        if (!m.me) return m;
        const changed = rows.filter((r) => r.habit_id === k.id);
        const gone = new Set(changed.map((r) => r.date));
        return { ...m, days: [...m.days.filter((d) => !gone.has(d)), ...changed.filter((r) => r.done).map((r) => r.date)] };
      }),
    })),
  }));
}
