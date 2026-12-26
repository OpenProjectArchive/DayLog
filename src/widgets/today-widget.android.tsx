import { Box, Column, LazyColumn, Row, Spacer, Text } from '@expo/ui/jetpack-compose';
import {
  background,
  clickable,
  cornerRadius,
  fillMaxSize,
  fillMaxWidth,
  height,
  openURL,
  padding,
  size,
  width,
} from '@expo/ui/jetpack-compose/modifiers';
import { createWidget, type WidgetEnvironment } from 'expo-widgets';

import type { WidgetProps } from '@/lib/widget';

/**
 * Android. A widget row holds ten children at most, so the bars come in two halves. The function is
 * copied out of the app and runs on its own: everything it needs is inside it or in its props.
 */
const TodayWidget = (props: WidgetProps, environment: WidgetEnvironment) => {
  'widget';
  const scheme = environment.colorScheme === 'dark' ? 'dark' : 'light';
  const c = props.colors?.[scheme];
  const now = new Date();
  const two = (n: number) => String(n).padStart(2, '0');
  const today = `${now.getFullYear()}-${two(now.getMonth() + 1)}-${two(now.getDate())}`;
  // Android draws this once a while, not at midnight, so the next days are already here.
  const day = props.days.find((d) => d.date === today);
  const back = scheme === 'dark' ? '#181B26' : '#FFFFFF';
  if (!day || !c) {
    return (
      <Box contentAlignment="center" modifiers={[fillMaxSize(), background(back), cornerRadius(22), openURL('daylog:///')]}>
        <Text color={scheme === 'dark' ? '#ECEEF6' : '#202333'} style={{ fontSize: 20, fontWeight: 'bold' }}>
          daylog.
        </Text>
      </Box>
    );
  }

  const isDone = (item: (typeof day.items)[number]) => props.ticks[`${day.date}/${item.key}`] ?? item.done;
  const done = day.items.filter(isDone).length;
  const total = day.items.length;
  const shown = [...day.items.filter((i) => !isDone(i)), ...day.items.filter(isDone)].filter((i) => i.title);
  const count = props.text.count.replace('{done}', String(done)).replace('{total}', String(total));
  // There is no opacity here: planned hours are mixed towards the background instead.
  const mix = (hex: string) => {
    const part = (from: string, i: number) => parseInt(from.slice(i, i + 2), 16);
    return `#${[1, 3, 5].map((i) => Math.round((part(hex, i) + part(c.surface, i)) / 2).toString(16).padStart(2, '0')).join('')}`;
  };

  return (
    <Column modifiers={[fillMaxSize(), background(c.surface), cornerRadius(22), padding(16, 12, 16, 0), openURL('daylog:///')]}>
      <Row verticalAlignment="center" modifiers={[fillMaxWidth()]}>
        <Text color={c.ink} style={{ fontSize: 30, fontWeight: 'bold' }}>
          {day.number}
        </Text>
        <Spacer modifiers={[width(8)]} />
        <Column>
          <Text color={c.ink} maxLines={1} style={{ fontSize: 12, fontWeight: 'bold' }}>
            {day.weekday}
          </Text>
          <Text color={c.ink2} maxLines={1} style={{ fontSize: 11 }}>
            {count}
          </Text>
        </Column>
        <Spacer modifiers={[width(14)]} />
        {[0, 9].map((from) => (
          <Row key={`bars-${from}`} verticalAlignment="bottom" modifiers={[height(18)]}>
            {day.bars.slice(from, from + 9).map((bar, i) => (
              <Box key={`bar-${i}`} modifiers={[width(7)]}>
                <Box
                  modifiers={[
                    size(4, bar.color ? 18 : 6),
                    background(bar.color ? (bar.done ? bar.color[scheme] : mix(bar.color[scheme])) : c.line),
                    cornerRadius(2),
                  ]}
                />
              </Box>
            ))}
          </Row>
        ))}
      </Row>
      <Spacer modifiers={[height(6)]} />
      {total === 0 ? (
        <Text color={c.ink2} style={{ fontSize: 13 }}>
          {props.text.empty}
        </Text>
      ) : (
        <LazyColumn modifiers={[fillMaxSize()]}>
          {shown.map((item) => (
            <Row
              key={item.key}
              verticalAlignment="center"
              modifiers={[
                fillMaxWidth(),
                padding(0, 6, 0, 6),
                // Named after the task: by position, a second quick tap could reach the row that moved up.
                {
                  ...clickable(() => ({ ticks: { ...props.ticks, [`${day.date}/${item.key}`]: !isDone(item) } }) as never),
                  target: item.key,
                },
              ]}>
              <Box contentAlignment="center" modifiers={[size(18, 18), background(isDone(item) ? c.accent : item.color[scheme]), cornerRadius(6)]}>
                {isDone(item) ? (
                  <Text color={c.surface} style={{ fontSize: 11, fontWeight: 'bold' }}>
                    ✓
                  </Text>
                ) : (
                  <Box modifiers={[size(14, 14), background(c.surface), cornerRadius(4)]} />
                )}
              </Box>
              <Spacer modifiers={[width(9)]} />
              <Text color={isDone(item) ? c.ink2 : c.ink} maxLines={1} style={{ fontSize: 14 }}>
                {item.time ? `${item.title}  ${item.time}` : item.title}
              </Text>
            </Row>
          ))}
        </LazyColumn>
      )}
    </Column>
  );
};

export default createWidget<WidgetProps>('Today', TodayWidget as never, { days: [], ticks: {} } as never);
