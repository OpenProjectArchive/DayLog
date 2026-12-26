import * as AppleAuthentication from 'expo-apple-authentication';
import * as Crypto from 'expo-crypto';
import * as Linking from 'expo-linking';
import * as WebBrowser from 'expo-web-browser';
import { Platform } from 'react-native';

import { useData } from '@/stores/data';
import { useSession } from '@/stores/session';
import { startOver } from '@/stores/start';

import { photosWaiting } from './photos';
import { unregisterPush } from './push';
import { supabase } from './supabase';
import { syncNow } from './sync';

WebBrowser.maybeCompleteAuthSession();

function client() {
  if (!supabase) throw new Error('Supabase is not configured');
  return supabase;
}

export async function sendCode(email: string) {
  const { error } = await client().auth.signInWithOtp({ email, options: { shouldCreateUser: true } });
  if (error) throw error;
}

export async function verifyCode(email: string, token: string) {
  const { error } = await client().auth.verifyOtp({ email, token, type: 'email' });
  if (error) throw error;
}

async function signInWithBrowser(provider: 'google' | 'apple') {
  const redirectTo =
    Platform.OS === 'web'
      ? `${window.location.origin}${process.env.EXPO_BASE_URL ?? ''}/`
      : Linking.createURL('/');
  const { data, error } = await client().auth.signInWithOAuth({
    provider,
    options: { redirectTo, skipBrowserRedirect: Platform.OS !== 'web' },
  });
  if (error) throw error;
  if (Platform.OS === 'web') return;

  const result = await WebBrowser.openAuthSessionAsync(data.url!, redirectTo);
  if (result.type !== 'success') return;
  const code = new URL(result.url).searchParams.get('code');
  if (!code) throw new Error('The sign-in page returned no code');
  const exchange = await client().auth.exchangeCodeForSession(code);
  if (exchange.error) throw exchange.error;
}

export const signInWithGoogle = () => signInWithBrowser('google');

export async function signInWithApple() {
  if (Platform.OS !== 'ios') return signInWithBrowser('apple');
  const nonce = Crypto.randomUUID();
  const hashed = await Crypto.digestStringAsync(Crypto.CryptoDigestAlgorithm.SHA256, nonce);
  try {
    const credential = await AppleAuthentication.signInAsync({
      requestedScopes: [
        AppleAuthentication.AppleAuthenticationScope.FULL_NAME,
        AppleAuthentication.AppleAuthenticationScope.EMAIL,
      ],
      nonce: hashed,
    });
    const { error } = await client().auth.signInWithIdToken({
      provider: 'apple',
      token: credential.identityToken!,
      nonce,
    });
    if (error) throw error;
  } catch (error) {
    if ((error as { code?: string }).code !== 'ERR_REQUEST_CANCELED') throw error;
  }
}

/** Uploads what is left, then clears this device. Refuses while something is still unsent. */
export async function signOut(): Promise<'done' | 'unsent'> {
  await syncNow();
  if (Object.keys(useData.getState().dirty).length > 0 || photosWaiting().length > 0) return 'unsent';
  await unregisterPush();
  await client().auth.signOut({ scope: 'local' });
  startOver();
  return 'done';
}

/** Deletes the account and everything stored for it on the server. */
export async function deleteAccount() {
  const { error } = await client().functions.invoke('delete-account', { method: 'POST' });
  if (error) throw error;
  await client().auth.signOut({ scope: 'local' });
  startOver();
}

export function watchSession() {
  if (!supabase) return () => {};
  const { data } = supabase.auth.onAuthStateChange((_event, session) => {
    const user = session?.user;
    useSession.setState(
      user
        ? { status: 'signedIn', userId: user.id, email: user.email ?? null }
        : { status: 'signedOut', userId: null, email: null, handle: null, lastSync: null },
    );
  });
  return () => data.subscription.unsubscribe();
}
