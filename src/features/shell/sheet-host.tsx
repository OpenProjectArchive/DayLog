import { GoalSheet } from '@/features/goals/goal-sheet';
import { HabitSheet } from '@/features/habits/habit-sheet';
import { QuickSheet } from '@/features/planner/composer';
import { RoutineSheet, RoutinesSheet } from '@/features/routines/routine-sheets';
import { CategoriesSheet } from '@/features/settings/category-list';
import { CategorySheet } from '@/features/settings/category-sheet';
import { AccountSheet, AddFriendSheet } from '@/features/social/sheets';
import { TaskSheet } from '@/features/tasks/task-sheet';
import { useUi } from '@/stores/ui';

/** Renders whichever sheet is open, above every screen. */
export function SheetHost() {
  const sheet = useUi((s) => s.sheet);
  switch (sheet?.name) {
    case 'task':
      return <TaskSheet item={sheet.item} preset={sheet.preset} />;
    case 'quick':
      return <QuickSheet date={sheet.date} />;
    case 'goal':
      return <GoalSheet goalId={sheet.goalId} />;
    case 'habit':
      return <HabitSheet habitId={sheet.habitId} />;
    case 'category':
      return <CategorySheet categoryId={sheet.categoryId} />;
    case 'categories':
      return <CategoriesSheet />;
    case 'routines':
      return <RoutinesSheet date={sheet.date} />;
    case 'routine':
      return <RoutineSheet date={sheet.date} routineId={sheet.routineId} items={sheet.items} />;
    case 'account':
      return <AccountSheet />;
    case 'addFriend':
      return <AddFriendSheet />;
    default:
      return null;
  }
}
