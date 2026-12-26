import { useState } from 'react';
import { StyleSheet, TextInput, View } from 'react-native';
import Animated, { LinearTransition } from 'react-native-reanimated';

import { IconButton } from '@/components/ui/button';
import { Icon } from '@/components/ui/icon';
import { Pressable } from '@/components/ui/pressable';
import { Text } from '@/components/ui/text';
import { useT } from '@/i18n';
import { keepFocus } from '@/lib/pointer';
import { addTask } from '@/stores/actions';
import { openSheet } from '@/stores/ui';
import { type, useLayout, useTheme } from '@/theme';
import type { Category, DateKey, DayItem } from '@/types';

import { TaskRow } from './task-row';

/** A category and its tasks. The plus opens a line right in the list; Enter adds and keeps going. */
export function CategoryGroup({ category, items, date }: { category: Category; items: DayItem[]; date: DateKey }) {
  const { c, cat, accent } = useTheme();
  const t = useT();
  const { isPhone } = useLayout();
  const [adding, setAdding] = useState(false);
  const [title, setTitle] = useState('');
  const done = items.filter((i) => i.done).length;

  const submit = () => {
    if (title.trim()) addTask({ title: title.trim(), categoryId: category.id, date });
    setTitle('');
  };

  return (
    <Animated.View layout={LinearTransition.duration(200)} style={{ marginTop: 14 }}>
      <View style={styles.header}>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={t('addTo', { name: category.name })}
          onPress={() => setAdding(true)}
          style={({ hovered, pressed }) => [styles.title, (hovered || pressed) && { backgroundColor: c.hover }]}>
          <View style={[styles.mark, { backgroundColor: cat(category.color) }]} />
          <Text variant="smallStrong" tone="ink2">
            {category.name}
          </Text>
          <Icon name="plus" size={15} color={c.ink3} weight={2} />
        </Pressable>
        <View style={styles.end}>
          {items.length > 0 && (
            <Text variant="small" tone="ink3" tabular accessibilityLabel={t('doneOf', { done, total: items.length })}>
              {done}/{items.length}
            </Text>
          )}
          <IconButton
            name="more"
            size={18}
            color={c.ink3}
            label={`${category.name}, ${t('editCategory')}`}
            onPress={() => openSheet({ name: 'category', categoryId: category.id })}
          />
        </View>
      </View>
      {items.map((item) => (
        <TaskRow key={item.key} item={item} wide={!isPhone} />
      ))}
      {adding && (
        <View style={styles.adding}>
          <View style={[styles.box, { borderColor: cat(category.color) }]} />
          <TextInput
            autoFocus
            accessibilityLabel={t('addTo', { name: category.name })}
            value={title}
            onChangeText={setTitle}
            placeholder={t('taskPlaceholder')}
            placeholderTextColor={c.ink3}
            selectionColor={accent.mark}
            {...keepFocus}
            returnKeyType="done"
            onSubmitEditing={() => (title.trim() ? submit() : setAdding(false))}
            onBlur={() => {
              submit();
              setAdding(false);
            }}
            style={[type.bodyMedium, styles.input, { color: c.ink }]}
          />
        </View>
      )}
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  header: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  title: { flexDirection: 'row', alignItems: 'center', gap: 8, height: 34, paddingHorizontal: 10, marginLeft: -10, borderRadius: 8 },
  end: { flexDirection: 'row', alignItems: 'center', gap: 2, marginRight: -8 },
  mark: { width: 10, height: 10, borderRadius: 3.5, marginHorizontal: 6 },
  adding: { flexDirection: 'row', alignItems: 'center', gap: 12, minHeight: 46 },
  box: { width: 22, height: 22, borderRadius: 7, borderWidth: 1.6, borderStyle: 'dashed', opacity: 0.7 },
  input: { flex: 1, paddingVertical: 10, outlineWidth: 0 },
});
