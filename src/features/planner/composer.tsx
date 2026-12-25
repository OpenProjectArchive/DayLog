import { useState } from 'react';
import { StyleSheet, TextInput, View } from 'react-native';
import Animated, { FadeIn } from 'react-native-reanimated';

import { Icon } from '@/components/ui/icon';
import { Pressable } from '@/components/ui/pressable';
import { Sheet } from '@/components/ui/sheet';
import { Text } from '@/components/ui/text';
import { haptic } from '@/hooks/haptics';
import { useFormat, useT } from '@/i18n';
import { todayKey } from '@/lib/date';
import { alive, byOrder } from '@/lib/day';
import { parseTask, type ParsedTask } from '@/lib/planner/parse';
import { keepFocus } from '@/lib/pointer';
import { addTask } from '@/stores/actions';
import { getTables, remove, useData } from '@/stores/data';
import { closeSheet, showToast } from '@/stores/ui';
import { radius, type, useTheme } from '@/theme';
import type { DateKey } from '@/types';

/** Matches a category by name; an unknown `#tag` falls back to the first category. */
export function categoryIdFor(name: string | null): string | undefined {
  if (!name) return undefined;
  const wanted = name.toLowerCase();
  return alive(getTables().categories).find((c) => c.name.toLowerCase() === wanted)?.id;
}

export function addParsed(parsed: ParsedTask, fallbackDate: DateKey | null) {
  return addTask({
    title: parsed.title,
    date: parsed.date ?? fallbackDate,
    start: parsed.start,
    duration: parsed.duration ?? 60,
    recurrence: parsed.recurrence,
    reminder: parsed.start === null ? null : parsed.reminder,
    categoryId: categoryIdFor(parsed.category),
  });
}

/**
 * Type a sentence, watch it turn into a plan. What was understood is shown while typing, so
 * nothing is a surprise after Enter.
 */
export function Composer({ date, autoFocus, onAdded }: { date: DateKey; autoFocus?: boolean; onAdded?: () => void }) {
  const { c, accent, cat } = useTheme();
  const t = useT();
  const f = useFormat();
  const table = useData((s) => s.tables.categories);
  const categories = alive(table).sort(byOrder);
  const [text, setText] = useState('');
  const [focused, setFocused] = useState(false);

  const parsed = text.trim()
    ? parseTask(text, { today: todayKey(), categories: categories.map((k) => k.name) })
    : null;
  const category = parsed && categories.find((k) => k.name === parsed.category);
  const day = parsed?.date ?? date;

  const submit = () => {
    if (!parsed?.title) return;
    const task = addParsed(parsed, date);
    haptic.done();
    setText('');
    showToast(t('addedTo', { date: f.date(day, 'short') }), () => remove('tasks', task.id));
    onAdded?.();
  };

  return (
    <View>
      <View
        style={[
          styles.box,
          { backgroundColor: focused ? c.surface : c.canvas, borderColor: focused ? accent.mark : c.line },
        ]}>
        <TextInput
          autoFocus={autoFocus}
          accessibilityLabel={t('quickAdd')}
          value={text}
          onChangeText={setText}
          onFocus={() => setFocused(true)}
          onBlur={() => setFocused(false)}
          onSubmitEditing={submit}
          {...keepFocus}
          returnKeyType="done"
          placeholder={t('composerPlaceholder')}
          placeholderTextColor={c.ink3}
          selectionColor={accent.mark}
          maxFontSizeMultiplier={1.4}
          style={[type.body, styles.input, { color: c.ink }]}
        />
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={t('add')}
          disabled={!parsed?.title}
          onPress={submit}
          style={[styles.send, { backgroundColor: parsed?.title ? accent.strong : c.sunken }]}>
          <Icon name="up" size={17} color={parsed?.title ? accent.on : c.ink3} weight={2} />
        </Pressable>
      </View>
      {parsed?.title ? (
        <Animated.View entering={FadeIn.duration(140)} style={styles.preview} aria-live="polite">
          <Text variant="smallStrong" numberOfLines={1} style={{ flexShrink: 1 }}>
            {parsed.title}
          </Text>
          <Fact icon="calendar" text={f.date(day, 'short')} />
          {parsed.start !== null && <Fact icon="clock" text={f.timeRange(parsed.start, parsed.duration ?? 60)} />}
          {parsed.recurrence && <Fact icon="repeat" text={f.recurrence(parsed.recurrence)} />}
          {parsed.reminder !== null && parsed.start !== null && (
            <Fact icon="bell" text={t('before', { time: f.duration(parsed.reminder) })} />
          )}
          {category && (
            <View style={styles.fact}>
              <View style={{ width: 8, height: 8, borderRadius: 3, backgroundColor: cat(category.color) }} />
              <Text variant="small" tone="ink2">
                {category.name}
              </Text>
            </View>
          )}
        </Animated.View>
      ) : null}
    </View>
  );
}

function Fact({ icon, text }: { icon: 'calendar' | 'clock' | 'repeat' | 'bell'; text: string }) {
  const { accent } = useTheme();
  return (
    <View style={styles.fact}>
      <Icon name={icon} size={14} color={accent.mark} />
      <Text variant="small" tone="ink2" tabular>
        {text}
      </Text>
    </View>
  );
}

export function QuickSheet({ date }: { date: DateKey }) {
  const t = useT();
  return (
    <Sheet title={t('quickAdd')} onClosed={closeSheet}>
      {() => (
        <View style={{ gap: 14, minHeight: 130 }}>
          <Composer date={date} autoFocus />
          <Text variant="small" tone="ink3">
            {t('composerHint')}
          </Text>
        </View>
      )}
    </Sheet>
  );
}

const styles = StyleSheet.create({
  box: { flexDirection: 'row', alignItems: 'center', borderWidth: 1, borderRadius: radius.lg, paddingLeft: 16, paddingRight: 7, minHeight: 50 },
  input: { flex: 1, paddingVertical: 12, outlineWidth: 0 },
  send: { width: 36, height: 36, borderRadius: 10, alignItems: 'center', justifyContent: 'center' },
  preview: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', columnGap: 14, rowGap: 6, paddingHorizontal: 16, paddingTop: 10 },
  fact: { flexDirection: 'row', alignItems: 'center', gap: 5 },
});
