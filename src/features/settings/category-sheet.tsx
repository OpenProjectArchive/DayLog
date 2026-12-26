import { useState } from 'react';
import { View } from 'react-native';

import { ColorPicker } from '@/components/color-picker';
import { Button } from '@/components/ui/button';
import { Field } from '@/components/ui/controls';
import { Sheet } from '@/components/ui/sheet';
import { Text } from '@/components/ui/text';
import { useT } from '@/i18n';
import { alive, byOrder } from '@/lib/day';
import { addCategory, freshColor, removeCategory } from '@/stores/actions';
import { update, useData } from '@/stores/data';
import { closeSheet, showToast } from '@/stores/ui';
import { type } from '@/theme';

export function CategorySheet({ categoryId }: { categoryId?: string }) {
  const t = useT();
  const table = useData((s) => s.tables.categories);
  const list = alive(table).sort(byOrder);
  const category = categoryId ? table[categoryId] : undefined;
  const [name, setName] = useState(category?.name ?? '');
  const [color, setColor] = useState(category?.color ?? freshColor(list.map((k) => k.color)));
  const heir = list.find((k) => k.id !== categoryId);

  return (
    <Sheet
      title={category ? t('editCategory') : t('newCategory')}
      onClosed={closeSheet}
      footer={(close) => (
        <>
          {category && heir && (
            <Button
              kind="danger"
              label={t('delete')}
              onPress={() => {
                showToast(t('categoryDeleted', { name: heir.name }), removeCategory(category.id, heir.id));
                close();
              }}
            />
          )}
          <View style={{ flex: 1 }} />
          <Button
            label={category ? t('save') : t('add')}
            disabled={!name.trim()}
            style={{ minWidth: 110 }}
            onPress={() => {
              if (category) update('categories', category.id, { name: name.trim(), color });
              else addCategory(name.trim(), color);
              close();
            }}
          />
        </>
      )}>
      {() => (
        <>
          <Field placeholder={t('categoryPlaceholder')} value={name} onChangeText={setName} autoFocus={!category} maxLength={24} inputStyle={[type.heading, { minHeight: 52 }]} />
          <ColorPicker value={color} onChange={setColor} />
          {category && (
            <Text variant="small" tone="ink3">
              {heir ? t('categoryDeleteNote', { name: heir.name }) : t('categoryLast')}
            </Text>
          )}
        </>
      )}
    </Sheet>
  );
}
