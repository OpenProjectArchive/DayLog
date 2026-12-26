import { getLocales } from 'expo-localization';
import { create } from 'zustand';
import { persist } from 'zustand/middleware';

import type { AccentName, CategoryColor } from '@/theme/tokens';
import type { Minutes } from '@/types';

import { appStorage, followOtherTabs } from './storage';

export type Language = 'ko' | 'en';

export type Settings = {
  theme: 'system' | 'light' | 'dark';
  accent: AccentName;
  language: Language;
  name: string;
  avatarColor: CategoryColor;
  weekStart: 0 | 1;
  dayStart: Minutes;
  dayEnd: Minutes;
  capacity: Minutes;
  focusMinutes: number;
  breakMinutes: number;
  reminders: boolean;
  eveningReminder: Minutes | null;
  shareDay: boolean;
  /** Lets friends see that a focus timer is running, and join it. */
  shareFocus: boolean;
  calendarIds: string[];
  onboarded: boolean;
};

const NAME = 'daylog.settings';

const defaults = (): Settings => ({
  theme: 'system',
  accent: 'periwinkle',
  language: getLocales()[0]?.languageCode === 'ko' ? 'ko' : 'en',
  name: '',
  avatarColor: 'periwinkle',
  weekStart: 1,
  dayStart: 7 * 60,
  dayEnd: 24 * 60,
  capacity: 6 * 60,
  focusMinutes: 25,
  breakMinutes: 5,
  reminders: false,
  eveningReminder: null,
  shareDay: false,
  shareFocus: false,
  calendarIds: [],
  onboarded: false,
});

export const useSettings = create<Settings>()(
  persist(defaults, { name: NAME, version: 1, storage: appStorage<Settings>() }),
);

export const setSettings = (patch: Partial<Settings>) => useSettings.setState(patch);
export const resetSettings = () => useSettings.setState(defaults());

followOtherTabs(NAME, () => void useSettings.persist.rehydrate());
