import type { CategoryColor } from '@/theme/tokens';

/** Local calendar date, `YYYY-MM-DD`. */
export type DateKey = string;
/** Minutes since local midnight. */
export type Minutes = number;

export type Synced = {
  id: string;
  /** ISO timestamp written by the client that made the change; newest write wins. */
  updatedAt: string;
  deletedAt: string | null;
};

export type Visibility = 'private' | 'friends';

export type Category = Synced & {
  name: string;
  color: CategoryColor;
  order: number;
  visibility: Visibility;
};

export type Recurrence = {
  freq: 'daily' | 'weekly' | 'monthly';
  interval: number;
  /** 0 = Sunday. Only for weekly rules. */
  weekdays: number[];
  until: DateKey | null;
};

/** A small part of a task, ticked off on its own. */
export type Step = { id: string; title: string };

export type Task = Synced & {
  title: string;
  note: string;
  categoryId: string;
  goalId: string | null;
  /** First (or only) day. `null` keeps the task in the inbox. */
  date: DateKey | null;
  start: Minutes | null;
  duration: Minutes;
  /** For one-off tasks. Repeating tasks keep completion in `Occurrence`. */
  doneAt: string | null;
  recurrence: Recurrence | null;
  steps: Step[];
  /** Ids of finished steps. Like `doneAt`, repeating tasks keep these per day in `Occurrence`. */
  stepsDone: string[];
  /** Minutes before `start`; `null` means no reminder. */
  reminder: Minutes | null;
  order: number;
};

/** One day of a repeating task, stored only once it differs from the rule. */
export type Occurrence = Synced & {
  taskId: string;
  date: DateKey;
  doneAt: string | null;
  skipped: boolean;
  start: Minutes | null;
  duration: Minutes | null;
  stepsDone: string[];
};

export type Goal = Synced & {
  title: string;
  why: string;
  color: CategoryColor;
  categoryId: string | null;
  startDate: DateKey;
  dueDate: DateKey | null;
  order: number;
};

export type Milestone = Synced & {
  goalId: string;
  title: string;
  dueDate: DateKey | null;
  doneAt: string | null;
  order: number;
};

export type Habit = Synced & {
  title: string;
  color: CategoryColor;
  weekdays: number[];
  target: number;
  startDate: DateKey;
  order: number;
  /** Set while the habit is kept together with friends. */
  sharedId: string | null;
};

export type HabitLog = Synced & { habitId: string; date: DateKey; count: number };

export type FocusSession = Synced & {
  taskId: string | null;
  label: string;
  date: DateKey;
  startedAt: string;
  seconds: number;
};

/** 1 storm · 2 rain · 3 cloud · 4 partly · 5 clear */
export type Mood = 1 | 2 | 3 | 4 | 5;

export type Reflection = Synced & {
  date: DateKey;
  mood: Mood | null;
  good: string;
  hard: string;
  tomorrow: string;
  /** Task made from `tomorrow`, so editing the line updates it instead of adding another. */
  tomorrowTaskId: string | null;
  /** Id of the day's photo. The picture itself is kept by `services/photos`. */
  photo: string | null;
};

export type RoutineItem = {
  id: string;
  title: string;
  categoryId: string;
  start: Minutes | null;
  duration: Minutes;
};

/** Several tasks saved together, to be put into a day at once. */
export type Routine = Synced & { title: string; items: RoutineItem[]; order: number };

export type Collections = {
  categories: Category;
  tasks: Task;
  occurrences: Occurrence;
  goals: Goal;
  milestones: Milestone;
  habits: Habit;
  habitLogs: HabitLog;
  focusSessions: FocusSession;
  reflections: Reflection;
  routines: Routine;
};
export type CollectionName = keyof Collections;

export type Tables = { [K in CollectionName]: Record<string, Collections[K]> };

/** A task as it appears on one day, with any per-day changes applied. */
export type DayItem = {
  key: string;
  task: Task;
  date: DateKey;
  done: boolean;
  start: Minutes | null;
  duration: Minutes;
  repeating: boolean;
  stepsDone: string[];
};

/** Read-only event from the phone's calendar or an imported .ics file. */
export type ExternalEvent = {
  id: string;
  title: string;
  date: DateKey;
  start: Minutes | null;
  duration: Minutes;
  source: string;
};
