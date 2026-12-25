import Svg, { Circle, Path } from 'react-native-svg';

import { useTheme } from '@/theme';

type Glyph = { d?: string[]; dots?: [number, number, number][]; rings?: [number, number, number][] };

/** Drawn on a 24 px grid with one 1.6 px stroke. A solid dot stands for "now", as in the logo. */
const glyphs = {
  today: { d: ['M4 7.5h16', 'M4 12h9', 'M4 16.5h6'], dots: [[18, 15.5, 2]] },
  calendar: { d: ['M4.5 7.5a2 2 0 0 1 2-2h11a2 2 0 0 1 2 2v10a2 2 0 0 1-2 2h-11a2 2 0 0 1-2-2z', 'M4.5 10h15', 'M8.5 3.5v3.5', 'M15.5 3.5v3.5'], dots: [[15.5, 14.8, 1.4]] },
  goal: { d: ['M6 20.5v-16', 'M6 5.2c2.2-1.2 4.4-1.2 6.4-.2s4 1 6.1.1v8.2c-2.1.9-4.1.9-6.1-.1s-4.2-1-6.4.2'] },
  habit: { d: ['M4.5 4.5h4v4h-4z', 'M4.5 15.5h4v4h-4z', 'M15.5 4.5h4v4h-4z', 'M10 12h4', 'M12 10v4'], dots: [[17.5, 17.5, 2.4]] },
  focus: { d: ['M12 8.5v4.7l2.8 1.8', 'M9.5 2.8h5'], rings: [[12, 13.2, 7.4]] },
  journal: { d: ['M6.5 3.8h9a2.5 2.5 0 0 1 2.5 2.5v13.9h-10a2.5 2.5 0 0 1-2.5-2.5v-12.9a1 1 0 0 1 1-1z', 'M5.5 17.7a2.5 2.5 0 0 1 2.5-2.5h10', 'M9 7.7h5.5'] },
  insights: { d: ['M5 19.5v-5', 'M9.7 19.5v-10', 'M14.3 19.5v-7', 'M19 19.5v-9.5'], dots: [[19, 5.5, 1.7]] },
  friends: { d: ['M3 19.5c.4-3.5 2.7-5.5 6-5.5s5.6 2 6 5.5', 'M15.8 4.9a3.3 3.3 0 0 1 0 6.2', 'M17.7 14.5c2 .7 3.1 2.5 3.3 5'], rings: [[9, 8, 3.3]] },
  planner: { d: ['M4 6h7', 'M4 12h4.5', 'M4 18h7', 'M13.5 12h6.5', 'M17 8.8l3.2 3.2-3.2 3.2'] },
  settings: { d: ['M4 7.5h8.5', 'M17.5 7.5h2.5', 'M4 16.5h2.5', 'M11.5 16.5h8.5'], rings: [[15, 7.5, 2.5], [9, 16.5, 2.5]] },
  user: { d: ['M5 20c.5-3.8 3.1-6 7-6s6.5 2.2 7 6'], rings: [[12, 8, 3.7]] },
  plus: { d: ['M12 5.5v13', 'M5.5 12h13'] },
  check: { d: ['M5.5 12.5l4.3 4.3 8.7-9.3'] },
  close: { d: ['M6.5 6.5l11 11', 'M17.5 6.5l-11 11'] },
  left: { d: ['M14.5 5.5l-6.5 6.5 6.5 6.5'] },
  right: { d: ['M9.5 5.5l6.5 6.5-6.5 6.5'] },
  down: { d: ['M5.5 9.5l6.5 6.5 6.5-6.5'] },
  more: { dots: [[5.5, 12, 1.5], [12, 12, 1.5], [18.5, 12, 1.5]] },
  clock: { d: ['M12 7.5v4.8l3 1.9'], rings: [[12, 12, 8.2]] },
  repeat: { d: ['M4.5 11.5v-1a4 4 0 0 1 4-4h11', 'M16.5 3.5l3 3-3 3', 'M19.5 12.5v1a4 4 0 0 1-4 4h-11', 'M7.5 20.5l-3-3 3-3'] },
  bell: { d: ['M6.5 16.5v-6a5.5 5.5 0 0 1 11 0v6l1.5 1.5h-14z', 'M10 20.5h4'] },
  trash: { d: ['M4.5 7h15', 'M9.5 7v-2.5h5v2.5', 'M6.5 7l.8 12.5h9.4l.8-12.5'] },
  edit: { d: ['M5 19l.8-3.7 10.2-10.2a1.5 1.5 0 0 1 2.1 0l.8.8a1.5 1.5 0 0 1 0 2.1l-10.2 10.2z', 'M14 7l3 3'] },
  play: { d: ['M8 5.5v13l10.5-6.5z'] },
  pause: { d: ['M8.5 6v12', 'M15.5 6v12'] },
  stop: { d: ['M7 7h10v10h-10z'] },
  up: { d: ['M12 19v-14', 'M6 11l6-6 6 6'] },
  lock: { d: ['M6 11h12v8.5h-12z', 'M8.5 11v-3a3.5 3.5 0 0 1 7 0v3'] },
  cheer: { d: ['M12 20v-8.5', 'M7.5 13.5l-2.5-2.5', 'M16.5 13.5l2.5-2.5', 'M12 4v3', 'M5.5 5.5l1.7 2', 'M18.5 5.5l-1.7 2'] },
  heart: { d: ['M12 19.5c-5-3.2-7.8-6.2-7.8-9.7a4.2 4.2 0 0 1 7.8-2.2 4.2 4.2 0 0 1 7.8 2.2c0 3.5-2.8 6.5-7.8 9.7z'] },
  flame: { d: ['M12 20.5c-3.6 0-6-2.3-6-5.6 0-2.7 1.7-4.2 2.9-6 .4 1.3 1 2 1.9 2.4-.3-3 .7-5.7 3.2-7.8 0 3.2 4 5.2 4 10.7 0 3.9-2.4 6.3-6 6.3z'] },
  sun: { d: ['M12 3.5v2', 'M12 18.5v2', 'M3.5 12h2', 'M18.5 12h2', 'M6 6l1.4 1.4', 'M16.6 16.6l1.4 1.4', 'M6 18l1.4-1.4', 'M16.6 7.4l1.4-1.4'], rings: [[12, 12, 3.6]] },
  moon: { d: ['M19.5 14.2a8 8 0 0 1-9.7-9.7 8 8 0 1 0 9.7 9.7z'] },
  device: { d: ['M4.5 5.5h15v10h-15z', 'M9 19.5h6', 'M12 15.5v4'] },
  download: { d: ['M12 4.5v10', 'M7.5 10.5l4.5 4.5 4.5-4.5', 'M5 19.5h14'] },
  upload: { d: ['M12 15v-10', 'M7.5 9l4.5-4.5 4.5 4.5', 'M5 19.5h14'] },
  sync: { d: ['M19 9.5a7.5 7.5 0 0 0-13.3-1.5', 'M5.5 4v4h4', 'M5 14.5a7.5 7.5 0 0 0 13.3 1.5', 'M18.5 20v-4h-4'] },
  storm: { d: ['M7 14.5a4 4 0 0 1-.3-8 5.5 5.5 0 0 1 10.5 1.2 3.5 3.5 0 0 1 .3 6.8', 'M12.5 11.5l-2.5 4h4l-2.5 4.5'] },
  rain: { d: ['M7 14a4 4 0 0 1-.3-8 5.5 5.5 0 0 1 10.5 1.2 3.5 3.5 0 0 1 .3 6.8z', 'M8.5 17.5l-1 2.5', 'M12.5 17.5l-1 2.5', 'M16.5 17.5l-1 2.5'] },
  cloud: { d: ['M7 18a4.2 4.2 0 0 1-.3-8.4 5.7 5.7 0 0 1 10.9 1.2 3.6 3.6 0 0 1-.1 7.2z'] },
  partly: { d: ['M8.5 19a3.5 3.5 0 0 1-.2-7 4.8 4.8 0 0 1 9.2 1 3 3 0 0 1 0 6z', 'M5.2 11.5a4.2 4.2 0 0 1 6.3-4.9', 'M9.5 2.5v1.5', 'M3 9l1.5.3', 'M4.5 4.5l1.2 1.2'] },
  clear: { d: ['M12 2.5v2', 'M12 19.5v2', 'M2.5 12h2', 'M19.5 12h2', 'M5.3 5.3l1.4 1.4', 'M17.3 17.3l1.4 1.4', 'M5.3 18.7l1.4-1.4', 'M17.3 6.7l1.4-1.4'], rings: [[12, 12, 4.3]] },
} satisfies Record<string, Glyph>;

export type IconName = keyof typeof glyphs;

export function Icon({
  name,
  size = 20,
  color,
  weight = 1.6,
}: {
  name: IconName;
  size?: number;
  color?: string;
  weight?: number;
}) {
  const { c } = useTheme();
  const tint = color ?? c.ink2;
  const glyph: Glyph = glyphs[name];
  return (
    <Svg width={size} height={size} viewBox="0 0 24 24" fill="none">
      {glyph.rings?.map(([cx, cy, r]) => (
        <Circle key={`${cx}-${cy}`} cx={cx} cy={cy} r={r} stroke={tint} strokeWidth={weight} />
      ))}
      {glyph.d?.map((d) => (
        <Path key={d} d={d} stroke={tint} strokeWidth={weight} strokeLinecap="round" strokeLinejoin="round" />
      ))}
      {glyph.dots?.map(([cx, cy, r]) => (
        <Circle key={`${cx}-${cy}`} cx={cx} cy={cy} r={r} fill={tint} />
      ))}
    </Svg>
  );
}
