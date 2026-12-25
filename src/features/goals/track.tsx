import { StyleSheet, View } from 'react-native';

import { Text } from '@/components/ui/text';
import { useFormat } from '@/i18n';
import { clamp, diffDays } from '@/lib/date';
import { useTheme, withAlpha } from '@/theme';
import type { DateKey, Goal, Milestone } from '@/types';

/**
 * The goal as a line from its first day to its deadline. The fill is progress, the dark dot is
 * today, and steps sit on their due dates, so falling behind is visible at a glance.
 */
export function GoalTrack({
  goal,
  steps,
  today,
  ratio,
  color,
}: {
  goal: Goal;
  steps: Milestone[];
  today: DateKey;
  ratio: number;
  color: string;
}) {
  const { c } = useTheme();
  const f = useFormat();
  const span = goal.dueDate ? Math.max(1, diffDays(goal.startDate, goal.dueDate)) : null;
  const at = (date: DateKey) => (span ? clamp(diffDays(goal.startDate, date) / span, 0, 1) : 0);

  return (
    <View
      accessible
      accessibilityRole="progressbar"
      accessibilityLabel={goal.title}
      accessibilityValue={{ min: 0, max: 100, now: Math.round(ratio * 100) }}>
      <View style={styles.box}>
        <View style={[styles.track, { backgroundColor: withAlpha(color, 0.18) }]} />
        <View style={[styles.track, { right: undefined, width: `${ratio * 100}%`, backgroundColor: color }]} />
        {span &&
          steps
            .filter((s) => s.dueDate)
            .map((s) => (
              <View
                key={s.id}
                style={[
                  styles.step,
                  {
                    left: `${at(s.dueDate!) * 100}%`,
                    backgroundColor: s.doneAt ? color : c.surface,
                    borderColor: s.doneAt ? c.surface : color,
                  },
                ]}
              />
            ))}
        {span && today >= goal.startDate && today <= goal.dueDate! && (
          <View style={[styles.today, { left: `${at(today) * 100}%`, backgroundColor: c.ink, borderColor: c.surface }]} />
        )}
      </View>
      {goal.dueDate && (
        <View style={{ flexDirection: 'row', justifyContent: 'space-between' }}>
          <Text variant="micro" tone="ink3">
            {f.date(goal.startDate, 'short')}
          </Text>
          <Text variant="micro" tone="ink3">
            {f.date(goal.dueDate, 'short')}
          </Text>
        </View>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  box: { height: 22, justifyContent: 'center', marginHorizontal: 5 },
  track: { position: 'absolute', left: 0, right: 0, height: 5, borderRadius: 3 },
  step: { position: 'absolute', width: 11, height: 11, borderRadius: 4, borderWidth: 2, marginLeft: -5.5 },
  today: { position: 'absolute', width: 12, height: 12, borderRadius: 6, borderWidth: 2, marginLeft: -6 },
});
