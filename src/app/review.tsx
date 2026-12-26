import { useMemo, useRef, useState } from 'react';
import { StyleSheet, View } from 'react-native';
import type Svg from 'react-native-svg';

import { Screen, Section } from '@/components/screen';
import { Button, IconButton } from '@/components/ui/button';
import { Empty, Segmented } from '@/components/ui/controls';
import { Icon } from '@/components/ui/icon';
import { Text } from '@/components/ui/text';
import { moodIcons, useMoodColor } from '@/features/journal/mood';
import { drawCard } from '@/features/review/card';
import { EffortSection } from '@/features/review/effort-section';
import { ReviewCard } from '@/features/review/review-card';
import { useNow } from '@/hooks/use-now';
import { useFormat, useT } from '@/i18n';
import { addDays } from '@/lib/date';
import { buildReview, type Span } from '@/lib/review';
import { saveCard } from '@/services/card';
import { useData } from '@/stores/data';
import { useSettings } from '@/stores/settings';
import { showToast } from '@/stores/ui';
import { radius, useLayout, useTheme } from '@/theme';

export default function ReviewScreen() {
  const theme = useTheme();
  const { c, accent } = theme;
  const t = useT();
  const f = useFormat();
  const { isPhone, width: screen } = useLayout();
  const { today } = useNow();
  const tables = useData((s) => s.tables);
  const weekStart = useSettings((s) => s.weekStart);
  const [span, setSpan] = useState<Span>('week');
  const [date, setDate] = useState(today);
  const [busy, setBusy] = useState(false);
  const svg = useRef<Svg>(null);
  const moodColor = useMoodColor();

  const review = useMemo(() => buildReview(tables, span, date, weekStart, today), [tables, span, date, weekStart, today]);
  const shapes = drawCard({ review, span, theme, t, f, moodIcon: moodIcons, moodColor });
  const period = span === 'week' ? f.span(review.from, review.to) : f.month(review.from);
  const empty = !review.total && !review.focusMinutes && !review.mood && !review.habits;
  const width = isPhone ? Math.min(screen - 40, 440) : 380;

  const save = async () => {
    setBusy(true);
    try {
      const how = await saveCard(svg, shapes, { width: 1080, height: 1440 }, `daylog-${span}-${review.from}.png`);
      if (how === 'saved') showToast(t('imageSaved'));
    } catch {
      showToast(t('imageFailed'));
    } finally {
      setBusy(false);
    }
  };

  return (
    <Screen
      title={t('review')}
      actions={
        <Segmented
          label={t('period')}
          value={span}
          onChange={setSpan}
          options={[
            { value: 'week', label: t('week') },
            { value: 'month', label: t('month') },
          ]}
          style={{ width: 140 }}
        />
      }>
      <View style={styles.period}>
        <IconButton name="left" label={t('previous')} onPress={() => setDate(addDays(review.from, -1))} style={{ marginLeft: -8 }} />
        <Text variant="heading" tabular aria-live="polite">
          {period}
        </Text>
        {review.to < today && <IconButton name="right" label={t('next')} onPress={() => setDate(addDays(review.to, 1))} />}
      </View>

      {empty ? (
        <Empty title={t('reviewEmpty')} />
      ) : (
        <View style={!isPhone && { flexDirection: 'row', gap: 48, flexWrap: 'wrap' }}>
          <View style={{ width, gap: 12 }}>
            <View style={[styles.card, { borderColor: c.line }]}>
              <ReviewCard
                svgRef={svg}
                shapes={shapes}
                width={width - 2}
                label={`${period}. ${t('doneOf', { done: review.done, total: review.total })}. ${t('focusTime')} ${f.duration(review.focusMinutes)}`}
              />
            </View>
            <Button icon="download" busy={busy} label={t('saveImage')} onPress={() => void save()} />
            <Text variant="small" tone="ink3">
              {t('imageNote')}
            </Text>
          </View>
          <View style={{ flex: isPhone ? undefined : 1, minWidth: isPhone ? undefined : 280 }}>
            {review.good.length > 0 && (
              <Section title={t('goodThings')} style={!isPhone && { marginTop: 0 }}>
                {review.good.slice(-10).map((g) => (
                  <View key={g.date} style={[styles.good, { borderTopColor: c.line }]}>
                    <Text variant="small" tone="ink3" tabular style={{ width: 74 }}>
                      {f.date(g.date, 'short')}
                    </Text>
                    <Text variant="body" style={{ flex: 1 }}>
                      {g.text}
                    </Text>
                  </View>
                ))}
              </Section>
            )}
            {review.steps.length > 0 && (
              <Section title={t('stepsFinished')}>
                {review.steps.map((s) => (
                  <View key={s.id} style={styles.step}>
                    <Icon name="check" size={16} color={accent.mark} weight={2.2} />
                    <Text variant="body" style={{ flex: 1 }}>
                      {s.title}
                    </Text>
                    <Text variant="small" tone="ink3" numberOfLines={1} style={{ maxWidth: 140 }}>
                      {s.goal}
                    </Text>
                  </View>
                ))}
              </Section>
            )}
            <EffortSection quiet from={review.from} to={review.to} />
          </View>
        </View>
      )}
    </Screen>
  );
}

const styles = StyleSheet.create({
  period: { flexDirection: 'row', alignItems: 'center', gap: 6, marginBottom: 16, minHeight: 38 },
  card: { borderWidth: 1, borderRadius: radius.lg, overflow: 'hidden' },
  good: { flexDirection: 'row', gap: 12, borderTopWidth: 1, paddingVertical: 12 },
  step: { flexDirection: 'row', alignItems: 'center', gap: 10, minHeight: 38 },
});
