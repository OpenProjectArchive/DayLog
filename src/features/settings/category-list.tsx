import { StyleSheet, View } from 'react-native';

import { Button } from '@/components/ui/button';
import { Pressable } from '@/components/ui/pressable';
import { ReorderList } from '@/components/ui/reorder-list';
import { Sheet } from '@/components/ui/sheet';
import { Text } from '@/components/ui/text';
import { useT } from '@/i18n';
import { alive, byOrder } from '@/lib/day';
import { reorder, useData } from '@/stores/data';
import { closeSheet, openSheet } from '@/stores/ui';
import { useTheme } from '@/theme';

/** Every category in its own order. Tap to edit, drag the grip to move. */
export function CategoryList() {
  const { c, cat } = useTheme();
  const t = useT();
  const table = useData((s) => s.tables.categories);
  const tasks = useData((s) => s.tables.tasks);
  const list = alive(table).sort(byOrder);
  const counts = alive(tasks).reduce<Record<string, number>>((acc, task) => {
    acc[task.categoryId] = (acc[task.categoryId] ?? 0) + 1;
    return acc;
  }, {});
  return (
    <ReorderList items={list} rowHeight={52} nameOf={(k) => k.name} onReorder={(ids) => reorder('categories', ids)}>
      {(k) => (
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={`${k.name}, ${t('edit')}`}
          onPress={() => openSheet({ name: 'category', categoryId: k.id })}
          style={({ hovered }) => [styles.row, hovered && { backgroundColor: c.hover }]}>
          <View style={[styles.mark, { backgroundColor: cat(k.color) }]} />
          <Text variant="bodyMedium" numberOfLines={1} style={{ flex: 1 }}>
            {k.name}
          </Text>
          <Text variant="small" tone="ink3" tabular>
            {t('itemCount', { count: counts[k.id] ?? 0 })}
          </Text>
        </Pressable>
      )}
    </ReorderList>
  );
}

export function CategoriesSheet() {
  const t = useT();
  return (
    <Sheet
      title={t('arrangeCategories')}
      onClosed={closeSheet}
      footer={(close) => (
        <>
          <Button kind="plain" icon="plus" label={t('addCategory')} onPress={() => openSheet({ name: 'category' })} />
          <View style={{ flex: 1 }} />
          <Button label={t('done')} onPress={close} style={{ minWidth: 110 }} />
        </>
      )}>
      {() => (
        <View style={{ gap: 12 }}>
          <Text variant="small" tone="ink3">
            {t('arrangeHint')}
          </Text>
          <CategoryList />
        </View>
      )}
    </Sheet>
  );
}

const styles = StyleSheet.create({
  row: { flex: 1, flexDirection: 'row', alignItems: 'center', gap: 14, paddingHorizontal: 8, borderRadius: 8 },
  mark: { width: 12, height: 12, borderRadius: 4 },
});
