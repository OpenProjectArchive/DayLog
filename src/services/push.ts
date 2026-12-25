import Constants from 'expo-constants';
import * as Device from 'expo-device';
import * as Notifications from 'expo-notifications';
import { Platform } from 'react-native';

import { translate } from '@/i18n';
import { useSession } from '@/stores/session';
import { useSettings } from '@/stores/settings';

import { supabase } from './supabase';

let token: string | null = null;

/** Registers this phone for messages from friends. Needs a development or store build. */
export async function registerPush() {
  const { userId } = useSession.getState();
  const projectId = Constants.expoConfig?.extra?.eas?.projectId as string | undefined;
  if (!supabase || !userId || !Device.isDevice || !projectId || !useSettings.getState().reminders) return;
  try {
    if (Platform.OS === 'android')
      await Notifications.setNotificationChannelAsync('friends', {
        name: translate('friends'),
        // eslint-disable-next-line import/namespace -- exported through a file the rule cannot follow
        importance: Notifications.AndroidImportance.DEFAULT,
      });
    token = (await Notifications.getExpoPushTokenAsync({ projectId })).data;
    const { error } = await supabase.rpc('save_push_token', {
      new_token: token,
      new_platform: Platform.OS,
      new_language: useSettings.getState().language,
    });
    if (error) throw error;
  } catch (error) {
    console.warn('Push registration failed', error);
  }
}

export async function unregisterPush() {
  if (supabase && token) await supabase.from('push_tokens').delete().eq('token', token);
  token = null;
}
