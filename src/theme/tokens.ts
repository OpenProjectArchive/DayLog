/**
 * Daylog design tokens.
 *
 * Light and dark are two separately tuned palettes, not an inversion of each other: in dark mode
 * surfaces get lighter as they come forward, accents lose saturation, and filled controls switch
 * to dark text.
 */

export type Scheme = 'light' | 'dark';

export type Palette = {
  canvas: string;
  surface: string;
  sunken: string;
  hover: string;
  line: string;
  lineStrong: string;
  ink: string;
  ink2: string;
  ink3: string;
  sky: string;
  peach: string;
  peachInk: string;
  night: string;
  danger: string;
  scrim: string;
};

export const palettes: Record<Scheme, Palette> = {
  light: {
    canvas: '#F5F6FA',
    surface: '#FFFFFF',
    sunken: '#EEF0F7',
    hover: '#F0F2F8',
    line: '#E4E7F0',
    lineStrong: '#CBD0E0',
    ink: '#202333',
    ink2: '#555B73',
    ink3: '#6E748C',
    sky: '#B7C9ED',
    peach: '#F0C5B5',
    peachInk: '#A9573C',
    night: '#D9DDEA',
    danger: '#BF3F55',
    scrim: 'rgba(32, 35, 51, 0.32)',
  },
  dark: {
    canvas: '#11131B',
    surface: '#181B26',
    sunken: '#212533',
    hover: '#1F2330',
    line: '#282D3D',
    lineStrong: '#424962',
    ink: '#ECEEF6',
    ink2: '#AEB4CA',
    ink3: '#8C93AD',
    sky: '#4A5B88',
    peach: '#8F6355',
    peachInk: '#EDB39E',
    night: '#2C3143',
    danger: '#F08A9A',
    scrim: 'rgba(5, 6, 10, 0.6)',
  },
};

export type AccentName = 'periwinkle' | 'pine' | 'clay' | 'ink';

type Accent = {
  /** Marks: dots, bars, rings. */
  mark: string;
  /** Filled buttons and accent-coloured text. */
  strong: string;
  /** Quiet selected backgrounds. */
  soft: string;
  /** Text on top of `strong`. */
  on: string;
};

export const accents: Record<AccentName, Record<Scheme, Accent>> = {
  periwinkle: {
    light: { mark: '#6577D4', strong: '#5365C4', soft: '#E9ECFA', on: '#FFFFFF' },
    dark: { mark: '#8797E8', strong: '#A5B2F3', soft: '#272E4A', on: '#141725' },
  },
  pine: {
    light: { mark: '#3F8F7E', strong: '#2F7566', soft: '#E2F0ED', on: '#FFFFFF' },
    dark: { mark: '#5DB3A0', strong: '#83CDBC', soft: '#1D3632', on: '#0E1B18' },
  },
  clay: {
    light: { mark: '#CC7354', strong: '#A8532F', soft: '#FAEAE4', on: '#FFFFFF' },
    dark: { mark: '#DE8A6C', strong: '#EFAA91', soft: '#3D2A25', on: '#21130E' },
  },
  ink: {
    light: { mark: '#454B66', strong: '#2F344B', soft: '#E7E9F1', on: '#FFFFFF' },
    dark: { mark: '#B4BAD0', strong: '#D6DAE8', soft: '#2C3143', on: '#161925' },
  },
};

/** Offered first. Each is a soft version of the vivid colour at the same place in the second half. */
const pastels = ['lilac', 'peach', 'mint', 'butter', 'lavender', 'sage', 'sky', 'pink'] as const;

export const categoryColors = [
  ...pastels,
  'periwinkle',
  'coral',
  'teal',
  'amber',
  'plum',
  'olive',
  'azure',
  'rose',
] as const;
export type CategoryColor = (typeof categoryColors)[number];

/**
 * The vivid eight have 3:1 contrast on each surface. The pastels do not on white, so there they never
 * draw a tick or a small mark: `deep` gives the darker partner for those.
 */
export const categoryHex: Record<CategoryColor, Record<Scheme, string>> = {
  lilac: { light: '#A3B0F2', dark: '#A0ACEC' },
  peach: { light: '#F9C9AA', dark: '#F4C5A8' },
  mint: { light: '#6FC0A8', dark: '#69B8A1' },
  butter: { light: '#F4D680', dark: '#EDCF7C' },
  lavender: { light: '#CC9ADF', dark: '#C695D8' },
  sage: { light: '#C6DB93', dark: '#BFD48E' },
  sky: { light: '#82BAED', dark: '#7DB3E5' },
  pink: { light: '#F09AB0', dark: '#E994A9' },
  periwinkle: { light: '#5B6FD6', dark: '#7F90EA' },
  coral: { light: '#D9714E', dark: '#DE7F5C' },
  teal: { light: '#2F9E8A', dark: '#35A691' },
  amber: { light: '#C5831A', dark: '#C08A2C' },
  plum: { light: '#B65FA8', dark: '#C276B6' },
  olive: { light: '#7A9A3A', dark: '#84A344' },
  azure: { light: '#3E8FCB', dark: '#4B9AD6' },
  rose: { light: '#D2556B', dark: '#DD6A7E' },
};

export const space = { xs: 4, sm: 8, md: 12, lg: 16, xl: 24, xxl: 32, xxxl: 48 } as const;
export const radius = { sm: 6, md: 10, lg: 14, sheet: 20, full: 999 } as const;

export const fonts = {
  regular: 'Pretendard-Regular',
  medium: 'Pretendard-Medium',
  semibold: 'Pretendard-SemiBold',
  bold: 'Pretendard-Bold',
} as const;

export const type = {
  numeral: { fontFamily: fonts.bold, fontSize: 60, lineHeight: 62, letterSpacing: -2.6 },
  display: { fontFamily: fonts.bold, fontSize: 30, lineHeight: 38, letterSpacing: -0.9 },
  title: { fontFamily: fonts.bold, fontSize: 22, lineHeight: 30, letterSpacing: -0.5 },
  heading: { fontFamily: fonts.semibold, fontSize: 17, lineHeight: 24, letterSpacing: -0.3 },
  body: { fontFamily: fonts.regular, fontSize: 15, lineHeight: 22, letterSpacing: -0.15 },
  bodyMedium: { fontFamily: fonts.medium, fontSize: 15, lineHeight: 22, letterSpacing: -0.15 },
  bodyStrong: { fontFamily: fonts.semibold, fontSize: 15, lineHeight: 22, letterSpacing: -0.2 },
  small: { fontFamily: fonts.regular, fontSize: 13, lineHeight: 18, letterSpacing: -0.05 },
  smallStrong: { fontFamily: fonts.semibold, fontSize: 13, lineHeight: 18, letterSpacing: -0.1 },
  micro: { fontFamily: fonts.medium, fontSize: 11, lineHeight: 14, letterSpacing: 0 },
} as const;
export type TypeVariant = keyof typeof type;

export const motion = {
  /** Things that respond to a finger. */
  snappy: { damping: 26, stiffness: 340, mass: 0.8 },
  /** Things that arrive. */
  settle: { damping: 24, stiffness: 190, mass: 0.9 },
  fast: 140,
  base: 220,
} as const;

export function withAlpha(hex: string, alpha: number): string {
  const n = parseInt(hex.slice(1), 16);
  return `rgba(${(n >> 16) & 255}, ${(n >> 8) & 255}, ${n & 255}, ${alpha})`;
}

const partners = new Map<string, string>([
  [categoryHex.lilac.light, '#4C5DC0'],
  [categoryHex.peach.light, '#B0552F'],
  [categoryHex.mint.light, '#17705E'],
  [categoryHex.butter.light, '#8A5F0C'],
  [categoryHex.lavender.light, '#834699'],
  [categoryHex.sage.light, '#587323'],
  [categoryHex.sky.light, '#22669C'],
  [categoryHex.pink.light, '#AD3A56'],
]);

/** The colour for ticks and small marks: a pastel's darker partner, any other colour as it is. */
export const deep = (hex: string) => partners.get(hex) ?? hex;

/** A tick drawn on top of a filled colour. */
export const onFill = (hex: string, scheme: Scheme) => partners.get(hex) ?? (scheme === 'dark' ? '#11131B' : '#FFFFFF');

/** A pale wash of a colour. Pastels need more of themselves to show at all on white. */
export const tint = (hex: string, alpha: number) => withAlpha(hex, partners.has(hex) ? Math.min(1, alpha * 1.8) : alpha);
