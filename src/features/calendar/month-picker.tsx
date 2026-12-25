import { useState } from 'react';
import { StyleSheet, View } from 'react-native';

import { IconButton } from '@/components/ui/button';
import { Pressable } from '@/components/ui/pressable';
import { Text } from '@/components/ui/text';
import { useFormat, useT } from '@/i18n';
import { addMonths, monthGrid, sameMonth, todayKey } from '@/lib/date';
import { useSettings } from '@/stores/settings';
import { useTheme } from '@/theme';
import type { DateKey } from '@/types';

/** Small month grid for choosing a date. */
export function MonthPicker({
  value,
  onChange,
  marked,
  cell = 36,
}: {
  value: DateKey | null;
  onChange: (date: DateKey) => void;
  marked?: (date: DateKey) => boolean;
  cell?: number;
}) {
  const { c, accent } = useTheme();
  const t = useT();
  const f = useFormat();
  const weekStart = useSettings((s) => s.weekStart);
  const today = todayKey();
  const [month, setMonth] = useState(value ?? today);
  const [seen, setSeen] = useState(value);
  if (value !== seen) {
    setSeen(value);
    if (value) setMonth(value);
  }
  const grid = monthGrid(month, weekStart);

  return (
    <View>
      <View style={styles.header}>
        <Text variant="smallStrong" style={{ flex: 1, paddingLeft: 8 }}>
          {f.month(month)}
        </Text>
        <IconButton name="left" size={16} label={t('previousMonth')} onPress={() => setMonth(addMonths(month, -1))} />
        <IconButton name="right" size={16} label={t('nextMonth')} onPress={() => setMonth(addMonths(month, 1))} />
      </View>
      <View style={styles.grid}>
        {grid.slice(0, 7).map((d) => (
          <View key={d} style={[styles.cell, { height: 24 }]}>
            <Text variant="micro" tone="ink3">
              {f.weekday(d)}
            </Text>
          </View>
        ))}
        {grid.map((date) => {
          const selected = date === value;
          return (
            <View key={date} style={[styles.cell, { height: cell }]}>
              <Pressable
                accessibilityRole="button"
                accessibilityLabel={f.date(date, 'long')}
                accessibilityState={{ selected }}
                onPress={() => onChange(date)}
                style={({ hovered }) => [
                  styles.day,
                  { width: cell - 4, height: cell - 4 },
                  hovered && { backgroundColor: c.line },
                  selected && { backgroundColor: accent.strong },
                ]}>
                <Text
                  variant={date === today ? 'smallStrong' : 'small'}
                  tabular
                  tone={selected ? 'onAccent' : date === today ? 'accent' : sameMonth(date, month) ? 'ink' : 'ink3'}
                  style={!sameMonth(date, month) && !selected && { opacity: 0.55 }}>
                  {Number(date.slice(8))}
                </Text>
                {marked?.(date) && !selected && <View style={[styles.mark, { backgroundColor: accent.mark }]} />}
              </Pressable>
            </View>
          );
        })}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  header: { flexDirection: 'row', alignItems: 'center', marginBottom: 2 },
  grid: { flexDirection: 'row', flexWrap: 'wrap' },
  cell: { width: `${100 / 7}%`, alignItems: 'center', justifyContent: 'center' },
  day: { borderRadius: 9, alignItems: 'center', justifyContent: 'center' },
  mark: { position: 'absolute', bottom: 3, width: 3, height: 3, borderRadius: 2 },
});
