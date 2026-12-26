import type { Ref } from 'react';
import Svg, { Circle, G, Path, Rect, Text as SvgText } from 'react-native-svg';

import { fonts } from '@/theme';

import { CARD, type Shape } from './card';

export function ReviewCard({ shapes, width, svgRef, label }: { shapes: Shape[]; width: number; svgRef: Ref<Svg>; label: string }) {
  return (
    <Svg
      ref={svgRef}
      accessible
      accessibilityRole="image"
      accessibilityLabel={label}
      width={width}
      height={(width * CARD.height) / CARD.width}
      viewBox={`0 0 ${CARD.width} ${CARD.height}`}>
      {shapes.map((s, i) =>
        s.kind === 'rect' ? (
          <Rect key={i} x={s.x} y={s.y} width={s.w} height={s.h} rx={s.r} fill={s.fill} />
        ) : s.kind === 'circle' ? (
          <Circle key={i} cx={s.x} cy={s.y} r={s.r} fill={s.fill ?? 'none'} stroke={s.stroke} strokeWidth={s.weight} />
        ) : s.kind === 'path' ? (
          <G key={i} transform={`translate(${s.x} ${s.y}) scale(${s.scale})`}>
            <Path d={s.d} fill="none" stroke={s.stroke} strokeWidth={s.weight} strokeLinecap="round" strokeLinejoin="round" />
          </G>
        ) : (
          <SvgText key={i} x={s.x} y={s.y} fontFamily={fonts[s.font]} fontSize={s.size} fill={s.fill} textAnchor={s.anchor ?? 'start'} letterSpacing={s.spacing}>
            {s.text}
          </SvgText>
        ),
      )}
    </Svg>
  );
}
