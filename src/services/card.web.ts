import { CARD, type Shape } from '@/features/review/card';
import { pointerKind } from '@/lib/pointer';
import { fonts } from '@/theme';

/** A browser's copy of an SVG loses the page's fonts, so the card is painted on a canvas instead. */
function paint(shapes: Shape[], size: { width: number; height: number }) {
  const canvas = document.createElement('canvas');
  canvas.width = size.width;
  canvas.height = size.height;
  const ctx = canvas.getContext('2d')!;
  ctx.scale(size.width / CARD.width, size.height / CARD.height);
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';
  for (const s of shapes) {
    if (s.kind === 'rect') {
      ctx.fillStyle = s.fill;
      ctx.beginPath();
      ctx.roundRect(s.x, s.y, s.w, s.h, s.r);
      ctx.fill();
    } else if (s.kind === 'circle') {
      ctx.beginPath();
      ctx.arc(s.x, s.y, s.r, 0, Math.PI * 2);
      if (s.fill) {
        ctx.fillStyle = s.fill;
        ctx.fill();
      }
      if (s.stroke) {
        ctx.strokeStyle = s.stroke;
        ctx.lineWidth = s.weight ?? 1;
        ctx.stroke();
      }
    } else if (s.kind === 'path') {
      ctx.save();
      ctx.translate(s.x, s.y);
      ctx.scale(s.scale, s.scale);
      ctx.strokeStyle = s.stroke;
      ctx.lineWidth = s.weight;
      ctx.stroke(new Path2D(s.d));
      ctx.restore();
    } else {
      ctx.font = `${s.size}px "${fonts[s.font]}"`;
      ctx.letterSpacing = `${s.spacing ?? 0}px`;
      ctx.textAlign = s.anchor === 'end' ? 'right' : s.anchor === 'middle' ? 'center' : 'left';
      ctx.fillStyle = s.fill;
      ctx.fillText(s.text, s.x, s.y);
    }
  }
  return new Promise<Blob>((resolve, reject) =>
    canvas.toBlob((blob) => (blob ? resolve(blob) : reject(new Error('The image is empty'))), 'image/png'),
  );
}

export async function saveCard(_svg: unknown, shapes: Shape[], size: { width: number; height: number }, name: string): Promise<'shared' | 'saved'> {
  await document.fonts.ready;
  const blob = await paint(shapes, size);
  const file = new File([blob], name, { type: 'image/png' });
  // On a phone the share sheet is the way into the photos.
  if (pointerKind === 'touch-web' && navigator.canShare?.({ files: [file] })) {
    try {
      await navigator.share({ files: [file] });
    } catch (error) {
      if ((error as Error).name !== 'AbortError') throw error;
    }
    return 'shared';
  }
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = name;
  link.click();
  setTimeout(() => URL.revokeObjectURL(url), 10_000);
  return 'saved';
}
