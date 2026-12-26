import { useRouter } from 'expo-router';
import { useMemo, useState } from 'react';
import { ScrollView, StyleSheet, View } from 'react-native';
import { GestureDetector, usePanGesture } from 'react-native-gesture-handler';
import Animated, { FadeIn, SlideInLeft, SlideInRight, useReducedMotion } from 'react-native-reanimated';
import { scheduleOnRN } from 'react-native-worklets';

import { DayStrip } from '@/components/day-strip';
import { Button, IconButton } from '@/components/ui/button';
import { Empty, Segmented } from '@/components/ui/controls';
import { Icon } from '@/components/ui/icon';
import { Pressable } from '@/components/ui/pressable';
import { Text } from '@/components/ui/text';
import { DayColumn, GUTTER, HourLines, Timeline, timelineHeight, useHours } from '@/features/calendar/timeline';
import { PhotoCell } from '@/features/journal/photo';
import { useDropTarget } from '@/features/tasks/drag';
import { TaskRow } from '@/features/tasks/task-row';
import { useDay } from '@/features/tasks/use-day';
import { useFormat, useT } from '@/i18n';
import { addDays, addMonths, monthGrid, sameMonth, todayKey, weekOf } from '@/lib/date';
import { itemsByDate } from '@/lib/day';
import { moveItem } from '@/stores/actions';
import { useCalendars } from '@/stores/calendars';
import { useData } from '@/stores/data';
import { useSettings } from '@/stores/settings';
import { openSheet, setDate, showToast, useUi } from '@/stores/ui';
import { deep, useInsets, useLayout, useTheme, withAlpha } from '@/theme';
import type { DateKey, DayItem, ExternalEvent } from '@/types';

type Mode = 'month' | 'week' | 'day' | 'photo';

export default function CalendarScreen() {
  const { c } = useTheme();
  const t = useT();
  const f = useFormat();
  const { isPhone, isDesktop } = useLayout();
  const insets = useInsets();
  const still = useReducedMotion();
  const weekStart = useSettings((s) => s.weekStart);
  const date = useUi((s) => s.date);
  const [mode, setMode] = useState<Mode>('month');
  const [direction, setDirection] = useState(0);

  const byMonth = mode === 'month' || mode === 'photo';

  const go = (step: number) => {
    setDirection(step);
    setDate(byMonth ? addMonths(date, step) : addDays(date, step * (mode === 'week' ? 7 : 1)));
  };
  const swipe = usePanGesture({
    enabled: isPhone,
    activeOffsetX: [-24, 24],
    failOffsetY: [-16, 16],
    onDeactivate: (e) => {
      'worklet';
      if (!e.canceled && Math.abs(e.translationX) > 60) scheduleOnRN(go, e.translationX < 0 ? 1 : -1);
    },
  });

  const week = weekOf(date, weekStart);
  const period = byMonth ? date.slice(0, 7) : mode === 'week' ? week[0]! : date;
  const heading = mode === 'day' ? f.date(date, 'long') : mode === 'week' ? f.span(week[0]!, week[6]!) : f.month(date);
  const entering = still || !direction ? FadeIn.duration(160) : (direction > 0 ? SlideInRight : SlideInLeft).duration(260);

  const controls = (
    <Segmented
      label={t('calendarView')}
      value={mode}
      onChange={(next) => {
        setDirection(0);
        setMode(next);
      }}
      options={[
        { value: 'month', label: t('month') },
        { value: 'week', label: t('week') },
        { value: 'day', label: t('day') },
        { value: 'photo', label: t('photos') },
      ]}
      style={isPhone ? { marginTop: 12 } : { width: 270 }}
    />
  );

  return (
    <View style={{ flex: 1, flexDirection: 'row', backgroundColor: c.surface }}>
      <ScrollView
        style={{ flex: 1 }}
        contentContainerStyle={{
          paddingTop: insets.top + (isPhone ? 14 : 32),
          paddingBottom: insets.bottom + (isPhone ? 120 : 48),
          paddingHorizontal: isPhone ? 16 : 32,
        }}>
        <View style={styles.header}>
          <Text variant={isPhone ? 'title' : 'display'} accessibilityRole="header" numberOfLines={1} style={{ flexShrink: 1 }}>
            {heading}
          </Text>
          <View style={{ flexDirection: 'row' }}>
            <IconButton name="left" label={t('previous')} onPress={() => go(-1)} />
            <IconButton name="right" label={t('next')} onPress={() => go(1)} />
          </View>
          <View style={{ flex: 1 }} />
          {date !== todayKey() && (
            <Button
              small
              kind="secondary"
              label={t('today')}
              onPress={() => {
                setDirection(0);
                setDate(todayKey());
              }}
            />
          )}
          {!isPhone && controls}
        </View>
        {isPhone && controls}

        <GestureDetector gesture={swipe} touchAction="pan-y">
          <View style={{ overflow: 'hidden', marginTop: isPhone ? 14 : 20 }}>
            <Animated.View key={`${mode}-${period}`} entering={entering}>
              {mode === 'month' ? (
                <MonthGrid date={date} />
              ) : mode === 'photo' ? (
                <PhotoGrid date={date} />
              ) : mode === 'day' ? (
                <DayView date={date} />
              ) : isPhone ? (
                <WeekAgenda week={week} />
              ) : (
                <WeekGrid week={week} />
              )}
            </Animated.View>
          </View>
        </GestureDetector>

        {mode === 'month' && !isDesktop && <DayPanel date={date} />}
      </ScrollView>
      {mode === 'month' && isDesktop && (
        <View style={[styles.side, { borderLeftColor: c.line }]}>
          <ScrollView contentContainerStyle={{ paddingHorizontal: 24, paddingTop: 36, paddingBottom: 40 }}>
            <DayPanel date={date} side />
          </ScrollView>
        </View>
      )}
    </View>
  );
}

function useSpan(dates: DateKey[]) {
  const tasks = useData((s) => s.tables.tasks);
  const occurrences = useData((s) => s.tables.occurrences);
  const events = useCalendars((s) => s.events);
  const key = `${dates[0]}/${dates.length}`;
  return useMemo(() => {
    const items = itemsByDate({ tasks, occurrences }, dates);
    const byDay: Record<DateKey, ExternalEvent[]> = {};
    for (const e of events) (byDay[e.date] ??= []).push(e);
    return { items, events: byDay };
    // eslint-disable-next-line react-hooks/exhaustive-deps -- `key` stands for `dates`
  }, [tasks, occurrences, events, key]);
}

function MonthGrid({ date }: { date: DateKey }) {
  const { c } = useTheme();
  const f = useFormat();
  const { isPhone, height } = useLayout();
  const weekStart = useSettings((s) => s.weekStart);
  const grid = monthGrid(date, weekStart);
  const { items, events } = useSpan(grid);
  const rows = grid.length / 7;
  const cell = isPhone ? 62 : Math.max(96, Math.min(150, (height - 210) / rows));

  return (
    <View>
      <View style={{ flexDirection: 'row' }}>
        {grid.slice(0, 7).map((d) => (
          <View key={d} style={[styles.weekday, isPhone && { alignItems: 'center', paddingLeft: 0 }]}>
            <Text variant="micro" tone="ink3">
              {f.weekday(d)}
            </Text>
          </View>
        ))}
      </View>
      {Array.from({ length: rows }, (_, row) => (
        <View key={row} style={{ flexDirection: 'row', borderTopWidth: 1, borderTopColor: c.line }}>
          {grid.slice(row * 7, row * 7 + 7).map((d) => (
            <MonthCell
              key={d}
              date={d}
              height={cell}
              selected={d === date}
              outside={!sameMonth(d, date)}
              items={items[d]!}
              events={events[d] ?? []}
            />
          ))}
        </View>
      ))}
    </View>
  );
}

/** A month in pictures. A day leads to its page in the journal, where a photo is added. */
function PhotoGrid({ date }: { date: DateKey }) {
  const t = useT();
  const f = useFormat();
  const router = useRouter();
  const weekStart = useSettings((s) => s.weekStart);
  const reflections = useData((s) => s.tables.reflections);
  const grid = monthGrid(date, weekStart);
  const photoOn = (d: DateKey) => (reflections[d] && !reflections[d].deletedAt ? reflections[d].photo : null);
  return (
    <View style={{ maxWidth: 960 }}>
      <View style={{ flexDirection: 'row' }}>
        {grid.slice(0, 7).map((d) => (
          <View key={d} style={{ flex: 1, alignItems: 'center', paddingBottom: 8 }}>
            <Text variant="micro" tone="ink3">
              {f.weekday(d)}
            </Text>
          </View>
        ))}
      </View>
      {Array.from({ length: grid.length / 7 }, (_, row) => (
        <View key={row} style={{ flexDirection: 'row' }}>
          {grid.slice(row * 7, row * 7 + 7).map((d) => (
            <PhotoCell
              key={d}
              date={d}
              photo={photoOn(d)}
              outside={!sameMonth(d, date)}
              today={todayKey()}
              onPress={() => router.navigate({ pathname: '/journal', params: { date: d } })}
            />
          ))}
        </View>
      ))}
      {!grid.some((d) => sameMonth(d, date) && photoOn(d)) && (
        <Text variant="small" tone="ink3" style={{ marginTop: 14 }}>
          {t('noPhotos')}
        </Text>
      )}
    </View>
  );
}

function MonthCell({
  date,
  height,
  selected,
  outside,
  items,
  events,
}: {
  date: DateKey;
  height: number;
  selected: boolean;
  outside: boolean;
  items: DayItem[];
  events: ExternalEvent[];
}) {
  const { c, accent, cat } = useTheme();
  const t = useT();
  const f = useFormat();
  const { isPhone } = useLayout();
  const categories = useData((s) => s.tables.categories);
  const isToday = date === todayKey();
  const { ref, over } = useDropTarget({
    onDrop: (item) => {
      if (item.date === date) return;
      const back = { date: item.date, start: item.start };
      moveItem(item, { date });
      showToast(
        t('movedTo', { date: f.date(date, 'short') }),
        item.repeating ? undefined : () => moveItem({ ...item, date }, back),
      );
    },
  });

  const lines = [
    ...events.map((e) => ({ key: e.id, title: e.title, color: c.lineStrong, done: false })),
    ...items.map((i) => ({
      key: i.key,
      title: i.task.title,
      color: cat(categories[i.task.categoryId]?.color),
      done: i.done,
    })),
  ];
  const room = Math.max(1, Math.floor((height - 34) / 19));
  const shown = lines.length > room ? lines.slice(0, room - 1) : lines;

  return (
    <View ref={ref} collapsable={false} style={{ flex: 1, minWidth: 0 }}>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={`${f.date(date, 'long')}, ${t('itemCount', { count: lines.length })}`}
        accessibilityState={{ selected }}
        onPress={() => setDate(date)}
        style={({ hovered }) => [
          { height, paddingTop: 6 },
          isPhone ? { alignItems: 'center' } : { paddingHorizontal: 5 },
          hovered && { backgroundColor: c.hover },
          !isPhone && selected && { backgroundColor: withAlpha(accent.mark, 0.07) },
          over && { backgroundColor: accent.soft, boxShadow: `inset 0 0 0 1.5px ${accent.mark}` },
        ]}>
        <View
          style={[
            styles.number,
            isToday && { backgroundColor: accent.strong },
            isPhone && { alignSelf: 'center' },
            isPhone && selected && !isToday && { backgroundColor: accent.soft },
          ]}>
          <Text
            variant={isToday || selected ? 'smallStrong' : 'small'}
            tabular
            tone={isToday ? 'onAccent' : selected ? 'accent' : outside ? 'ink3' : 'ink'}
            style={outside && !isToday && !selected && { opacity: 0.6 }}>
            {Number(date.slice(8))}
          </Text>
        </View>
        {isPhone ? (
          <View style={styles.ticks}>
            {lines.slice(0, 5).map((l) => (
              <View key={l.key} style={[styles.tick, { backgroundColor: l.color, opacity: l.done ? 1 : 0.45 }]} />
            ))}
          </View>
        ) : (
          <View style={{ marginTop: 4, gap: 2, opacity: outside ? 0.55 : 1 }}>
            {shown.map((l) => (
              <View key={l.key} style={styles.line}>
                <LineMark done={l.done} color={l.color} />
                <Text variant="micro" tone={l.done ? 'ink3' : 'ink'} numberOfLines={1} style={{ flex: 1 }}>
                  {l.title}
                </Text>
              </View>
            ))}
            {lines.length > shown.length && (
              <Text variant="micro" tone="ink3" style={{ paddingLeft: 7 }}>
                {t('more', { count: lines.length - shown.length })}
              </Text>
            )}
          </View>
        )}
      </Pressable>
    </View>
  );
}

/** A bar for what is planned; it turns into a small tick when done. Both keep one text edge. */
function LineMark({ done, color }: { done: boolean; color: string }) {
  return (
    <View style={{ width: 11, alignItems: 'center' }}>
      {done ? <Icon name="check" size={11} color={deep(color)} weight={3} /> : <View style={{ width: 3, height: 11, borderRadius: 2, backgroundColor: color }} />}
    </View>
  );
}

function DayPanel({ date, side }: { date: DateKey; side?: boolean }) {
  const { c } = useTheme();
  const t = useT();
  const f = useFormat();
  const { items, events, strip, done } = useDay(date);
  return (
    <View style={!side && { marginTop: 8, borderTopWidth: 1, borderTopColor: c.line, paddingTop: 18 }}>
      <View style={{ flexDirection: 'row', alignItems: 'center', marginBottom: 14 }}>
        <Text variant="heading" accessibilityRole="header" style={{ flex: 1 }}>
          {f.date(date, 'long')}
        </Text>
        <IconButton name="plus" label={t('newTask')} onPress={() => openSheet({ name: 'task', preset: { date } })} style={{ marginRight: -8 }} />
      </View>
      <DayStrip strip={strip} height={34} label={t('doneOf', { done, total: items.length })} />
      <View style={{ height: 12 }} />
      {events.map((e) => (
        <View key={e.id} style={styles.event}>
          <View style={[styles.eventMark, { borderColor: c.lineStrong }]} />
          <View style={{ flex: 1 }}>
            <Text variant="bodyMedium">{e.title}</Text>
            <Text variant="small" tone="ink3" tabular>
              {[e.start !== null && f.timeRange(e.start, e.duration), e.source].filter(Boolean).join(' · ')}
            </Text>
          </View>
        </View>
      ))}
      {items.map((item) => (
        <TaskRow key={item.key} item={item} />
      ))}
      {!items.length && !events.length && (
        <Empty title={t('emptyDay')} detail={t('emptyDayHint')} />
      )}
    </View>
  );
}

function DayView({ date }: { date: DateKey }) {
  const t = useT();
  const { items, events } = useDay(date);
  const loose = items.filter((i) => i.start === null);
  const allDay = events.filter((e) => e.start === null);
  return (
    <View style={{ maxWidth: 760 }}>
      {allDay.length > 0 && (
        <Text variant="small" tone="ink2" style={{ marginBottom: 10 }}>
          {allDay.map((e) => e.title).join(' · ')}
        </Text>
      )}
      {loose.length > 0 && (
        <View style={{ marginBottom: 16 }}>
          <Text variant="smallStrong" tone="ink3">
            {t('noTimeYet')}
          </Text>
          {loose.map((item) => (
            <TaskRow key={item.key} item={item} />
          ))}
        </View>
      )}
      <Timeline date={date} items={items} events={events} />
    </View>
  );
}

function WeekGrid({ week }: { week: DateKey[] }) {
  const { c, accent } = useTheme();
  const f = useFormat();
  const { items, events } = useSpan(week);
  const { from, to } = useHours(week.map((d) => ({ items: items[d]!, events: events[d] ?? [] })));
  const today = todayKey();
  return (
    <View>
      <View style={{ flexDirection: 'row', paddingLeft: GUTTER }}>
        {week.map((d) => (
          <Pressable key={d} accessibilityRole="button" accessibilityLabel={f.date(d, 'long')} onPress={() => setDate(d)} style={styles.weekHead}>
            <Text variant="micro" tone={d === today ? 'accent' : 'ink3'}>
              {f.weekday(d)}
            </Text>
            <Text variant="title" tone={d === today ? 'accent' : 'ink'}>
              {Number(d.slice(8))}
            </Text>
          </Pressable>
        ))}
      </View>
      <View style={{ flexDirection: 'row', paddingLeft: GUTTER, minHeight: 30, borderBottomWidth: 1, borderBottomColor: c.line }}>
        {week.map((d) => (
          <LooseCell key={d} date={d} items={items[d]!.filter((i) => i.start === null)} />
        ))}
      </View>
      <View style={{ height: timelineHeight(from, to), marginTop: 12 }}>
        <HourLines from={from} to={to} />
        <View style={{ position: 'absolute', left: GUTTER, right: 0, top: 0, flexDirection: 'row' }}>
          {week.map((d) => (
            <View key={d} style={{ flex: 1, borderLeftWidth: 1, borderLeftColor: c.line, paddingLeft: 2, backgroundColor: d === today ? withAlpha(accent.mark, 0.04) : undefined }}>
              <DayColumn date={d} items={items[d]!} events={events[d] ?? []} from={from} to={to} dense />
            </View>
          ))}
        </View>
      </View>
    </View>
  );
}

function LooseCell({ date, items }: { date: DateKey; items: DayItem[] }) {
  const { c, cat, accent } = useTheme();
  const t = useT();
  const categories = useData((s) => s.tables.categories);
  const { ref, over } = useDropTarget({ onDrop: (item) => moveItem(item, { date, start: item.repeating ? item.start : null }) });
  return (
    <View ref={ref} collapsable={false} style={[{ flex: 1, minWidth: 0, padding: 3, gap: 2, borderRadius: 6 }, over && { backgroundColor: accent.soft }]}>
      {items.slice(0, 4).map((i) => (
        <Pressable
          key={i.key}
          accessibilityRole="button"
          onPress={() => openSheet({ name: 'task', item: i })}
          style={({ hovered }) => [styles.line, { height: 20, borderRadius: 4, paddingRight: 3 }, hovered && { backgroundColor: c.hover }]}>
          <LineMark done={i.done} color={cat(categories[i.task.categoryId]?.color)} />
          <Text variant="micro" tone={i.done ? 'ink3' : 'ink'} numberOfLines={1} style={{ flex: 1 }}>
            {i.task.title}
          </Text>
        </Pressable>
      ))}
      {items.length > 4 && (
        <Text variant="micro" tone="ink3" style={{ paddingLeft: 7 }}>
          {t('more', { count: items.length - 4 })}
        </Text>
      )}
    </View>
  );
}

/** Phones: a week reads better as seven day strips than as seven narrow columns. */
function WeekAgenda({ week }: { week: DateKey[] }) {
  return (
    <View>
      {week.map((d) => (
        <AgendaDay key={d} date={d} />
      ))}
    </View>
  );
}

function AgendaDay({ date }: { date: DateKey }) {
  const { c } = useTheme();
  const f = useFormat();
  const t = useT();
  const { items, strip, done } = useDay(date);
  const isToday = date === todayKey();
  return (
    <View style={[styles.agenda, { borderTopColor: c.line }]}>
      <View style={{ width: 44 }}>
        <Text variant="micro" tone={isToday ? 'accent' : 'ink3'}>
          {f.weekday(date)}
        </Text>
        <Text variant="title" tone={isToday ? 'accent' : 'ink'}>
          {Number(date.slice(8))}
        </Text>
      </View>
      <View style={{ flex: 1 }}>
        <DayStrip strip={strip} height={28} label={t('doneOf', { done, total: items.length })} />
        <View style={{ marginTop: 6 }}>
          {items.map((item) => (
            <TaskRow key={item.key} item={item} />
          ))}
        </View>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  header: { flexDirection: 'row', alignItems: 'center', gap: 10, minHeight: 42 },
  side: { width: 360, borderLeftWidth: 1 },
  weekday: { flex: 1, paddingBottom: 8, paddingLeft: 11 },
  number: { minWidth: 26, height: 26, paddingHorizontal: 4, borderRadius: 9, alignItems: 'center', justifyContent: 'center', alignSelf: 'flex-start' },
  ticks: { flexDirection: 'row', gap: 2.5, marginTop: 5, height: 10, alignSelf: 'center' },
  tick: { width: 3.5, height: 10, borderRadius: 2 },
  line: { flexDirection: 'row', alignItems: 'center', gap: 5, height: 17 },
  weekHead: { flex: 1, alignItems: 'center', paddingBottom: 8, borderRadius: 8 },
  agenda: { flexDirection: 'row', gap: 12, borderTopWidth: 1, paddingTop: 14, paddingBottom: 12 },
  event: { flexDirection: 'row', alignItems: 'center', gap: 12, minHeight: 46 },
  eventMark: { width: 22, height: 22, borderRadius: 7, borderWidth: 1.6, borderStyle: 'dotted' },
});
