import { useLocalSearchParams } from 'expo-router';
import { useState } from 'react';
import { StyleSheet, View } from 'react-native';

import { DayStrip } from '@/components/day-strip';
import { Screen, Section } from '@/components/screen';
import { IconButton } from '@/components/ui/button';
import { Field } from '@/components/ui/controls';
import { Icon } from '@/components/ui/icon';
import { Pressable } from '@/components/ui/pressable';
import { Text } from '@/components/ui/text';
import { MoodIcon, moodIcons, moods, useMoodColor } from '@/features/journal/mood';
import { DayPhoto, PhotoThumb } from '@/features/journal/photo';
import { useDay } from '@/features/tasks/use-day';
import { haptic } from '@/hooks/haptics';
import { useNow } from '@/hooks/use-now';
import { useFormat, useT } from '@/i18n';
import { addDays } from '@/lib/date';
import { alive } from '@/lib/day';
import { commitTomorrow, saveReflection } from '@/stores/actions';
import { useData } from '@/stores/data';
import { radius, useTheme, withAlpha } from '@/theme';
import type { DateKey, Reflection } from '@/types';

const hasText = (r: Reflection) => !!(r.mood || r.good.trim() || r.hard.trim() || r.tomorrow.trim() || r.photo);

export default function JournalScreen() {
  const t = useT();
  const { today } = useNow();
  const params = useLocalSearchParams<{ date?: string }>();
  const wanted = params.date && /^\d{4}-\d{2}-\d{2}$/.test(params.date) && params.date <= today ? params.date : today;
  const [seen, setSeen] = useState(wanted);
  const [date, setDate] = useState<DateKey>(wanted);
  if (seen !== wanted) {
    setSeen(wanted);
    setDate(wanted);
  }
  const table = useData((s) => s.tables.reflections);
  const past = alive(table)
    .filter((r) => r.date !== date && hasText(r))
    .sort((a, b) => b.date.localeCompare(a.date))
    .slice(0, 60);

  return (
    <Screen title={t('journal')} lead={t('journalLead')} maxWidth={720}>
      <Editor key={date} date={date} today={today} onDate={setDate} />
      {past.length > 0 && (
        <Section title={t('pastDays')} style={{ marginTop: 44 }}>
          {past.map((r) => (
            <PastDay key={r.id} entry={r} onOpen={() => setDate(r.date)} />
          ))}
        </Section>
      )}
    </Screen>
  );
}

function Editor({ date, today, onDate }: { date: DateKey; today: DateKey; onDate: (date: DateKey) => void }) {
  const { c } = useTheme();
  const t = useT();
  const f = useFormat();
  const saved = useData((s) => s.tables.reflections[date]);
  const entry = saved && !saved.deletedAt ? saved : undefined;
  const { items, strip, done } = useDay(date);
  const color = useMoodColor();

  return (
    <View style={{ gap: 24 }}>
      <View>
        <View style={{ flexDirection: 'row', alignItems: 'center', marginBottom: 12 }}>
          <Text variant="heading" style={{ flex: 1 }}>
            {f.date(date, 'long')}
          </Text>
          <IconButton name="left" label={t('previousDay')} onPress={() => onDate(addDays(date, -1))} />
          {date < today && <IconButton name="right" label={t('nextDay')} onPress={() => onDate(addDays(date, 1))} />}
        </View>
        <DayStrip strip={strip} height={44} labels reveal label={t('doneOf', { done, total: items.length })} />
        <Text variant="small" tone="ink3" style={{ marginTop: 10 }}>
          {items.length ? t('doneOf', { done, total: items.length }) : t('nothingPlanned')}
        </Text>
      </View>

      <View style={{ gap: 12 }}>
        <Text variant="bodyStrong">{t('moodQuestion')}</Text>
        <View role="radiogroup" aria-label={t('moodQuestion')} style={{ flexDirection: 'row', gap: 8 }}>
          {moods.map((mood) => {
            const on = entry?.mood === mood;
            return (
              <Pressable
                key={mood}
                accessibilityRole="radio"
                accessibilityLabel={t(`mood_${mood}`)}
                accessibilityState={{ checked: on }}
                aria-checked={on}
                onPress={() => {
                  haptic.tick();
                  saveReflection(date, { mood: on ? null : mood });
                }}
                style={({ hovered, pressed }) => [
                  styles.mood,
                  { borderColor: on ? color(mood) : c.line, backgroundColor: on ? withAlpha(color(mood), 0.12) : hovered ? c.hover : 'transparent' },
                  pressed && { transform: [{ scale: 0.96 }] },
                ]}>
                <Icon name={moodIcons[mood]} size={28} color={on ? color(mood) : c.ink3} />
                <Text variant="micro" tone={on ? 'ink' : 'ink3'} numberOfLines={1}>
                  {t(`mood_${mood}`)}
                </Text>
              </Pressable>
            );
          })}
        </View>
      </View>

      <Field label={t('good')} placeholder={t('goodHint')} multiline value={entry?.good ?? ''} onChangeText={(good) => saveReflection(date, { good })} />
      <Field label={t('hard')} placeholder={t('hardHint')} multiline value={entry?.hard ?? ''} onChangeText={(hard) => saveReflection(date, { hard })} />
      <Field
        label={t('tomorrowOne')}
        placeholder={t('tomorrowHint')}
        hint={t('tomorrowNote')}
        value={entry?.tomorrow ?? ''}
        onChangeText={(tomorrow) => saveReflection(date, { tomorrow })}
        onBlur={() => commitTomorrow(date)}
        returnKeyType="done"
      />
      <DayPhoto date={date} photo={entry?.photo ?? null} />
    </View>
  );
}

function PastDay({ entry, onOpen }: { entry: Reflection; onOpen: () => void }) {
  const { c } = useTheme();
  const t = useT();
  const f = useFormat();
  const { strip, items, done } = useDay(entry.date);
  return (
    <Pressable
      accessibilityRole="button"
      onPress={onOpen}
      style={({ hovered }) => [styles.past, { borderTopColor: c.line }, hovered && { backgroundColor: c.canvas }]}>
      <View style={{ width: 46, alignItems: 'center' }}>
        {entry.mood ? <MoodIcon mood={entry.mood} size={24} framed /> : <Icon name="journal" color={c.ink3} />}
      </View>
      <View style={{ flex: 1, gap: 7 }}>
        <Text variant="smallStrong" tone="ink2">
          {f.date(entry.date, 'medium')}
        </Text>
        <DayStrip strip={strip} height={22} label={t('doneOf', { done, total: items.length })} />
        {!!(entry.good || entry.hard) && (
          <Text variant="body" numberOfLines={3}>
            {[entry.good, entry.hard].filter(Boolean).join(' ')}
          </Text>
        )}
      </View>
      {entry.photo && <PhotoThumb photo={entry.photo} />}
    </Pressable>
  );
}

const styles = StyleSheet.create({
  mood: { flex: 1, maxWidth: 112, height: 78, borderWidth: 1, borderRadius: radius.md, alignItems: 'center', justifyContent: 'center', gap: 6 },
  past: { flexDirection: 'row', gap: 16, borderTopWidth: 1, paddingVertical: 18, paddingHorizontal: 8, marginHorizontal: -8 },
});
