import { useRef, useState, type ComponentRef } from 'react';
import { ScrollView, StyleSheet, View } from 'react-native';

import { useFormat, useT } from '@/i18n';
import { addDays, range, startOfWeek, todayKey } from '@/lib/date';
import { pointerKind } from '@/lib/pointer';
import { useSettings } from '@/stores/settings';
import { useTheme, withAlpha } from '@/theme';
import type { DateKey } from '@/types';

import { Pressable } from './ui/pressable';
import { Text } from './ui/text';

const CELL = 13;
const GAP = 3;
const STEPS = [0, 0.3, 0.52, 0.76, 1];

/**
 * A year of days, one column per week, newest at the right. One hue from pale to full; pressing or
 * hovering a day spells it out below, so colour is never the only way to read it.
 */
export function Heatmap({
  color,
  level,
  describe,
  weeks = 53,
  legend = true,
}: {
  color: string;
  level: (date: DateKey) => number;
  describe: (date: DateKey) => string;
  weeks?: number;
  legend?: boolean;
}) {
  const { c } = useTheme();
  const t = useT();
  const f = useFormat();
  const weekStart = useSettings((s) => s.weekStart);
  const today = todayKey();
  const [width, setWidth] = useState(0);
  const [picked, setPicked] = useState<DateKey | null>(null);
  const scroll = useRef<ComponentRef<typeof ScrollView>>(null);

  // Fewer weeks rather than smaller squares on narrow screens, but at least four months.
  const fit = Math.floor((width + GAP) / (CELL + GAP));
  const count = width ? Math.min(weeks, Math.max(18, fit)) : 0;
  const first = addDays(startOfWeek(today, weekStart), -(count - 1) * 7);
  const columns = Array.from({ length: count }, (_, i) => range(addDays(first, i * 7), 7));
  const fill = (n: number) => (n === 0 ? c.sunken : withAlpha(color, STEPS[n] ?? 1));

  return (
    <View onLayout={(e) => setWidth(e.nativeEvent.layout.width)}>
      <ScrollView
        ref={scroll}
        horizontal
        showsHorizontalScrollIndicator={false}
        onContentSizeChange={() => scroll.current?.scrollToEnd({ animated: false })}>
        <View>
          <View style={{ flexDirection: 'row', height: 17 }}>
            {columns.map((week, i) => {
              const month = week.find((d) => d.endsWith('-01'));
              return (
                <View key={week[0]} style={{ width: i === count - 1 ? CELL : CELL + GAP }}>
                  {month && i < count - 1 && (
                    <Text variant="micro" tone="ink3" style={{ width: 40 }}>
                      {f.monthShort(month)}
                    </Text>
                  )}
                </View>
              );
            })}
          </View>
          <View style={{ flexDirection: 'row', gap: GAP }}>
            {columns.map((week) => (
              <View key={week[0]} style={{ gap: GAP }}>
                {week.map((date) =>
                  date > today ? (
                    <View key={date} style={styles.cell} />
                  ) : (
                    <Pressable
                      key={date}
                      accessibilityRole="image"
                      accessibilityLabel={`${f.date(date, 'long')}, ${describe(date)}`}
                      tabIndex={-1}
                      onPress={() => setPicked(date)}
                      onHoverIn={() => setPicked(date)}
                      style={[
                        styles.cell,
                        { backgroundColor: fill(level(date)) },
                        picked === date && { boxShadow: `0 0 0 1.5px ${c.ink}` },
                      ]}
                    />
                  ),
                )}
              </View>
            ))}
          </View>
        </View>
      </ScrollView>
      {legend && (
        <View style={styles.legend}>
          <Text variant="small" tone={picked ? 'ink2' : 'ink3'} style={{ flex: 1 }} aria-live="polite">
            {picked ? `${f.date(picked, 'medium')} · ${describe(picked)}` : t(pointerKind === 'mouse' ? 'heatmapHint' : 'heatmapHintTouch')}
          </Text>
          <Text variant="micro" tone="ink3">
            {t('less')}
          </Text>
          {STEPS.map((_, n) => (
            <View key={n} style={[styles.key, { backgroundColor: fill(n) }]} />
          ))}
          <Text variant="micro" tone="ink3">
            {t('moreLabel')}
          </Text>
        </View>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  cell: { width: CELL, height: CELL, borderRadius: 3.5 },
  key: { width: 10, height: 10, borderRadius: 3 },
  legend: { flexDirection: 'row', alignItems: 'center', gap: 4, marginTop: 10, minHeight: 20 },
});
