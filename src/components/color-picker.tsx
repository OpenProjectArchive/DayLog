import { View } from 'react-native';

import { useT } from '@/i18n';
import { categoryColors, useTheme, type CategoryColor } from '@/theme';

import { Icon } from './ui/icon';
import { Pressable } from './ui/pressable';

export function ColorPicker({ value, onChange }: { value: CategoryColor; onChange: (color: CategoryColor) => void }) {
  const { cat, scheme } = useTheme();
  const t = useT();
  return (
    <View role="radiogroup" aria-label={t('color')} style={{ flexDirection: 'row', gap: 8 }}>
      {categoryColors.map((color) => (
        <Pressable
          key={color}
          accessibilityRole="radio"
          accessibilityLabel={t(`color_${color}`)}
          accessibilityState={{ checked: value === color }}
          aria-checked={value === color}
          onPress={() => onChange(color)}
          hitSlop={4}
          style={{ flex: 1, maxWidth: 36, aspectRatio: 1, borderRadius: 12, backgroundColor: cat(color), alignItems: 'center', justifyContent: 'center' }}>
          {value === color && <Icon name="check" size={18} weight={2.6} color={scheme === 'dark' ? '#11131B' : '#FFFFFF'} />}
        </Pressable>
      ))}
    </View>
  );
}
