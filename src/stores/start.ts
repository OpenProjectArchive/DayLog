import { translate } from '@/i18n';
import { todayKey } from '@/lib/date';
import { sampleTables } from '@/lib/sample';
import { forgetPhotos } from '@/services/photos';
import type { CategoryColor } from '@/theme/tokens';

import { addCategory, freshColor } from './actions';
import { setEvents } from './calendars';
import { clearData, insert, replaceData } from './data';
import { resetSettings, setSettings, useSettings } from './settings';
import { setDate } from './ui';

/** Fixed ids, so two devices that start separately and then sign in end up with one of each. */
export const starters = [
  { key: 'research', color: 'lilac' },
  { key: 'work', color: 'sky' },
  { key: 'study', color: 'butter' },
  { key: 'exercise', color: 'mint' },
  { key: 'personal', color: 'peach' },
  { key: 'home', color: 'sage' },
] as const satisfies { key: string; color: CategoryColor }[];
export type Starter = (typeof starters)[number]['key'];

export function begin(name: string, chosen: Starter[], own: string[]) {
  const picked = starters.filter((s) => chosen.includes(s.key));
  (picked.length || own.length ? picked : starters.filter((s) => s.key === 'personal')).forEach((s, i) =>
    insert('categories', { name: translate(`cat_${s.key}`), color: s.color, order: i + 1, visibility: 'private' }, `cat-${s.key}`),
  );
  const used: CategoryColor[] = picked.map((s) => s.color);
  for (const title of own) used.push(addCategory(title, freshColor(used)).color);
  setSettings({ name: name.trim(), onboarded: true });
}

export function loadSample() {
  void forgetPhotos();
  replaceData(sampleTables(todayKey(), useSettings.getState().language), { sample: true });
  setDate(todayKey());
  setSettings({ onboarded: true });
}

/** Empties this device and goes back to the welcome screen. Looks and language stay. */
export function startOver() {
  const { theme, accent, language } = useSettings.getState();
  clearData();
  void forgetPhotos();
  setEvents({ device: [], imported: [] });
  resetSettings();
  setSettings({ theme, accent, language });
  setDate(todayKey());
}
