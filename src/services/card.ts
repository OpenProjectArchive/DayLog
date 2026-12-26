import { File, Paths } from 'expo-file-system';
import * as Sharing from 'expo-sharing';
import type { RefObject } from 'react';
import type Svg from 'react-native-svg';

import type { Shape } from '@/features/review/card';

/** Hands the drawing to the share sheet as a PNG, where it can be saved to the photos. */
export async function saveCard(svg: RefObject<Svg | null>, _shapes: Shape[], size: { width: number; height: number }, name: string): Promise<'shared' | 'saved'> {
  const base64 = await new Promise<string>((resolve, reject) => {
    if (!svg.current) return reject(new Error('Nothing drawn yet'));
    svg.current.toDataURL(resolve, size);
  });
  const file = new File(Paths.cache, name);
  file.create({ overwrite: true });
  file.write(base64.replace(/\s/g, ''), { encoding: 'base64' });
  await Sharing.shareAsync(file.uri, { mimeType: 'image/png', UTI: 'public.png' });
  return 'shared';
}
