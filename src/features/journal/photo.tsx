import { useState } from 'react';
import { Image, StyleSheet, View } from 'react-native';

import { Button } from '@/components/ui/button';
import { Text } from '@/components/ui/text';
import { Icon } from '@/components/ui/icon';
import { Pressable } from '@/components/ui/pressable';
import { usePhoto } from '@/hooks/use-photo';
import { useFormat, useT } from '@/i18n';
import { cameraAvailable, takePhoto } from '@/services/photos';
import { saveReflection } from '@/stores/actions';
import { showToast } from '@/stores/ui';
import { radius, useTheme } from '@/theme';
import type { DateKey } from '@/types';

/** One picture for the day, kept in the shape it was taken unless that is very long or tall. */
export function DayPhoto({ date, photo }: { date: DateKey; photo: string | null }) {
  const { c } = useTheme();
  const t = useT();
  const f = useFormat();
  const uri = usePhoto(photo);
  const [shape, setShape] = useState<{ uri: string; ratio: number } | null>(null);
  const [busy, setBusy] = useState(false);

  const choose = async (from: 'library' | 'camera') => {
    setBusy(true);
    try {
      const id = await takePhoto(from);
      if (id === 'blocked') showToast(t('cameraBlocked'));
      else if (id) saveReflection(date, { photo: id });
    } catch {
      showToast(t('photoFailed'));
    } finally {
      setBusy(false);
    }
  };
  const drop = () => {
    saveReflection(date, { photo: null });
    showToast(t('photoRemoved'), () => saveReflection(date, { photo }));
  };

  const pick = (
    <>
      <Button small kind="secondary" icon="photo" busy={busy} label={t(photo ? 'changePhoto' : 'choosePhoto')} onPress={() => void choose('library')} />
      {cameraAvailable && <Button small kind="secondary" disabled={busy} label={t('takePhoto')} onPress={() => void choose('camera')} />}
    </>
  );

  return (
    <View style={{ gap: 10 }}>
      <Text variant="smallStrong" tone="ink2">
        {t('dayPhoto')}
      </Text>
      {photo ? (
        <>
          {uri ? (
            <Image
              accessibilityLabel={t('photoOf', { date: f.date(date, 'long') })}
              source={{ uri }}
              // `onLoad` tells the size on phones only.
              onLoad={() =>
                Image.getSize(
                  uri,
                  (width, height) => width && height && setShape({ uri, ratio: Math.min(1.9, Math.max(0.8, width / height)) }),
                  () => {},
                )
              }
              style={[styles.photo, { backgroundColor: c.sunken, aspectRatio: shape?.uri === uri ? shape.ratio : 4 / 3 }]}
            />
          ) : (
            <View style={[styles.photo, styles.missing, { backgroundColor: c.sunken }]}>
              {uri === null && (
                <Text variant="small" tone="ink3">
                  {t('photoMissing')}
                </Text>
              )}
            </View>
          )}
          <View style={styles.actions}>
            {pick}
            <Button small kind="plain" label={t('remove')} onPress={drop} />
          </View>
        </>
      ) : (
        <View style={styles.actions}>
          {pick}
          <Text variant="small" tone="ink3" style={{ flexShrink: 1 }}>
            {t('photoHint')}
          </Text>
        </View>
      )}
    </View>
  );
}

/** A square of the month: the day's picture, or just its number. */
export function PhotoCell({ date, photo, outside, today, onPress }: { date: DateKey; photo: string | null; outside: boolean; today: DateKey; onPress: () => void }) {
  const { c, accent } = useTheme();
  const t = useT();
  const f = useFormat();
  const uri = usePhoto(photo);
  const future = date > today;
  if (outside) return <View style={styles.cell} />;
  return (
    <View style={styles.cell}>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={`${f.date(date, 'long')}${photo ? `, ${t('dayPhoto')}` : ''}`}
        disabled={future}
        onPress={onPress}
        style={({ hovered, pressed }) => [
          styles.square,
          { backgroundColor: c.canvas },
          (hovered || pressed) && { opacity: 0.85 },
          future && { opacity: 0.45 },
          date === today && { borderWidth: 1.5, borderColor: accent.mark },
        ]}>
        {uri ? <Image source={{ uri }} style={StyleSheet.absoluteFill} /> : null}
        <Text variant="smallStrong" tabular tone={uri ? 'ink' : 'ink3'} style={uri ? styles.onPhoto : styles.number}>
          {Number(date.slice(8))}
        </Text>
        {!photo && !future && <Icon name="plus" size={14} color={c.lineStrong} weight={2} />}
      </Pressable>
    </View>
  );
}

/** The small one beside a past day. */
export function PhotoThumb({ photo }: { photo: string }) {
  const { c } = useTheme();
  const t = useT();
  const uri = usePhoto(photo);
  return uri === null ? null : (
    <Image accessibilityLabel={t('dayPhoto')} source={uri ? { uri } : undefined} style={[styles.thumb, { backgroundColor: c.sunken }]} />
  );
}

const styles = StyleSheet.create({
  photo: { width: '100%', maxHeight: 560, borderRadius: radius.lg },
  missing: { aspectRatio: 4 / 3, alignItems: 'center', justifyContent: 'center', padding: 20 },
  actions: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: 8 },
  cell: { flex: 1, padding: 2 },
  square: { aspectRatio: 1, borderRadius: radius.md, overflow: 'hidden', alignItems: 'center', justifyContent: 'center' },
  number: { position: 'absolute', left: 8, top: 6 },
  onPhoto: { position: 'absolute', left: 5, top: 5, color: '#202333', backgroundColor: 'rgba(255, 255, 255, 0.86)', borderRadius: 6, overflow: 'hidden', paddingHorizontal: 5, minWidth: 20, textAlign: 'center' },
  thumb: { width: 76, height: 76, borderRadius: radius.md },
});
