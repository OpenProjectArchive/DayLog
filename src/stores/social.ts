import { create } from 'zustand';

import type { Strip } from '@/lib/strip';
import type { CategoryColor } from '@/theme/tokens';
import type { DateKey } from '@/types';

export type CheerKind = 'cheer' | 'heart' | 'flame';
export const cheerKinds: CheerKind[] = ['cheer', 'heart', 'flame'];

export type Person = { id: string; handle: string; name: string; color: CategoryColor };

/** What a friend chose to show of one day. */
export type SharedDay = {
  date: DateKey;
  done: number;
  total: number;
  strip: Strip;
  items: { title: string; done: boolean; color: CategoryColor }[];
};

export type Friend = Person & {
  day: SharedDay | null;
  cheers: Record<CheerKind, number>;
  mine: CheerKind[];
};

export type Activity = { id: string; person: Person; kind: 'milestone' | 'goal'; title: string; detail: string; at: string };
/** A friend whose timer is running. People in one room started or joined it together. */
export type Focusing = { person: Person; room: string; endsAt: number };

export type SharedHabit = {
  id: string;
  owner: string;
  title: string;
  color: CategoryColor;
  weekdays: number[];
  target: number;
  members: { person: Person; me: boolean; joined: boolean; days: DateKey[] }[];
};

export type Request = { person: Person; direction: 'in' | 'out' };

type SocialState = {
  friends: Friend[];
  requests: Request[];
  activity: Activity[];
  focusing: Focusing[];
  shared: SharedHabit[];
  /** Cheers received today. */
  received: { person: Person; kind: CheerKind }[];
  state: 'idle' | 'loading' | 'ready' | 'error';
};

const nobody = (): SocialState => ({
  friends: [],
  requests: [],
  activity: [],
  focusing: [],
  shared: [],
  received: [],
  state: 'idle',
});
export const useSocial = create<SocialState>()(nobody);
/** Friend requests and shared habits that wait for an answer. */
export const waitingForMe = (s: SocialState) =>
  s.requests.filter((r) => r.direction === 'in').length +
  s.shared.filter((k) => k.members.some((m) => m.me && !m.joined)).length;

export const clearSocial = () => useSocial.setState(nobody());
