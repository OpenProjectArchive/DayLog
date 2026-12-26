import { useRouter } from 'expo-router';
import { useDeferredValue, useMemo, useState } from 'react';
import { StyleSheet, View } from 'react-native';

import { Screen } from '@/components/screen';
import { Button } from '@/components/ui/button';
import { Check } from '@/components/ui/check';
import { Chip, Empty, Field } from '@/components/ui/controls';
import { Icon } from '@/components/ui/icon';
import { Pressable } from '@/components/ui/pressable';
import { Text } from '@/components/ui/text';
import { MoodIcon } from '@/features/journal/mood';
import { useFormat, useT, type Key } from '@/i18n';
import { todayKey } from '@/lib/date';
import { itemToOpen } from '@/lib/day';
import { highlight, search, wordsOf, type Hit, type HitKind } from '@/lib/search';
import { useData } from '@/stores/data';
import { openSheet } from '@/stores/ui';
import { useTheme } from '@/theme';

const PAGE = 60;
const kinds: { kind: HitKind; label: Key }[] = [
  { kind: 'task', label: 'tasks' },
  { kind: 'journal', label: 'journal' },
  { kind: 'goal', label: 'goals' },
  { kind: 'habit', label: 'habits' },
  { kind: 'routine', label: 'routines' },
];

export default function SearchScreen() {
  const t = useT();
  const tables = useData((s) => s.tables);
  const [query, setQuery] = useState('');
  const [kind, setKind] = useState<HitKind | null>(null);
  const [limit, setLimit] = useState(PAGE);
  // Typing stays quick however long the history is.
  const asked = useDeferredValue(query);
  const hits = useMemo(() => search(tables, asked), [tables, asked]);
  const words = wordsOf(asked);
  const present = kinds.filter((k) => hits.some((h) => h.kind === k.kind));
  const wanted = present.some((k) => k.kind === kind) ? kind : null;
  const shown = wanted ? hits.filter((h) => h.kind === wanted) : hits;

  return (
    <Screen title={t('search')} maxWidth={720}>
      <Field
        autoFocus
        accessibilityLabel={t('search')}
        placeholder={t('searchPlaceholder')}
        value={query}
        onChangeText={(text) => {
          setQuery(text);
          setLimit(PAGE);
        }}
        autoCapitalize="none"
        autoCorrect={false}
        returnKeyType="search"
        clearButtonMode="while-editing"
      />
      {present.length > 1 && (
        <View style={styles.filters}>
          <Chip label={t('allKinds', { count: hits.length })} selected={!wanted} onPress={() => setKind(null)} />
          {present.map((k) => (
            <Chip
              key={k.kind}
              label={`${t(k.label)} ${hits.filter((h) => h.kind === k.kind).length}`}
              selected={wanted === k.kind}
              onPress={() => setKind(k.kind)}
            />
          ))}
        </View>
      )}
      <View style={{ marginTop: 14 }} aria-live="polite">
        {!words.length ? (
          <Text variant="small" tone="ink3">
            {t('searchHint')}
          </Text>
        ) : !shown.length ? (
          <Empty title={t('noResults', { query: asked.trim() })} detail={t('noResultsHint')} />
        ) : (
          shown.slice(0, limit).map((hit) => <Result key={hit.key} hit={hit} words={words} />)
        )}
      </View>
      {shown.length > limit && (
        <Button kind="secondary" label={t('more', { count: shown.length - limit })} onPress={() => setLimit(limit + PAGE)} style={{ marginTop: 16, alignSelf: 'flex-start' }} />
      )}
    </Screen>
  );
}

function Result({ hit, words }: { hit: Hit; words: string[] }) {
  const { c, cat } = useTheme();
  const t = useT();
  const f = useFormat();
  const router = useRouter();
  const task = useData((s) => (hit.kind === 'task' ? s.tables.tasks[hit.id] : undefined));
  const color = useData((s) => s.tables.categories[task?.categoryId ?? '']?.color);
  const mood = useData((s) => (hit.kind === 'journal' ? s.tables.reflections[hit.id]?.mood : null));
  const occurrences = useData((s) => s.tables.occurrences);

  const open = () => {
    if (hit.kind === 'journal') router.navigate({ pathname: '/journal', params: { date: hit.date! } });
    else if (hit.kind === 'goal') openSheet({ name: 'goal', goalId: hit.id });
    else if (hit.kind === 'habit') openSheet({ name: 'habit', habitId: hit.id });
    else if (hit.kind === 'routine') openSheet({ name: 'routine', routineId: hit.id, date: todayKey() });
    else if (task) openSheet({ name: 'task', item: itemToOpen(task, todayKey(), occurrences) });
  };
  const when = task?.recurrence
    ? f.recurrence(task.recurrence)
    : hit.kind === 'goal'
      ? t('goal')
      : hit.kind === 'habit' || hit.kind === 'routine'
        ? t(hit.kind === 'habit' ? 'habits' : 'routine')
        : hit.date
          ? f.date(hit.date, 'medium')
          : t('noDate');

  return (
    <Pressable
      accessibilityRole="button"
      onPress={open}
      style={({ hovered }) => [styles.result, { borderBottomColor: c.line }, hovered && { backgroundColor: c.hover }]}>
      <View style={styles.mark}>
        {task ? (
          <Check quiet done={!!task.doneAt} color={cat(color)} size={20} />
        ) : mood ? (
          <MoodIcon mood={mood} size={22} />
        ) : (
          <Icon name={hit.kind === 'task' ? 'today' : hit.kind} size={20} color={c.ink3} />
        )}
      </View>
      <View style={{ flex: 1, gap: 2 }}>
        {!!hit.title && <Marked text={hit.title} words={words} strong />}
        {!!hit.text && <Marked text={hit.text} words={words} />}
      </View>
      <Text variant="small" tone="ink3" tabular>
        {when}
      </Text>
    </Pressable>
  );
}

function Marked({ text, words, strong }: { text: string; words: string[]; strong?: boolean }) {
  const { accent } = useTheme();
  return (
    <Text variant={strong ? 'bodyMedium' : 'small'} tone={strong ? 'ink' : 'ink2'} numberOfLines={2}>
      {highlight(text, words).map((part, i) =>
        part.hit ? (
          <Text key={i} variant={strong ? 'bodyStrong' : 'smallStrong'} style={{ backgroundColor: accent.soft, color: accent.strong }}>
            {part.text}
          </Text>
        ) : (
          part.text
        ),
      )}
    </Text>
  );
}

const styles = StyleSheet.create({
  filters: { flexDirection: 'row', flexWrap: 'wrap', gap: 7, marginTop: 12 },
  result: { flexDirection: 'row', alignItems: 'center', gap: 13, minHeight: 56, paddingVertical: 10, paddingHorizontal: 8, marginHorizontal: -8, borderBottomWidth: 1 },
  mark: { width: 24, alignItems: 'center' },
});
