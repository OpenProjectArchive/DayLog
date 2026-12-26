import { Button, HStack, Image, RoundedRectangle, Spacer, Text, VStack } from '@expo/ui/swift-ui';
import {
  accessibilityLabel,
  buttonStyle,
  containerBackground,
  font,
  foregroundStyle,
  frame,
  lineLimit,
  monospacedDigit,
  opacity,
  widgetURL,
} from '@expo/ui/swift-ui/modifiers';
import { createWidget, type WidgetEnvironment } from 'expo-widgets';

import type { WidgetProps } from '@/lib/widget';

/**
 * iPhone and iPad. The function is copied out of the app and runs on its own, so everything it
 * needs is inside it or in its props.
 */
const TodayWidget = (props: WidgetProps, environment: WidgetEnvironment) => {
  'widget';
  const scheme = environment.colorScheme === 'dark' ? 'dark' : 'light';
  const c = props.colors?.[scheme];
  const day = props.days[0];
  const background = containerBackground(scheme === 'dark' ? '#181B26' : '#FFFFFF', 'widget');
  if (!day || !c) {
    return (
      <VStack modifiers={[background, widgetURL('daylog:///')]}>
        <Text modifiers={[font({ size: 20, weight: 'bold' }), foregroundStyle(scheme === 'dark' ? '#ECEEF6' : '#202333')]}>daylog.</Text>
      </VStack>
    );
  }

  const small = environment.widgetFamily === 'systemSmall';
  const rows = environment.widgetFamily === 'systemLarge' ? 9 : small ? 2 : 3;
  const isDone = (item: (typeof day.items)[number]) => props.ticks[`${day.date}/${item.key}`] ?? item.done;
  const done = day.items.filter(isDone).length;
  const total = day.items.length;
  const shown = [...day.items.filter((i) => !isDone(i)), ...day.items.filter(isDone)].filter((i) => i.title).slice(0, rows);
  // The small one has no room for a sentence.
  const count = small ? `${done}/${total}` : props.text.count.replace('{done}', String(done)).replace('{total}', String(total));

  const strip = (
    <HStack spacing={2.5} alignment="bottom" modifiers={[frame({ height: 18, alignment: 'bottom' })]}>
      {day.bars.map((bar, i) => (
        <RoundedRectangle
          key={`bar-${i}`}
          cornerRadius={2}
          modifiers={[
            foregroundStyle(bar.color ? bar.color[scheme] : c.line),
            opacity(bar.color && !bar.done ? 0.5 : 1),
            frame({ width: 4, height: bar.color ? 18 : 6 }),
          ]}
        />
      ))}
    </HStack>
  );

  return (
    <VStack alignment="leading" spacing={8} modifiers={[background, widgetURL('daylog:///')]}>
      <HStack spacing={8}>
        <Text modifiers={[font({ size: 32, weight: 'bold' }), monospacedDigit(), foregroundStyle(c.ink)]}>{day.number}</Text>
        <VStack alignment="leading" spacing={1}>
          <Text modifiers={[font({ size: 12, weight: 'semibold' }), foregroundStyle(c.ink), lineLimit(1)]}>{day.weekday}</Text>
          <Text modifiers={[font({ size: 11 }), foregroundStyle(c.ink2), lineLimit(1)]}>{count}</Text>
        </VStack>
        <Spacer />
        {small ? null : strip}
      </HStack>
      {small ? strip : null}
      {shown.map((item) => (
        <Button
          key={item.key}
          target={item.key}
          onPress={() => ({ ticks: { ...props.ticks, [`${day.date}/${item.key}`]: !isDone(item) } })}
          modifiers={[buttonStyle('plain'), accessibilityLabel(`${item.title}, ${isDone(item) ? props.text.done : props.text.open}`)]}>
          <HStack spacing={7}>
            <Image systemName={isDone(item) ? 'checkmark.square.fill' : 'square'} size={16} color={isDone(item) ? c.accent : item.color[scheme]} />
            <Text modifiers={[font({ size: 13, weight: 'medium' }), foregroundStyle(isDone(item) ? c.ink2 : c.ink), lineLimit(1)]}>
              {item.title}
            </Text>
            <Spacer />
            {small ? null : <Text modifiers={[font({ size: 11 }), monospacedDigit(), foregroundStyle(c.ink2)]}>{item.time}</Text>}
          </HStack>
        </Button>
      ))}
      {total === 0 ? <Text modifiers={[font({ size: 13 }), foregroundStyle(c.ink2)]}>{props.text.empty}</Text> : null}
      <Spacer />
    </VStack>
  );
};

export default createWidget<WidgetProps>('Today', TodayWidget as never, { days: [], ticks: {} } as never);
