import { useState } from 'react';
import { StyleSheet, TextInput } from 'react-native';

import { Chip } from '@/components/ui/controls';
import { useT } from '@/i18n';
import { type, useTheme } from '@/theme';

/** The last chip in a row of categories. It turns into a field; Enter or leaving it hands over the name. */
export function NewCategory({ onAdd }: { onAdd: (name: string) => void }) {
  const { c, accent } = useTheme();
  const t = useT();
  const [open, setOpen] = useState(false);
  const [name, setName] = useState('');

  if (!open) return <Chip icon="plus" label={t('addOwn')} onPress={() => setOpen(true)} />;

  const finish = () => {
    if (name.trim()) onAdd(name.trim());
    setName('');
    setOpen(false);
  };
  return (
    <TextInput
      autoFocus
      accessibilityLabel={t('newCategory')}
      value={name}
      onChangeText={setName}
      placeholder={t('categoryPlaceholder')}
      placeholderTextColor={c.ink3}
      selectionColor={accent.mark}
      maxLength={24}
      returnKeyType="done"
      onSubmitEditing={finish}
      onBlur={finish}
      style={[type.small, styles.field, { color: c.ink, borderColor: accent.mark }]}
    />
  );
}

const styles = StyleSheet.create({
  field: { width: 150, height: 34, borderRadius: 8, borderWidth: 1, paddingHorizontal: 10, paddingVertical: 0, outlineWidth: 0 },
});
