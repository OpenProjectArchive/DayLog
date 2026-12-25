import { translate } from '@/i18n';
import { todayKey } from '@/lib/date';
import { sampleTables } from '@/lib/sample';
import type { CategoryColor } from '@/theme/tokens';

import { setEvents } from './calendars';
import { clearData, insert, replaceData } from './data';
import { resetSettings, setSettings, useSettings } from './settings';
import { setDate } from './ui';

/** Fixed ids, so two devices that start separately and then sign in end up with one of each. */
export const starters = [
  { key: 'research', color: 'periwinkle' },
  { key: 'work', color: 'azure' },
  { key: 'study', color: 'amber' },
  { key: 'exercise', color: 'teal' },
  { key: 'personal', color: 'coral' },
  { key: 'home', color: 'olive' },
] as const satisfies { key: string; color: CategoryColor }[];
export type Starter = (typeof starters)[number]['key'];

export function begin(name: string, chosen: Starter[]) {
  const picked = starters.filter((s) => chosen.includes(s.key));
  (picked.length ? picked : starters.filter((s) => s.key === 'personal')).forEach((s, i) =>
    insert('categories', { name: translate(`cat_${s.key}`), color: s.color, order: i + 1, visibility: 'private' }, `cat-${s.key}`),
  );
  setSettings({ name: name.trim(), onboarded: true });
}

export function loadSample() {
  replaceData(sampleTables(todayKey(), useSettings.getState().language), { sample: true });
  setDate(todayKey());
  setSettings({ onboarded: true });
}

/** Empties this device and goes back to the welcome screen. Looks and language stay. */
export function startOver() {
  const { theme, accent, language } = useSettings.getState();
  clearData();
  setEvents({ device: [], imported: [] });
  resetSettings();
  setSettings({ theme, accent, language });
  setDate(todayKey());
}
