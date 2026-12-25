import AsyncStorage from '@react-native-async-storage/async-storage';
import { createClient } from '@supabase/supabase-js';
import * as SecureStore from 'expo-secure-store';
import { AppState, Platform } from 'react-native';

const url = process.env.EXPO_PUBLIC_SUPABASE_URL;
const key = process.env.EXPO_PUBLIC_SUPABASE_PUBLISHABLE_KEY;

/** SecureStore entries are limited to about 2 KB, so the session is kept in pieces. */
const CHUNK = 600;
const secureStorage = {
  async getItem(name: string) {
    const count = Number(await SecureStore.getItemAsync(`${name}.count`));
    if (!count) return null;
    const parts = await Promise.all(
      Array.from({ length: count }, (_, i) => SecureStore.getItemAsync(`${name}.${i}`)),
    );
    return parts.some((p) => p === null) ? null : parts.join('');
  },
  async setItem(name: string, value: string) {
    await secureStorage.removeItem(name);
    const count = Math.ceil(value.length / CHUNK);
    for (let i = 0; i < count; i++)
      await SecureStore.setItemAsync(`${name}.${i}`, value.slice(i * CHUNK, (i + 1) * CHUNK));
    await SecureStore.setItemAsync(`${name}.count`, String(count));
  },
  async removeItem(name: string) {
    const count = Number(await SecureStore.getItemAsync(`${name}.count`));
    await SecureStore.deleteItemAsync(`${name}.count`);
    for (let i = 0; i < count; i++) await SecureStore.deleteItemAsync(`${name}.${i}`);
  },
};

/** `null` until the project keys are set; everything local keeps working without it. */
export const supabase =
  url && key
    ? createClient(url, key, {
        auth: {
          storage: Platform.OS === 'web' ? AsyncStorage : secureStorage,
          autoRefreshToken: true,
          persistSession: true,
          detectSessionInUrl: Platform.OS === 'web',
          flowType: 'pkce',
        },
      })
    : null;

if (supabase && Platform.OS !== 'web') {
  AppState.addEventListener('change', (state) => {
    if (state === 'active') void supabase.auth.startAutoRefresh();
    else void supabase.auth.stopAutoRefresh();
  });
}
