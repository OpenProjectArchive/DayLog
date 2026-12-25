import { View } from 'react-native';

import { fonts, useTheme, withAlpha, type CategoryColor } from '@/theme';

import { Text } from './ui/text';

export function Avatar({ name, color, size = 40 }: { name: string; color: CategoryColor; size?: number }) {
  const { cat, c } = useTheme();
  const initial = [...name.trim()][0]?.toUpperCase() ?? '·';
  return (
    <View
      style={{
        width: size,
        height: size,
        borderRadius: size * 0.36,
        backgroundColor: withAlpha(cat(color), 0.2),
        alignItems: 'center',
        justifyContent: 'center',
      }}>
      <Text style={{ fontFamily: fonts.semibold, fontSize: size * 0.42, lineHeight: size * 0.56, color: c.ink }}>
        {initial}
      </Text>
    </View>
  );
}
