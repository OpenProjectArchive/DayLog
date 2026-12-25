import AsyncStorage from '@react-native-async-storage/async-storage';
import { AppState, Platform } from 'react-native';
import type { PersistStorage, StorageValue } from 'zustand/middleware';

type Pending = { value: StorageValue<unknown>; timer: ReturnType<typeof setTimeout> };
const pending = new Map<string, Pending>();

function write(name: string) {
  const job = pending.get(name);
  if (!job) return;
  clearTimeout(job.timer);
  pending.delete(name);
  AsyncStorage.setItem(name, JSON.stringify(job.value)).catch((error: unknown) => {
    console.warn(`Could not save ${name}`, error);
  });
}

export const flushStorage = () => [...pending.keys()].forEach(write);

/** Groups bursts of changes (dragging, typing) into one write, and flushes when the app is left. */
export function appStorage<T>(): PersistStorage<T> {
  return {
    getItem: async (name) => {
      const raw = await AsyncStorage.getItem(name);
      return raw ? (JSON.parse(raw) as StorageValue<T>) : null;
    },
    setItem: (name, value) => {
      const previous = pending.get(name);
      if (previous) clearTimeout(previous.timer);
      pending.set(name, { value, timer: setTimeout(() => write(name), 250) });
    },
    removeItem: (name) => AsyncStorage.removeItem(name),
  };
}

AppState.addEventListener('change', (state) => {
  if (state !== 'active') flushStorage();
});

/** Keeps several browser tabs in step: the other tab's save is loaded here too. */
export function followOtherTabs(name: string, rehydrate: () => void) {
  if (Platform.OS !== 'web' || typeof window === 'undefined') return;
  window.addEventListener('pagehide', flushStorage);
  window.addEventListener('storage', (event) => {
    if (event.key === name && !pending.has(name)) rehydrate();
  });
}
