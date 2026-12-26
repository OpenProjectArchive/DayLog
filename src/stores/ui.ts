import { create } from 'zustand';

import { todayKey } from '@/lib/date';
import type { DateKey, DayItem, Minutes, RoutineItem } from '@/types';

export type SheetName =
  | { name: 'task'; item?: DayItem; preset?: { date?: DateKey | null; start?: Minutes; categoryId?: string; goalId?: string } }
  | { name: 'quick'; date: DateKey }
  | { name: 'goal'; goalId?: string }
  | { name: 'habit'; habitId?: string }
  | { name: 'category'; categoryId?: string }
  | { name: 'categories' }
  | { name: 'routines'; date: DateKey }
  | { name: 'routine'; date: DateKey; routineId?: string; items?: RoutineItem[] }
  | { name: 'account' }
  | { name: 'addFriend' };

export type Toast = { id: number; text: string; undo?: () => void };

type UiState = {
  date: DateKey;
  sheet: SheetName | null;
  toast: Toast | null;
};

export const useUi = create<UiState>()(() => ({ date: todayKey(), sheet: null, toast: null }));

export const setDate = (date: DateKey) => useUi.setState({ date });
/** An older message would cover the new sheet's buttons on a phone, so it leaves. */
export const openSheet = (sheet: SheetName) => useUi.setState({ sheet, toast: null });
export const closeSheet = () => useUi.setState({ sheet: null });

let toastId = 0;
export const showToast = (text: string, undo?: () => void) =>
  useUi.setState({ toast: { id: ++toastId, text, undo } });
export const hideToast = () => useUi.setState({ toast: null });
