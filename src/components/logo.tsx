import { View } from 'react-native';
import Svg, { Circle, Rect } from 'react-native-svg';

import { fonts, useTheme } from '@/theme';

import { Text } from './ui/text';

/** Four bars of a day and the dot that marks now. */
export function LogoMark({ size = 24 }: { size?: number }) {
  const { c, accent } = useTheme();
  return (
    <Svg width={size} height={size} viewBox="0 0 24 24">
      <Rect x={2.5} y={11} width={3} height={8.5} rx={1.5} fill={c.sky} />
      <Rect x={7.8} y={4.5} width={3} height={15} rx={1.5} fill={accent.mark} />
      <Rect x={13.1} y={8} width={3} height={11.5} rx={1.5} fill={accent.mark} />
      <Circle cx={19.9} cy={17.9} r={1.9} fill={c.ink} />
    </Svg>
  );
}

export function Logo({ size = 21 }: { size?: number }) {
  const { accent } = useTheme();
  return (
    <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }} accessibilityRole="header" accessibilityLabel="Daylog">
      <LogoMark size={size * 1.15} />
      <Text style={{ fontFamily: fonts.bold, fontSize: size, lineHeight: size * 1.3, letterSpacing: -size * 0.045 }}>
        daylog<Text style={{ fontFamily: fonts.bold, fontSize: size, color: accent.mark }}>.</Text>
      </Text>
    </View>
  );
}
