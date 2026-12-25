import { useState } from 'react';
import { StyleSheet, TextInput, View } from 'react-native';

import { IconButton } from '@/components/ui/button';
import { haptic } from '@/hooks/haptics';
import { useT } from '@/i18n';
import { clamp, clock } from '@/lib/date';
import { fonts, radius, useTheme } from '@/theme';
import type { Minutes } from '@/types';

/** Accepts 9, 930, 15:30, 3pm or 오후 3시. */
export function readTime(text: string): Minutes | null {
  const m = /^\s*(오전|오후)?\s*(\d{1,2})(?:\s*[:시.]?\s*(\d{2}))?\s*(?:분|시)?\s*(am|pm)?\s*$/i.exec(text);
  if (!m) return null;
  let hour = Number(m[2]);
  const minute = Number(m[3] ?? 0);
  const pm = m[1] === '오후' || m[4]?.toLowerCase() === 'pm';
  const am = m[1] === '오전' || m[4]?.toLowerCase() === 'am';
  if (pm && hour < 12) hour += 12;
  if (am && hour === 12) hour = 0;
  return hour > 23 || minute > 59 ? null : hour * 60 + minute;
}

export function TimeField({
  value,
  onChange,
  label,
  step = 15,
  max = 1425,
}: {
  value: Minutes;
  onChange: (value: Minutes) => void;
  label: string;
  step?: number;
  max?: Minutes;
}) {
  const { c, accent } = useTheme();
  const t = useT();
  const [text, setText] = useState<string | null>(null);
  const shown = value === 1440 ? '24:00' : clock(value);
  const set = (next: number) => {
    haptic.tick();
    onChange(clamp(next, 0, max));
  };
  const commit = () => {
    if (text !== null) {
      const parsed = /^\s*24(:?00)?\s*$/.test(text) && max >= 1440 ? 1440 : readTime(text);
      if (parsed !== null) onChange(clamp(parsed, 0, max));
    }
    setText(null);
  };
  return (
    <View style={[styles.field, { borderColor: c.line }]}>
      <IconButton name="left" size={16} label={t('earlier')} onPress={() => set(value - step)} />
      <TextInput
        accessibilityLabel={label}
        value={text ?? shown}
        onChangeText={setText}
        onFocus={() => setText(shown)}
        onBlur={commit}
        onSubmitEditing={commit}
        selectTextOnFocus
        maxLength={9}
        selectionColor={accent.mark}
        style={[styles.input, { color: c.ink }]}
      />
      <IconButton name="right" size={16} label={t('later')} onPress={() => set(value + step)} />
    </View>
  );
}

const styles = StyleSheet.create({
  field: { flexDirection: 'row', alignItems: 'center', borderWidth: 1, borderRadius: radius.md, height: 46, paddingHorizontal: 4, alignSelf: 'flex-start' },
  input: { width: 76, textAlign: 'center', fontFamily: fonts.semibold, fontSize: 16, fontVariant: ['tabular-nums'], outlineWidth: 0, padding: 0 },
});
