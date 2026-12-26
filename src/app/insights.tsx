import { useRouter } from 'expo-router';
import { useMemo, useState } from 'react';
import { StyleSheet, View } from 'react-native';

import { Bars } from '@/components/bars';
import { Heatmap } from '@/components/heatmap';
import { Screen, Section } from '@/components/screen';
import { Row, Segmented } from '@/components/ui/controls';
import { Text } from '@/components/ui/text';
import { moods, MoodIcon } from '@/features/journal/mood';
import { EffortSection } from '@/features/review/effort-section';
import { useNow } from '@/hooks/use-now';
import { useFormat, useT } from '@/i18n';
import { addDays, range } from '@/lib/date';
import { alive } from '@/lib/day';
import { activeStreak, activityLevel, activityOf, dayStats } from '@/lib/stats';
import { useData } from '@/stores/data';
import { useLayout, useTheme } from '@/theme';

export default function InsightsScreen() {
  const { c, accent, cat } = useTheme();
  const t = useT();
  const f = useFormat();
  const { isPhone } = useLayout();
  const router = useRouter();
  const { today } = useNow();
  const tables = useData((s) => s.tables);
  const [span, setSpan] = useState<'7' | '30' | '90'>('30');
  const days = Number(span);

  const year = useMemo(() => dayStats(tables, range(addDays(today, -370), 371)), [tables, today]);
  const byDate = useMemo(() => new Map(year.map((s) => [s.date, s])), [year]);
  const now = year.slice(-days);
  const before = year.slice(-days * 2, -days);

  const sum = (list: typeof year, pick: (s: (typeof year)[number]) => number) => list.reduce((n, s) => n + pick(s), 0);
  const done = sum(now, (s) => s.done);
  const total = sum(now, (s) => s.total);
  const rate = total ? done / total : null;
  const totalBefore = sum(before, (s) => s.total);
  const rateBefore = totalBefore ? sum(before, (s) => s.done) / totalBefore : null;
  const delta = rate !== null && rateBefore !== null ? Math.round((rate - rateBefore) * 100) : null;
  const focusSeconds = sum(now, (s) => s.focusSeconds);
  const due = sum(now, (s) => s.habitsDue);
  const habitRate = due ? sum(now, (s) => s.habitsMet) / due : null;
  const streak = activeStreak(year);

  // Ninety daily bars are unreadable, so the long view groups by week.
  const buckets = useMemo(() => {
    const size = days === 90 ? 7 : 1;
    const out: (typeof year)[] = [];
    for (let end = year.length; end > year.length - days; end -= size) out.unshift(year.slice(Math.max(0, end - size), end));
    return out;
  }, [year, days]);
  const labelOf = (bucket: typeof year) =>
    days === 7 ? f.weekday(bucket[0]!.date) : `${Number(bucket[0]!.date.slice(5, 7))}/${Number(bucket[0]!.date.slice(8))}`;
  const nameOf = (bucket: typeof year) =>
    bucket.length > 1 ? f.span(bucket[0]!.date, bucket.at(-1)!.date) : f.date(bucket[0]!.date, 'medium');

  const split = Object.entries(
    now.reduce<Record<string, number>>((acc, s) => {
      for (const [id, n] of Object.entries(s.byCategory)) acc[id] = (acc[id] ?? 0) + n;
      return acc;
    }, {}),
  )
    .map(([id, count]) => ({ id, count, category: tables.categories[id] }))
    .sort((a, b) => (a.category?.order ?? 99) - (b.category?.order ?? 99));

  const from = now[0]!.date;
  const moodCounts = alive(tables.reflections).reduce<Record<number, number>>((acc, r) => {
    if (r.mood && r.date >= from && r.date <= today) acc[r.mood] = (acc[r.mood] ?? 0) + 1;
    return acc;
  }, {});
  const moodTotal = Object.values(moodCounts).reduce((a, b) => a + b, 0);

  return (
    <Screen
      title={t('insights')}
      actions={
        <Segmented
          label={t('period')}
          value={span}
          onChange={setSpan}
          options={[
            { value: '7', label: t('days7') },
            { value: '30', label: t('days30') },
            { value: '90', label: t('days90') },
          ]}
          style={{ width: isPhone ? 222 : 230 }}
        />
      }>
      <View style={[styles.figures, isPhone && { flexDirection: 'column', alignItems: 'stretch', gap: 20 }]}>
        <View style={{ flex: isPhone ? undefined : 1.3 }}>
          <Text variant="numeral" style={{ fontSize: 72, lineHeight: 80, letterSpacing: -3 }}>
            {rate === null ? '–' : `${Math.round(rate * 100)}%`}
          </Text>
          <Text variant="body" tone="ink2">
            {rate === null ? t('noDataYet') : t('completionOf', { done, total })}
          </Text>
          {delta !== null && (
            <Text variant="small" tone="ink3" style={{ marginTop: 2 }}>
              {delta === 0 ? t('sameAsBefore') : delta > 0 ? t('upBy', { count: delta }) : t('downBy', { count: -delta })}
            </Text>
          )}
        </View>
        <View style={{ flex: isPhone ? undefined : 2, flexDirection: 'row' }}>
          <Figure label={t('activeStreak')} value={t('daysCount', { count: streak })} />
          <Figure label={t('focusTime')} value={f.duration(Math.round(focusSeconds / 60))} />
          <Figure label={t('habitRate')} value={habitRate === null ? '–' : `${Math.round(habitRate * 100)}%`} />
        </View>
      </View>

      <View style={{ marginTop: 22 }}>
        <Row icon="review" title={t('review')} detail={t('reviewLead')} onPress={() => router.navigate('/review')} />
      </View>

      <Section title={t('activity')}>
        <Heatmap
          color={accent.mark}
          level={(d) => {
            const s = byDate.get(d);
            return s ? activityLevel(activityOf(s)) : 0;
          }}
          describe={(d) => {
            const s = byDate.get(d);
            return t('activityOf', { tasks: s?.done ?? 0, habits: s?.habitsMet ?? 0, focus: f.duration(Math.round((s?.focusSeconds ?? 0) / 60)) });
          }}
        />
      </Section>

      <View style={isPhone ? undefined : { flexDirection: 'row', gap: 40 }}>
        <Section title={days === 90 ? t('finishedByWeek') : t('finishedByDay')} style={{ flex: isPhone ? undefined : 1 }}>
          <Bars
            color={accent.mark}
            format={String}
            data={buckets.map((b) => {
              const value = sum(b, (s) => s.done);
              return { key: b[0]!.date, label: labelOf(b), value, detail: `${nameOf(b)} · ${t('finishedCount', { count: value })}` };
            })}
          />
        </Section>
        <Section title={t('focusTime')} style={{ flex: isPhone ? undefined : 1 }}>
          <Bars
            color={cat('teal')}
            format={(m) => f.duration(m)}
            data={buckets.map((b) => {
              const value = Math.round(sum(b, (s) => s.focusSeconds) / 60);
              return { key: b[0]!.date, label: labelOf(b), value, detail: `${nameOf(b)} · ${f.duration(value)}` };
            })}
          />
        </Section>
      </View>

      <EffortSection from={from} to={today} />

      <Section title={t('byCategory')}>
        {split.length === 0 ? (
          <Text variant="body" tone="ink3">
            {t('noDataYet')}
          </Text>
        ) : (
          <>
            <View style={styles.split} accessible accessibilityLabel={split.map((s) => `${s.category?.name} ${s.count}`).join(', ')}>
              {split.map((s) => (
                <View key={s.id} style={{ flex: s.count, minWidth: 4, borderRadius: 4, backgroundColor: cat(s.category?.color) }} />
              ))}
            </View>
            <View style={styles.legend}>
              {split.map((s) => (
                <View key={s.id} style={styles.key}>
                  <View style={{ width: 10, height: 10, borderRadius: 3.5, backgroundColor: cat(s.category?.color) }} />
                  <Text variant="body">{s.category?.name ?? '–'}</Text>
                  <Text variant="body" tone="ink3" tabular>
                    {s.count} · {Math.round((s.count / done) * 100)}%
                  </Text>
                </View>
              ))}
            </View>
          </>
        )}
      </Section>

      {moodTotal > 0 && (
        <Section title={t('moods')}>
          <View style={{ flexDirection: 'row', gap: 8 }}>
            {moods.map((m) => (
              <View key={m} style={[styles.mood, { borderColor: c.line }]}>
                <MoodIcon mood={m} size={24} />
                <Text variant="bodyStrong" tabular tone={moodCounts[m] ? 'ink' : 'ink3'}>
                  {moodCounts[m] ?? 0}
                </Text>
              </View>
            ))}
          </View>
        </Section>
      )}
    </Screen>
  );
}

function Figure({ label, value }: { label: string; value: string }) {
  const { c } = useTheme();
  const { isPhone } = useLayout();
  return (
    <View style={{ flex: 1, borderLeftWidth: 1, borderLeftColor: c.line, paddingLeft: isPhone ? 11 : 16, gap: 4 }}>
      <Text variant="small" tone="ink3">
        {label}
      </Text>
      <Text variant={isPhone ? 'heading' : 'title'}>{value}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  figures: { flexDirection: 'row', alignItems: 'flex-end', gap: 24, marginTop: 4 },
  split: { flexDirection: 'row', gap: 2, height: 12 },
  legend: { flexDirection: 'row', flexWrap: 'wrap', columnGap: 26, rowGap: 10, marginTop: 16 },
  key: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  mood: { flex: 1, maxWidth: 110, borderWidth: 1, borderRadius: 10, paddingVertical: 12, alignItems: 'center', gap: 6 },
});
