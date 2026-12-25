import * as SystemUI from 'expo-system-ui';
import { router } from 'expo-router';
import { useEffect, useRef } from 'react';
import { AppState, Platform } from 'react-native';

import { useNow } from '@/hooks/use-now';
import { alive } from '@/lib/day';
import { sampleFriends } from '@/lib/sample';
import { watchSession } from '@/services/auth';
import { refreshDeviceEvents } from '@/services/calendar';
import { refreshReminders, watchNotificationTaps } from '@/services/notifications';
import { registerPush } from '@/services/push';
import { loadOwnProfile, publishDay, watchSocial } from '@/services/social';
import { startSync } from '@/services/sync';
import { useData } from '@/stores/data';
import { endsAt, finishPhase, stopFocus, useFocus } from '@/stores/focus';
import { useSession } from '@/stores/session';
import { setSettings, useSettings } from '@/stores/settings';
import { useSocial } from '@/stores/social';
import { openSheet, setDate, useUi } from '@/stores/ui';
import { useTheme } from '@/theme';

/** Everything that keeps running whatever screen is open. Draws nothing. */
export function Background() {
  const { today } = useNow();
  const { c, scheme } = useTheme();
  const tables = useData((s) => s.tables);
  const sample = useData((s) => s.sample);
  const { reminders, eveningReminder, language, shareDay, onboarded } = useSettings();
  const userId = useSession((s) => s.userId);
  const focus = useFocus();

  useEffect(() => {
    void SystemUI.setBackgroundColorAsync(c.surface);
    if (Platform.OS === 'web') document.documentElement.style.colorScheme = scheme;
  }, [c, scheme]);
  useEffect(() => {
    if (Platform.OS === 'web') document.documentElement.lang = language;
  }, [language]);

  // When the day turns over, someone looking at "today" moves with it.
  const lastToday = useRef(today);
  useEffect(() => {
    if (useUi.getState().date === lastToday.current) setDate(today);
    lastToday.current = today;
  }, [today]);

  useEffect(() => watchSession(), []);
  useEffect(() => watchNotificationTaps((url) => router.navigate(url)), []);
  useEffect(() => {
    if (!userId) return;
    void loadOwnProfile();
    void registerPush();
    const stopSync = startSync(userId);
    const stopSocial = watchSocial(userId);
    return () => {
      stopSync();
      stopSocial();
    };
  }, [userId]);

  // An account that already has a life in it skips the welcome screen.
  useEffect(() => {
    if (userId && !onboarded && alive(tables.categories).length > 0) setSettings({ onboarded: true });
  }, [userId, onboarded, tables.categories]);

  useEffect(() => {
    if (!sample) return;
    useSocial.setState({ friends: sampleFriends(today, language) });
    return () => useSocial.setState({ friends: [] });
  }, [sample, today, language]);

  useEffect(() => {
    if (!userId) return;
    const timer = setTimeout(() => void publishDay(), 1500);
    return () => clearTimeout(timer);
  }, [userId, tables, shareDay, today]);

  useEffect(() => {
    const timer = setTimeout(() => void refreshReminders(), 800);
    return () => clearTimeout(timer);
  }, [tables.tasks, tables.occurrences, reminders, eveningReminder, language, focus, today]);
  useEffect(() => {
    if (reminders) void registerPush();
  }, [reminders, language]);

  useEffect(() => {
    void refreshDeviceEvents();
    const sub = AppState.addEventListener('change', (state) => {
      if (state === 'active') void refreshDeviceEvents();
    });
    return () => sub.remove();
  }, [today]);

  // The timer is made of timestamps, so this only has to act when it reaches zero.
  useEffect(() => {
    const end = endsAt(focus);
    if (!end) return;
    const act = () => {
      const late = Date.now() - end;
      if (late < 0) return;
      finishPhase();
      // Coming back long after it ended: the break is over too.
      if (late > useSettings.getState().breakMinutes * 60_000) stopFocus();
    };
    const timer = setTimeout(act, Math.max(0, end - Date.now()) + 30);
    const sub = AppState.addEventListener('change', (state) => state === 'active' && act());
    return () => {
      clearTimeout(timer);
      sub.remove();
    };
  }, [focus]);

  // N writes a task, T goes to today.
  useEffect(() => {
    if (Platform.OS !== 'web') return;
    const onKey = (e: KeyboardEvent) => {
      const el = e.target as HTMLElement;
      if (e.metaKey || e.ctrlKey || e.altKey || e.isComposing || el.closest('input, textarea, [role=dialog]')) return;
      if (useUi.getState().sheet || !useSettings.getState().onboarded) return;
      if (e.code === 'KeyN') {
        e.preventDefault();
        openSheet({ name: 'quick', date: useUi.getState().date });
      } else if (e.code === 'KeyT') setDate(today);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [today]);

  return null;
}
