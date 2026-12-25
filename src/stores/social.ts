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
export type Request = { person: Person; direction: 'in' | 'out' };

type SocialState = {
  friends: Friend[];
  requests: Request[];
  activity: Activity[];
  /** Cheers received today. */
  received: { person: Person; kind: CheerKind }[];
  state: 'idle' | 'loading' | 'ready' | 'error';
};

export const useSocial = create<SocialState>()(() => ({
  friends: [],
  requests: [],
  activity: [],
  received: [],
  state: 'idle',
}));
