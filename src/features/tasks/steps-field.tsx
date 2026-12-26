import { useState } from 'react';
import { StyleSheet, TextInput, View } from 'react-native';

import { IconButton } from '@/components/ui/button';
import { Icon } from '@/components/ui/icon';
import { ReorderList } from '@/components/ui/reorder-list';
import { Text } from '@/components/ui/text';
import { useT } from '@/i18n';
import { newId } from '@/lib/id';
import { keepFocus } from '@/lib/pointer';
import { type, useTheme } from '@/theme';
import type { Step } from '@/types';

/** Splits a task into a short list. Enter adds a step and stays for the next one. */
export function StepsField({ steps, onChange }: { steps: Step[]; onChange: (steps: Step[]) => void }) {
  const { c, accent } = useTheme();
  const t = useT();
  const [title, setTitle] = useState('');

  const add = () => {
    if (title.trim()) onChange([...steps, { id: newId(), title: title.trim() }]);
    setTitle('');
  };

  return (
    <View style={{ gap: 4 }}>
      <Text variant="smallStrong" tone="ink2">
        {t('steps')}
      </Text>
      <ReorderList
        items={steps}
        rowHeight={44}
        nameOf={(s) => s.title}
        onReorder={(ids) => onChange(ids.map((id) => steps.find((s) => s.id === id)!))}>
        {(step) => (
          <View style={styles.row}>
            <View style={[styles.mark, { borderColor: c.lineStrong }]} />
            <TextInput
              accessibilityLabel={t('stepName')}
              value={step.title}
              onChangeText={(text) => onChange(steps.map((s) => (s.id === step.id ? { ...s, title: text } : s)))}
              onBlur={() => {
                if (!step.title.trim()) onChange(steps.filter((s) => s.id !== step.id));
              }}
              selectionColor={accent.mark}
              style={[type.body, styles.input, { color: c.ink }]}
            />
            <IconButton
              name="close"
              size={15}
              color={c.ink3}
              label={`${step.title}, ${t('remove')}`}
              onPress={() => onChange(steps.filter((s) => s.id !== step.id))}
            />
          </View>
        )}
      </ReorderList>
      <View style={[styles.row, { minHeight: 44, flex: 0 }]}>
        <Icon name="plus" size={16} color={c.ink3} weight={2} />
        <TextInput
          accessibilityLabel={t('addStep')}
          placeholder={t('stepPlaceholder')}
          placeholderTextColor={c.ink3}
          value={title}
          onChangeText={setTitle}
          {...keepFocus}
          returnKeyType="done"
          onSubmitEditing={add}
          onBlur={add}
          selectionColor={accent.mark}
          style={[type.body, styles.input, { color: c.ink }]}
        />
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  row: { flex: 1, flexDirection: 'row', alignItems: 'center', gap: 12 },
  mark: { width: 16, height: 16, borderRadius: 5, borderWidth: 1.5 },
  input: { flex: 1, minWidth: 0, paddingVertical: 9, outlineWidth: 0 },
});
