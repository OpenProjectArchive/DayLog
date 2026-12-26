import { useMemo } from 'react';
import { StyleSheet, View } from 'react-native';

import { Section } from '@/components/screen';
import { Text } from '@/components/ui/text';
import { useFormat, useT } from '@/i18n';
import { compareCategories, compareTasks, efforts, verdict, type Comparison } from '@/lib/effort';
import { useData } from '@/stores/data';
import { tint, useTheme } from '@/theme';
import type { DateKey } from '@/types';

/** Planned time beside the time the focus timer measured, for tasks done more than once. */
export function EffortSection({ from, to, quiet }: { from: DateKey; to: DateKey; quiet?: boolean }) {
  const { cat } = useTheme();
  const t = useT();
  const f = useFormat();
  const tasks = useData((s) => s.tables.tasks);
  const occurrences = useData((s) => s.tables.occurrences);
  const focusSessions = useData((s) => s.tables.focusSessions);
  const categories = useData((s) => s.tables.categories);
  const { byTask, byCategory, colors } = useMemo(() => {
    const list = efforts({ tasks, occurrences, focusSessions }).filter((e) => e.date >= from && e.date <= to);
    return {
      byTask: compareTasks(list).slice(0, 4),
      byCategory: compareCategories(list).slice(0, 3),
      colors: new Map(list.map((e) => [e.title, e.categoryId])),
    };
  }, [tasks, occurrences, focusSessions, from, to]);

  if (!byTask.length && quiet) return null;
  const longest = Math.max(1, ...[...byTask, ...byCategory].flatMap((e) => [e.planned, e.actual]));
  const first = byTask[0];
  const says = first && verdict(first.ratio);
  const colorOf = (id: string | undefined) => cat(categories[id ?? '']?.color);

  return (
    <Section title={t('effort')}>
      {!first ? (
        <Text variant="body" tone="ink3">
          {t('effortNone')}
        </Text>
      ) : (
        <View style={{ gap: 18 }}>
          <View style={{ gap: 2 }}>
            <Text variant="bodyStrong">
              {says === 'same' ? t('effortSame') : t(says === 'longer' ? 'effortLonger' : 'effortShorter', { title: f.topic(first.key) })}
            </Text>
            <Text variant="small" tone="ink3">
              {t('effortHint')}
            </Text>
          </View>
          {byTask.map((e) => (
            <Compare key={e.key} name={e.key} value={e} longest={longest} color={colorOf(colors.get(e.key))} />
          ))}
          {byCategory.length > 0 && (
            <Text variant="smallStrong" tone="ink2" style={{ marginTop: 6 }}>
              {t('effortByCategory')}
            </Text>
          )}
          {byCategory.map((e) => (
            <Compare key={e.key} name={categories[e.key]?.name ?? '–'} value={e} longest={longest} color={colorOf(e.key)} />
          ))}
        </View>
      )}
    </Section>
  );
}

function Compare({ name, value, longest, color }: { name: string; value: Comparison; longest: number; color: string }) {
  const t = useT();
  const f = useFormat();
  const planned = t('plannedTime', { time: f.duration(value.planned) });
  const actual = t('actualTime', { time: f.duration(value.actual) });
  return (
    <View accessible accessibilityLabel={`${name}, ${planned}, ${actual}`} style={{ gap: 7 }}>
      <View style={styles.head}>
        <Text variant="bodyMedium" numberOfLines={1} style={{ flexShrink: 1 }}>
          {name}
        </Text>
        <Text variant="small" tone="ink3" tabular>
          {t('timesDone', { count: value.count })}
        </Text>
      </View>
      <Line width={value.planned / longest} color={tint(color, 0.27)} label={planned} />
      <Line width={value.actual / longest} color={color} label={actual} />
    </View>
  );
}

function Line({ width, color, label }: { width: number; color: string; label: string }) {
  return (
    <View style={styles.line}>
      <View style={{ flex: 1 }}>
        <View style={{ width: `${Math.max(2, width * 100)}%`, height: 8, borderRadius: 4, backgroundColor: color }} />
      </View>
      <Text variant="small" tone="ink2" tabular style={{ width: 130 }}>
        {label}
      </Text>
    </View>
  );
}

const styles = StyleSheet.create({
  head: { flexDirection: 'row', alignItems: 'baseline', gap: 8 },
  line: { flexDirection: 'row', alignItems: 'center', gap: 14 },
});
