import { useState } from 'react';
import { StyleSheet, View } from 'react-native';
import Animated, { FadeIn, FadeOut, LinearTransition } from 'react-native-reanimated';

import { Screen, Section } from '@/components/screen';
import { Button, IconButton } from '@/components/ui/button';
import { Check } from '@/components/ui/check';
import { Field, Toggle } from '@/components/ui/controls';
import { Icon } from '@/components/ui/icon';
import { Pressable } from '@/components/ui/pressable';
import { Text } from '@/components/ui/text';
import { addParsed, categoryIdFor } from '@/features/planner/composer';
import { haptic } from '@/hooks/haptics';
import { useNow } from '@/hooks/use-now';
import { useFormat, useT } from '@/i18n';
import { todayKey } from '@/lib/date';
import { alive } from '@/lib/day';
import { parseMany, type ParsedTask } from '@/lib/planner/parse';
import { rebalance, type Move } from '@/lib/planner/rebalance';
import { plannerErrorKey, planText, rankMoves, usePlannerReady } from '@/services/ai';
import { moveItem } from '@/stores/actions';
import { useCalendars } from '@/stores/calendars';
import { getTables, remove, useData } from '@/stores/data';
import { useSession } from '@/stores/session';
import { useSettings } from '@/stores/settings';
import { showToast } from '@/stores/ui';
import { useTheme } from '@/theme';

export default function PlannerScreen() {
  const t = useT();
  const ready = usePlannerReady();
  const status = useSession((s) => s.status);
  const [useAi, setUseAi] = useState(true);
  const ai = ready && useAi;
  return (
    <Screen title={t('planner')} lead={t('plannerLead')} maxWidth={760}>
      <View style={styles.engine}>
        <Text variant="small" tone="ink3" style={{ flex: 1 }}>
          {t(ai ? 'engineAi' : status === 'signedOut' ? 'engineLocalSignIn' : 'engineLocal')}
        </Text>
        {ready && <Toggle label={t('useAi')} value={useAi} onChange={setUseAi} />}
      </View>
      <Write ai={ai} />
      <Rearrange ai={ai} />
    </Screen>
  );
}

/** Notes in, plans out. Nothing is added until the person agrees to it. */
function Write({ ai }: { ai: boolean }) {
  const { c, cat } = useTheme();
  const t = useT();
  const f = useFormat();
  const categories = useData((s) => s.tables.categories);
  const [text, setText] = useState('');
  const [busy, setBusy] = useState(false);
  const [found, setFound] = useState<{ task: ParsedTask; on: boolean }[] | null>(null);
  const picked = found?.filter((x) => x.on) ?? [];

  const read = async () => {
    setBusy(true);
    const local = () => parseMany(text, { today: todayKey(), categories: alive(getTables().categories).map((k) => k.name) });
    try {
      const tasks = ai ? await planText(text) : local();
      setFound(tasks.map((task) => ({ task, on: true })));
    } catch (error) {
      showToast(t(plannerErrorKey(error)));
      setFound(local().map((task) => ({ task, on: true })));
    } finally {
      setBusy(false);
    }
  };

  const add = () => {
    const ids = picked.map((x) => addParsed(x.task, null).id);
    haptic.done();
    showToast(t('tasksAdded', { count: ids.length }), () => remove('tasks', ...ids));
    setFound(null);
    setText('');
  };

  return (
    <Section title={t('writeTitle')} style={{ marginTop: 22 }}>
      <Field
        multiline
        value={text}
        onChangeText={(next) => {
          setText(next);
          setFound(null);
        }}
        placeholder={t('writePlaceholder')}
        accessibilityLabel={t('writeTitle')}
        inputStyle={{ minHeight: 124 }}
      />
      {!found && <Button label={t('makePlan')} disabled={!text.trim()} busy={busy} onPress={read} style={{ marginTop: 12, alignSelf: 'flex-start' }} />}
      {found && (
        <Animated.View entering={FadeIn.duration(200)} style={{ marginTop: 14 }}>
          {found.length === 0 && (
            <Text variant="body" tone="ink3">
              {t('nothingFound')}
            </Text>
          )}
          {found.map(({ task, on }, i) => {
            const category = categories[categoryIdFor(task.category) ?? ''];
            return (
              <Pressable
                key={i}
                accessibilityRole="checkbox"
                accessibilityLabel={task.title}
                accessibilityState={{ checked: on }}
                aria-checked={on}
                onPress={() => setFound(found.map((x, j) => (j === i ? { ...x, on: !on } : x)))}
                style={[styles.row, { borderBottomColor: c.line }]}>
                <Check done={on} color={cat(category?.color)} />
                <View style={{ flex: 1, gap: 1 }}>
                  <Text variant="bodyMedium" tone={on ? 'ink' : 'ink3'}>
                    {task.title}
                  </Text>
                  <Text variant="small" tone="ink3" tabular>
                    {[
                      task.date ? f.date(task.date, 'medium') : t('noDate'),
                      task.start !== null && f.timeRange(task.start, task.duration ?? 60),
                      task.recurrence && f.recurrence(task.recurrence),
                      category?.name,
                    ]
                      .filter(Boolean)
                      .join(' · ')}
                  </Text>
                </View>
              </Pressable>
            );
          })}
          {found.length > 0 && (
            <Button label={t('addCount', { count: picked.length })} disabled={!picked.length} onPress={add} style={{ marginTop: 16, alignSelf: 'flex-start' }} />
          )}
        </Animated.View>
      )}
    </Section>
  );
}

function Rearrange({ ai }: { ai: boolean }) {
  const { c, cat, accent } = useTheme();
  const t = useT();
  const f = useFormat();
  const { today, minutes } = useNow();
  const tables = useData((s) => s.tables);
  const events = useCalendars((s) => s.events);
  const { dayStart, dayEnd, capacity } = useSettings();
  const [skipped, setSkipped] = useState<string[]>([]);
  const [ranked, setRanked] = useState<{ order: string[]; note: string } | null>(null);
  const [busy, setBusy] = useState(false);

  // Waking hours, minus the edges nobody wants work pushed into.
  const input = { tables, events, today, now: minutes, dayStart: Math.max(dayStart, 9 * 60), dayEnd: Math.min(dayEnd, 22 * 60), capacity };
  const { moves, unplaced } = rebalance({ ...input, priority: ranked?.order });
  const shown = moves.filter((m) => !skipped.includes(m.item.key));

  const rank = async () => {
    setBusy(true);
    try {
      setRanked(await rankMoves(moves));
    } catch (error) {
      showToast(t(plannerErrorKey(error)));
    } finally {
      setBusy(false);
    }
  };

  const apply = (list: Move[]) => {
    for (const m of list) moveItem(m.item, { date: m.toDate, start: m.toStart, duration: m.duration });
    haptic.done();
    const undoable = list.every((m) => !m.item.repeating);
    showToast(
      t('rearranged', { count: list.length }),
      undoable
        ? () => {
            for (const m of list) moveItem({ ...m.item, date: m.toDate }, { date: m.item.date, start: m.item.start, duration: m.item.duration });
          }
        : undefined,
    );
    setRanked(null);
  };

  return (
    <Section
      title={t('rearrangeTitle')}
      style={{ marginTop: 44 }}
      right={ai && moves.length > 1 ? <Button small kind="secondary" icon="planner" label={t('rankWithAi')} busy={busy} onPress={rank} /> : undefined}>
      <Text variant="body" tone="ink3" style={{ marginBottom: 6 }}>
        {ranked?.note || (shown.length ? t('rearrangeLead') : t('nothingToMove'))}
      </Text>
      {shown.map((m) => (
        <Animated.View
          key={m.item.key}
          layout={LinearTransition.duration(220)}
          exiting={FadeOut.duration(120)}
          style={[styles.row, { borderBottomColor: c.line }]}>
          <View style={{ width: 4, height: 30, borderRadius: 2, backgroundColor: cat(tables.categories[m.item.task.categoryId]?.color) }} />
          <View style={{ flex: 1, gap: 2 }}>
            <Text variant="bodyMedium">{m.item.task.title}</Text>
            <View style={styles.move}>
              <Text variant="small" tone="ink3">
                {m.reason === 'overdue' ? f.date(m.item.date, 'short') : t('noTime')}
              </Text>
              <Icon name="right" size={12} color={c.ink3} />
              <Text variant="smallStrong" tone="accent" tabular>
                {f.date(m.toDate, 'short')} {f.timeRange(m.toStart, m.duration)}
              </Text>
            </View>
          </View>
          <IconButton name="check" label={`${m.item.task.title}, ${t('accept')}`} color={accent.strong} onPress={() => apply([m])} />
          <IconButton name="close" size={16} label={`${m.item.task.title}, ${t('leaveAsIs')}`} onPress={() => setSkipped([...skipped, m.item.key])} />
        </Animated.View>
      ))}
      {shown.length > 0 && <Button label={t('applyAll', { count: shown.length })} onPress={() => apply(shown)} style={{ marginTop: 18, alignSelf: 'flex-start' }} />}
      {unplaced.length > 0 && (
        <Text variant="small" tone="peach" style={{ marginTop: 14 }}>
          {t('unplaced', { titles: unplaced.map((i) => i.task.title).join(', ') })}
        </Text>
      )}
    </Section>
  );
}

const styles = StyleSheet.create({
  engine: { flexDirection: 'row', alignItems: 'center', gap: 14, minHeight: 28 },
  row: { flexDirection: 'row', alignItems: 'center', gap: 13, minHeight: 62, paddingVertical: 9, borderBottomWidth: 1 },
  move: { flexDirection: 'row', alignItems: 'center', flexWrap: 'wrap', gap: 6 },
});
