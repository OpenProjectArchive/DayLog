import { create } from 'zustand';
import { persist } from 'zustand/middleware';

import { toKey } from '@/lib/date';
import { newId } from '@/lib/id';

import { insert } from './data';
import { useSettings } from './settings';
import { appStorage } from './storage';

export type FocusState = {
  phase: 'idle' | 'focus' | 'break';
  taskId: string | null;
  label: string;
  /** Planned length in seconds. */
  length: number;
  /** When the current stretch began; `null` while paused. */
  runningSince: number | null;
  /** Seconds collected before the current stretch. */
  banked: number;
  startedAt: number | null;
  /** Shared with friends who focus at the same time. */
  room: string | null;
};

const idle = {
  phase: 'idle' as const,
  length: 0,
  runningSince: null,
  banked: 0,
  startedAt: null,
  room: null,
};

/**
 * The timer is a pair of timestamps, not a counter, so it stays right through sleep, a closed tab
 * or a restarted app.
 */
export const useFocus = create<FocusState>()(
  persist((): FocusState => ({ ...idle, taskId: null, label: '' }), {
    name: 'daylog.focus',
    version: 1,
    storage: appStorage<FocusState>(),
  }),
);

export const elapsedOf = (s: FocusState, now = Date.now()) =>
  Math.min(s.length, s.banked + (s.runningSince ? (now - s.runningSince) / 1000 : 0));

/** When the running timer will reach zero. */
export const endsAt = (s: FocusState) =>
  s.runningSince ? s.runningSince + (s.length - s.banked) * 1000 : null;

/** Joining a friend takes over their room and ends when they do. */
export function startFocus(taskId: string | null, label: string, friend?: { room: string; endsAt: number }) {
  const now = Date.now();
  useFocus.setState({
    phase: 'focus',
    taskId,
    label,
    length: friend ? Math.max(1, Math.round((friend.endsAt - now) / 1000)) : useSettings.getState().focusMinutes * 60,
    runningSince: now,
    banked: 0,
    startedAt: now,
    room: friend?.room ?? newId(),
  });
}

export const pauseFocus = () =>
  useFocus.setState((s) => (s.runningSince ? { banked: elapsedOf(s), runningSince: null } : s));

export const resumeFocus = () =>
  useFocus.setState((s) => (s.runningSince ? s : { runningSince: Date.now() }));

/** Saves what was done so far. Anything under a minute is treated as a false start. */
function record(s: FocusState) {
  const seconds = Math.round(elapsedOf(s));
  if (s.phase !== 'focus' || seconds < 60 || !s.startedAt) return;
  const started = new Date(s.startedAt);
  insert('focusSessions', {
    taskId: s.taskId,
    label: s.label,
    date: toKey(started),
    startedAt: started.toISOString(),
    seconds,
  });
}

export function stopFocus() {
  record(useFocus.getState());
  useFocus.setState(idle);
}

/** Called when the clock reaches zero: a focus session rolls into a break, a break into idle. */
export function finishPhase() {
  const s = useFocus.getState();
  if (s.phase === 'focus') {
    record(s);
    const now = Date.now();
    useFocus.setState({
      phase: 'break',
      length: useSettings.getState().breakMinutes * 60,
      runningSince: now,
      banked: 0,
      startedAt: now,
    });
  } else {
    useFocus.setState(idle);
  }
}
