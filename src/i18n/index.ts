import { useCallback, useMemo } from 'react';

import { useSettings, type Language } from '@/stores/settings';

import { createFormat } from './format';
import { strings, type Key } from './strings';

export type { Key };
export type Vars = Record<string, string | number>;

function render(language: Language, key: Key, vars?: Vars): string {
  const text: string = strings[key][language === 'ko' ? 0 : 1];
  if (!vars) return text;
  return text.replace(/\{(\w+)(?:\|([^|}]*)\|([^}]*))?\}/g, (whole, name: string, one?: string, many?: string) => {
    const value = vars[name];
    if (value === undefined) return whole;
    return one === undefined ? String(value) : value === 1 ? one : many!;
  });
}

/** For code outside components, such as notifications. */
export const translate = (key: Key, vars?: Vars) => render(useSettings.getState().language, key, vars);

export function useT() {
  const language = useSettings((s) => s.language);
  return useCallback((key: Key, vars?: Vars) => render(language, key, vars), [language]);
}

export function useFormat() {
  const language = useSettings((s) => s.language);
  return useMemo(() => createFormat(language), [language]);
}
