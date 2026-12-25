import { create } from 'zustand';

import { supabase } from '@/services/supabase';

export type SyncState = 'idle' | 'syncing' | 'offline' | 'error';

type Session = {
  /** `off` means this build has no server configured. */
  status: 'off' | 'loading' | 'signedOut' | 'signedIn';
  userId: string | null;
  email: string | null;
  handle: string | null;
  sync: SyncState;
  lastSync: number | null;
};

export const useSession = create<Session>()(() => ({
  status: supabase ? 'loading' : 'off',
  userId: null,
  email: null,
  handle: null,
  sync: 'idle',
  lastSync: null,
}));
