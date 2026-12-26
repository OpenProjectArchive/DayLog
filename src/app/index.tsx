import { useRouter } from 'expo-router';
import { useRef, type ComponentRef } from 'react';
import { ScrollView, StyleSheet, View } from 'react-native';
import Animated, { FadeIn } from 'react-native-reanimated';

import { DayStrip } from '@/components/day-strip';
import { Section } from '@/components/screen';
import { Button, IconButton } from '@/components/ui/button';
import { Icon, type IconName } from '@/components/ui/icon';
import { Pressable } from '@/components/ui/pressable';
import { Text } from '@/components/ui/text';
import { initialScroll, Timeline, useHours } from '@/features/calendar/timeline';
import { HabitChips, useHabitsOn } from '@/features/habits/habit-chips';
import { MoodIcon } from '@/features/journal/mood';
import { Composer } from '@/features/planner/composer';
import { CategoryGroup } from '@/features/tasks/category-group';
import { useDay } from '@/features/tasks/use-day';
import { WeekStrip } from '@/features/tasks/week-strip';
import { useNow } from '@/hooks/use-now';
import { useFormat, useT } from '@/i18n';
import { alive, byOrder, overdueItems } from '@/lib/day';
import { useData } from '@/stores/data';
import { openSheet, setDate, useUi } from '@/stores/ui';
import { radius, useInsets, useLayout, useTheme } from '@/theme';

export default function TodayScreen() {
  const { c } = useTheme();
  const { isPhone, isDesktop } = useLayout();
  const insets = useInsets();
  const date = useUi((s) => s.date);

  return (
    <View style={{ flex: 1, flexDirection: 'row', backgroundColor: c.surface }}>
      <ScrollView
        style={{ flex: 1 }}
        keyboardShouldPersistTaps="handled"
        contentContainerStyle={{
          paddingTop: insets.top + (isPhone ? 10 : 32),
          paddingBottom: insets.bottom + (isPhone ? 120 : 60),
          paddingHorizontal: isPhone ? 20 : 40,
        }}>
        <View style={{ width: '100%', maxWidth: 640, alignSelf: 'center' }}>
          <DayBody />
        </View>
      </ScrollView>
      {isDesktop && <TimePane key={date} />}
    </View>
  );
}

function DayBody() {
  const { c, accent } = useTheme();
  const { isPhone, isDesktop } = useLayout();
  const t = useT();
  const f = useFormat();
  const router = useRouter();
  const { today, minutes } = useNow();
  const date = useUi((s) => s.date);
  const { items, strip, done } = useDay(date);
  const categoryTable = useData((s) => s.tables.categories);
  const tasks = useData((s) => s.tables.tasks);
  const occurrences = useData((s) => s.tables.occurrences);
  const reflection = useData((s) => s.tables.reflections[date]);
  const habits = useHabitsOn(date);
  const categories = alive(categoryTable).sort(byOrder);
  const overdue = date === today ? overdueItems({ tasks, occurrences }, today).length : 0;

  const next = date === today ? items.find((i) => !i.done && i.start !== null && i.start + i.duration > minutes) : undefined;
  const summary = !items.length
    ? t('nothingPlanned')
    : done === items.length
      ? t('allDone', { total: items.length })
      : t('doneOf', { done, total: items.length });
  const entry = reflection && !reflection.deletedAt ? reflection : undefined;

  return (
    <>
      <View style={styles.header}>
        <Text variant="numeral" accessibilityRole="header" accessibilityLabel={f.date(date, 'long')}>
          {Number(date.slice(8))}
        </Text>
        <View style={{ flex: 1, paddingBottom: 7 }}>
          <Text variant="heading">{f.weekdayLong(date)}</Text>
          <Text variant="body" tone="ink3">
            {f.month(date)}
          </Text>
        </View>
        {date !== today && <Button small kind="secondary" label={t('today')} onPress={() => setDate(today)} />}
        {isPhone && (
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 2, marginRight: -10 }}>
            <IconButton name="search" size={21} label={t('search')} onPress={() => router.navigate('/search')} />
            {date === today && <IconButton name="focus" size={22} label={t('focus')} onPress={() => router.navigate('/focus')} />}
            <Button small kind="plain" icon="planner" label={t('planner')} onPress={() => router.navigate('/planner')} />
          </View>
        )}
      </View>

      <WeekStrip date={date} />

      <View style={{ marginTop: 22 }}>
        <DayStrip
          key={date}
          strip={strip}
          height={isPhone ? 46 : 52}
          now={date === today ? minutes : null}
          labels
          reveal
          label={`${f.date(date, 'long')}. ${summary}`}
        />
        <View style={styles.summary}>
          <Text variant="bodyStrong" tabular>
            {summary}
          </Text>
          {next && (
            <Text variant="body" tone="ink3" tabular numberOfLines={1} style={{ flexShrink: 1 }}>
              {next.start! <= minutes
                ? t('nowDoing', { title: next.task.title })
                : t('nextUp', { time: f.time(next.start!), title: next.task.title })}
            </Text>
          )}
        </View>
      </View>

      {!isPhone && (
        <View style={{ marginTop: 22 }}>
          <Composer date={date} />
        </View>
      )}

      {overdue > 0 && (
        <Pressable
          accessibilityRole="button"
          onPress={() => router.navigate('/planner')}
          style={({ hovered }) => [styles.overdue, hovered && { backgroundColor: c.hover }]}>
          <View style={[styles.overdueMark, { backgroundColor: c.peach }]} />
          <Text variant="bodyMedium" style={{ flex: 1 }}>
            {t('overdue', { count: overdue })}
          </Text>
          <Text variant="smallStrong" tone="accent">
            {t('rearrange')}
          </Text>
        </Pressable>
      )}

      <Animated.View key={date} entering={FadeIn.duration(180)} style={{ marginTop: 12 }}>
        {categories.map((category) => (
          <CategoryGroup
            key={category.id}
            category={category}
            date={date}
            items={items.filter((i) => i.task.categoryId === category.id)}
          />
        ))}
        <View style={styles.tools}>
          <Tool icon="plus" label={t('addCategory')} onPress={() => openSheet({ name: 'category' })} />
          {categories.length > 1 && <Tool icon="sort" label={t('reorderShort')} onPress={() => openSheet({ name: 'categories' })} />}
          <Tool icon="routine" label={t('useRoutine')} onPress={() => openSheet({ name: 'routines', date })} />
        </View>
      </Animated.View>

      {habits.length > 0 && (
        <Section title={t('habits')} style={{ marginTop: 30 }}>
          <HabitChips date={date} />
        </Section>
      )}

      {date <= today && (
        <Pressable
          accessibilityRole="button"
          onPress={() => router.navigate({ pathname: '/journal', params: { date } })}
          style={({ hovered }) => [styles.closing, { borderTopColor: c.line }, hovered && { opacity: 0.75 }]}>
          {entry?.mood ? (
            <MoodIcon mood={entry.mood} size={26} />
          ) : (
            <View style={[styles.period, { borderColor: accent.mark }]} />
          )}
          <View style={{ flex: 1, gap: 1 }}>
            <Text variant="bodyStrong">{entry ? t('dayClosed') : t('closeDay')}</Text>
            <Text variant="small" tone="ink3" numberOfLines={2}>
              {entry?.good || t('closeDayHint')}
            </Text>
          </View>
          <Icon name="right" size={16} color={c.ink3} />
        </Pressable>
      )}
      {!isDesktop && !isPhone && <View style={{ height: 20 }} />}
    </>
  );
}

/** Quiet actions under the list. */
function Tool({ icon, label, onPress }: { icon: IconName; label: string; onPress: () => void }) {
  const { c } = useTheme();
  return (
    <Pressable
      accessibilityRole="button"
      onPress={onPress}
      style={({ hovered, pressed }) => [styles.tool, (hovered || pressed) && { backgroundColor: c.hover }]}>
      <Icon name={icon} size={15} color={c.ink3} weight={2} />
      <Text variant="smallStrong" tone="ink3">
        {label}
      </Text>
    </Pressable>
  );
}

/** Desktop: the day's hours beside the list, ready for tasks to be dropped in. */
function TimePane() {
  const { c } = useTheme();
  const t = useT();
  const date = useUi((s) => s.date);
  const { today, minutes } = useNow();
  const { items, events } = useDay(date);
  const { from } = useHours([{ items, events }]);
  const scroll = useRef<ComponentRef<typeof ScrollView>>(null);
  const placed = useRef(false);
  const allDay = events.filter((e) => e.start === null);
  const target = date === today ? minutes : (items.find((i) => i.start !== null)?.start ?? 540);

  return (
    <View style={[styles.pane, { borderLeftColor: c.line }]}>
      <View style={styles.paneHeader}>
        <Text variant="heading" accessibilityRole="header">
          {t('timetable')}
        </Text>
        <Text variant="small" tone="ink3">
          {allDay.length ? allDay.map((e) => e.title).join(', ') : t('timetableHint')}
        </Text>
      </View>
      <ScrollView
        ref={scroll}
        contentContainerStyle={{ paddingRight: 24, paddingLeft: 8, paddingBottom: 40, paddingTop: 8 }}
        onContentSizeChange={() => {
          if (placed.current) return;
          placed.current = true;
          scroll.current?.scrollTo({ y: initialScroll(from, target), animated: false });
        }}>
        <Timeline date={date} items={items} events={events} />
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  header: { flexDirection: 'row', alignItems: 'flex-end', gap: 12, marginBottom: 16 },
  summary: { flexDirection: 'row', alignItems: 'baseline', gap: 12, marginTop: 14 },
  overdue: { flexDirection: 'row', alignItems: 'center', gap: 12, borderRadius: radius.md, paddingHorizontal: 10, marginHorizontal: -10, minHeight: 44, marginTop: 12 },
  overdueMark: { width: 4, height: 18, borderRadius: 2, marginHorizontal: 9 },
  tools: { flexDirection: 'row', flexWrap: 'wrap', gap: 4, marginLeft: -10, marginTop: 14 },
  tool: { flexDirection: 'row', alignItems: 'center', gap: 7, height: 34, paddingHorizontal: 10, borderRadius: 8 },
  closing: { flexDirection: 'row', alignItems: 'center', gap: 14, borderTopWidth: 1, marginTop: 34, paddingTop: 20 },
  period: { width: 16, height: 16, borderRadius: 8, borderWidth: 3, margin: 5 },
  pane: { width: 392, borderLeftWidth: 1 },
  paneHeader: { paddingTop: 40, paddingHorizontal: 24, paddingBottom: 10, gap: 2 },
});
