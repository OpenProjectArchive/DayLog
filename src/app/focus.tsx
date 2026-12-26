import { useKeepAwake } from 'expo-keep-awake';
import { useEffect, useState } from 'react';
import { StyleSheet, View } from 'react-native';

import { Screen, Section } from '@/components/screen';
import { Button } from '@/components/ui/button';
import { Chip } from '@/components/ui/controls';
import { Text } from '@/components/ui/text';
import { haptic } from '@/hooks/haptics';
import { useNow } from '@/hooks/use-now';
import { useFormat, useT } from '@/i18n';
import { clock } from '@/lib/date';
import { alive } from '@/lib/day';
import { FocusTogether } from '@/features/social/together';
import { useDay } from '@/features/tasks/use-day';
import { useData } from '@/stores/data';
import { elapsedOf, pauseFocus, resumeFocus, startFocus, stopFocus, useFocus } from '@/stores/focus';
import { setSettings, useSettings } from '@/stores/settings';
import type { Focusing } from '@/stores/social';
import { fonts, useLayout, useTheme } from '@/theme';

const LENGTHS = [15, 25, 45, 60, 90];

export default function FocusScreen() {
  const t = useT();
  const f = useFormat();
  const { c, cat } = useTheme();
  const { today } = useNow();
  const { items } = useDay(today);
  const state = useFocus();
  const minutes = useSettings((s) => s.focusMinutes);
  const sessions = useData((s) => s.tables.focusSessions);
  const tasks = useData((s) => s.tables.tasks);
  const categories = useData((s) => s.tables.categories);
  const [taskId, setTaskId] = useState<string | null>(null);
  const open = items.filter((i) => !i.done);
  const todays = alive(sessions)
    .filter((s) => s.date === today)
    .sort((a, b) => b.startedAt.localeCompare(a.startedAt));
  const total = todays.reduce((sum, s) => sum + s.seconds, 0);
  const running = state.phase !== 'idle';

  const start = (friend?: Focusing) => {
    haptic.done();
    if (friend) setSettings({ shareFocus: true });
    startFocus(taskId, open.find((i) => i.task.id === taskId)?.task.title ?? '', friend);
  };

  return (
    <Screen title={t('focus')} lead={running ? undefined : t('focusLead')} maxWidth={720}>
      <Clock />
      {running ? (
        <View style={styles.controls}>
          {state.runningSince ? (
            <Button kind="secondary" icon="pause" label={t('pause')} onPress={pauseFocus} style={styles.big} />
          ) : (
            <Button icon="play" label={t('resume')} onPress={resumeFocus} style={styles.big} />
          )}
          <Button kind="secondary" icon="stop" label={state.phase === 'break' ? t('skipBreak') : t('finish')} onPress={stopFocus} style={styles.big} />
        </View>
      ) : (
        <>
          <View style={styles.wrap}>
            {LENGTHS.map((m) => (
              <Chip key={m} label={f.duration(m)} selected={minutes === m} onPress={() => setSettings({ focusMinutes: m })} />
            ))}
          </View>
          {open.length > 0 && (
            <View style={{ gap: 10, marginTop: 24 }}>
              <Text variant="smallStrong" tone="ink2">
                {t('focusOn')}
              </Text>
              <View style={styles.wrap}>
                {open.slice(0, 8).map((i) => (
                  <Chip
                    key={i.key}
                    label={i.task.title}
                    color={cat(categories[i.task.categoryId]?.color)}
                    selected={taskId === i.task.id}
                    onPress={() => setTaskId(taskId === i.task.id ? null : i.task.id)}
                  />
                ))}
              </View>
            </View>
          )}
          <View style={styles.controls}>
            <Button icon="play" label={t('startFocus')} onPress={() => start()} style={styles.big} />
          </View>
        </>
      )}

      <FocusTogether onJoin={start} />

      <Section
        title={t('todaysFocus')}
        right={
          <Text variant="bodyStrong" tabular>
            {f.duration(Math.round(total / 60))}
          </Text>
        }>
        {todays.length === 0 && (
          <Text variant="body" tone="ink3">
            {t('noFocus')}
          </Text>
        )}
        {todays.map((s) => {
          const at = new Date(s.startedAt);
          const task = s.taskId ? tasks[s.taskId] : undefined;
          return (
            <View key={s.id} style={[styles.session, { borderBottomColor: c.line }]}>
              <Text variant="body" tone="ink3" tabular style={{ width: 52 }}>
                {clock(at.getHours() * 60 + at.getMinutes())}
              </Text>
              <Text variant="bodyMedium" numberOfLines={1} style={{ flex: 1 }}>
                {task?.title || s.label || t('freeFocus')}
              </Text>
              <Text variant="body" tone="ink2" tabular>
                {f.duration(Math.round(s.seconds / 60))}
              </Text>
            </View>
          );
        })}
      </Section>
    </Screen>
  );
}

/** Time left as sixty bars, the same marks as the day strip: each one fills as it passes. */
function Clock() {
  const { c, accent, cat } = useTheme();
  const t = useT();
  const { isPhone } = useLayout();
  const state = useFocus();
  const minutes = useSettings((s) => s.focusMinutes);
  const [now, setNow] = useState(() => Date.now());

  useEffect(() => {
    if (!state.runningSince) return;
    const update = () => setNow(Date.now());
    const first = setTimeout(update, 0);
    const timer = setInterval(update, 250);
    return () => {
      clearTimeout(first);
      clearInterval(timer);
    };
  }, [state.runningSince]);

  const length = state.phase === 'idle' ? minutes * 60 : state.length;
  const elapsed = state.phase === 'idle' ? 0 : Math.max(0, elapsedOf(state, now));
  const left = Math.ceil(length - elapsed);
  const text = `${String(Math.floor(left / 60)).padStart(2, '0')}:${String(left % 60).padStart(2, '0')}`;
  const color = state.phase === 'break' ? cat('teal') : accent.mark;
  const passed = length ? (elapsed / length) * 60 : 0;
  const size = isPhone ? 84 : 116;

  return (
    <View style={{ paddingTop: isPhone ? 18 : 10, paddingBottom: 26 }}>
      {state.runningSince && <KeepAwake />}
      <Text variant="bodyStrong" tone={state.phase === 'idle' ? 'ink3' : 'ink2'} numberOfLines={1}>
        {state.phase === 'break' ? t('break') : state.phase === 'focus' ? state.label || t('freeFocus') : t('ready')}
      </Text>
      <Text
        accessibilityRole="timer"
        tabular
        adjustsFontSizeToFit
        numberOfLines={1}
        maxFontSizeMultiplier={1}
        style={{ fontFamily: fonts.bold, fontSize: size, lineHeight: size * 1.16, letterSpacing: -size * 0.045, marginLeft: -size * 0.04 }}>
        {text}
      </Text>
      <View style={styles.bars} accessible={false}>
        {Array.from({ length: 60 }, (_, i) => {
          const fill = Math.min(1, Math.max(0, passed - i));
          return (
            <View key={i} style={{ flex: 1, height: '100%', justifyContent: 'flex-end' }}>
              <View
                style={{
                  height: fill > 0 ? '100%' : i % 5 === 0 ? '52%' : '34%',
                  borderRadius: 4,
                  backgroundColor: fill > 0 ? color : c.night,
                  opacity: fill > 0 ? 0.35 + fill * 0.65 : 1,
                }}
              />
            </View>
          );
        })}
      </View>
    </View>
  );
}

function KeepAwake() {
  useKeepAwake();
  return null;
}

const styles = StyleSheet.create({
  bars: { flexDirection: 'row', gap: 3, height: 52, marginTop: 10 },
  wrap: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  controls: { flexDirection: 'row', gap: 10, marginTop: 26 },
  big: { minWidth: 132, minHeight: 50 },
  session: { flexDirection: 'row', alignItems: 'center', minHeight: 48, borderBottomWidth: 1, gap: 10 },
});
