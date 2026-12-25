import { useState } from 'react';
import { StyleSheet, View } from 'react-native';

import { useTheme, withAlpha } from '@/theme';

import { Pressable } from './ui/pressable';
import { Text } from './ui/text';

export type Bar = { key: string; label: string; value: number; /** Read out and shown on hover. */ detail: string };

/** One series of columns: rounded tops, one baseline, a label only on the peak and the hovered bar. */
export function Bars({ data, color, height = 150, format }: { data: Bar[]; color: string; height?: number; format: (n: number) => string }) {
  const { c } = useTheme();
  const [active, setActive] = useState<string | null>(null);
  const max = Math.max(1, ...data.map((d) => d.value));
  const peak = data.reduce((best, d) => (d.value > best.value ? d : best), data[0]!);
  const every = Math.ceil(data.length / 7);
  const current = data.find((d) => d.key === active);

  return (
    <View>
      <Text variant="small" tone={current ? 'ink2' : 'ink3'} tabular style={{ marginBottom: 8, minHeight: 18 }} aria-live="polite">
        {current?.detail ?? ' '}
      </Text>
      <View style={{ height, flexDirection: 'row', borderBottomWidth: 1, borderBottomColor: c.lineStrong }}>
        {data.map((d) => {
          const h = (d.value / max) * (height - 22);
          return (
            <Pressable
              key={d.key}
              accessibilityRole="image"
              accessibilityLabel={d.detail}
              onHoverIn={() => setActive(d.key)}
              onHoverOut={() => setActive(null)}
              onPress={() => setActive(active === d.key ? null : d.key)}
              style={styles.slot}>
              {d === peak && d.value > 0 && !active && (
                <Text variant="micro" tone="ink2" tabular style={styles.value}>
                  {format(d.value)}
                </Text>
              )}
              <View
                style={[
                  styles.bar,
                  { height: d.value > 0 ? Math.max(3, h) : 0, backgroundColor: active && active !== d.key ? withAlpha(color, 0.4) : color },
                ]}
              />
            </Pressable>
          );
        })}
      </View>
      <View style={{ flexDirection: 'row', marginTop: 6 }}>
        {data.map((d, i) => (
          <View key={d.key} style={{ flex: 1, alignItems: 'center' }}>
            {(data.length - 1 - i) % every === 0 && (
              <Text variant="micro" tone="ink3" tabular style={{ width: 44, textAlign: 'center' }}>
                {d.label}
              </Text>
            )}
          </View>
        ))}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  slot: { flex: 1, height: '100%', alignItems: 'center', justifyContent: 'flex-end', paddingHorizontal: 1 },
  bar: { width: '64%', maxWidth: 22, borderTopLeftRadius: 4, borderTopRightRadius: 4 },
  value: { width: 72, textAlign: 'center', marginBottom: 4 },
});
