import { ImageManipulator, SaveFormat } from 'expo-image-manipulator';
import * as ImagePicker from 'expo-image-picker';
import { Platform } from 'react-native';
import { create } from 'zustand';
import { persist } from 'zustand/middleware';

import type { Photos } from '@/lib/backup';
import { bytesOf } from '@/lib/bytes';
import { newId } from '@/lib/id';
import { getTables, useData } from '@/stores/data';
import { useSession } from '@/stores/session';
import { appStorage } from '@/stores/storage';

import { clearPhotos, deletePhoto, listPhotos, photoUri, readPhoto, writePhoto } from './photo-files';
import { supabase } from './supabase';

const LONGEST = 1280;
const BUCKET = 'photos';

/** Photos not uploaded yet. Kept across restarts, so a photo taken offline still gets there. */
const useQueue = create<{ waiting: string[] }>()(
  persist(() => ({ waiting: [] as string[] }), { name: 'daylog.photos', version: 1, storage: appStorage() }),
);

export const cameraAvailable = Platform.OS !== 'web';

/**
 * Asks for one picture and keeps a smaller copy. Writing it anew also drops what the camera adds,
 * such as where it was taken. Returns the new photo's id, or `null` when nothing was chosen.
 */
export async function takePhoto(from: 'library' | 'camera'): Promise<string | null | 'blocked'> {
  if (from === 'camera' && !(await ImagePicker.requestCameraPermissionsAsync()).granted) return 'blocked';
  const options: ImagePicker.ImagePickerOptions = { mediaTypes: ['images'], quality: 1, exif: false };
  const picked =
    from === 'camera' ? await ImagePicker.launchCameraAsync(options) : await ImagePicker.launchImageLibraryAsync(options);
  const asset = picked.assets?.[0];
  if (!asset) return null;

  const context = ImageManipulator.manipulate(asset.uri);
  if (Math.max(asset.width, asset.height) > LONGEST)
    context.resize(asset.width > asset.height ? { width: LONGEST } : { height: LONGEST });
  const small = await (await context.renderAsync()).saveAsync({ format: SaveFormat.JPEG, compress: 0.8, base64: true });
  if (!small.base64) throw new Error('The picture could not be read');
  const id = newId();
  await writePhoto(id, small.base64);
  useQueue.setState((s) => ({ waiting: [...s.waiting, id] }));
  return id;
}

const loading = new Map<string, Promise<string | null>>();

/** Where to show a photo from. One taken on another device is fetched once and kept. */
export function loadPhoto(id: string): Promise<string | null> {
  const known = loading.get(id);
  if (known) return known;
  const job = (async () => {
    const here = await photoUri(id);
    const { userId } = useSession.getState();
    if (here || !supabase || !userId) return here;
    const { data } = await supabase.storage.from(BUCKET).download(`${userId}/${id}.jpg`);
    if (!data) return null;
    await writePhoto(id, await readBlob(data));
    return photoUri(id);
  })()
    .catch(() => null)
    .finally(() => loading.delete(id));
  loading.set(id, job);
  return job;
}

const readBlob = (blob: Blob) =>
  new Promise<string>((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve((reader.result as string).split(',')[1] ?? '');
    reader.onerror = () => reject(reader.error);
    reader.readAsDataURL(blob);
  });

const inUse = () =>
  new Set(Object.values(getTables().reflections).flatMap((r) => (r.photo && !r.deletedAt ? [r.photo] : [])));

export const photosWaiting = () => {
  const used = inUse();
  return useQueue.getState().waiting.filter((id) => used.has(id));
};

/** Before the rows themselves go up, so that no device hears of a photo it cannot fetch yet. */
export async function uploadPhotos(userId: string) {
  if (!supabase) return;
  for (const id of photosWaiting()) {
    const base64 = await readPhoto(id);
    if (base64) {
      const { error } = await supabase.storage
        .from(BUCKET)
        .upload(`${userId}/${id}.jpg`, bytesOf(base64).buffer, { contentType: 'image/jpeg', upsert: true });
      if (error) throw error;
    }
    useQueue.setState((s) => ({ waiting: s.waiting.filter((x) => x !== id) }));
  }
}

let tidied = false;
/** Once per start, so that taking a photo away can still be undone until then. */
export async function tidyPhotos(userId: string | null) {
  if (tidied || !useData.persist.hasHydrated()) return;
  tidied = true;
  const used = inUse();
  const unused = (await listPhotos()).filter((id) => !used.has(id));
  if (!unused.length) return;
  if (supabase && userId) {
    const { error } = await supabase.storage.from(BUCKET).remove(unused.map((id) => `${userId}/${id}.jpg`));
    if (error) return;
  }
  await Promise.all(unused.map(deletePhoto));
  useQueue.setState((s) => ({ waiting: s.waiting.filter((id) => used.has(id)) }));
}

export async function forgetPhotos() {
  useQueue.setState({ waiting: [] });
  await clearPhotos().catch((error: unknown) => console.warn('Could not clear the photos', error));
}

export async function photosForBackup(): Promise<Photos> {
  const entries = await Promise.all([...inUse()].map(async (id) => [id, await loadPhoto(id).then(() => readPhoto(id))] as const));
  return Object.fromEntries(entries.filter((e): e is [string, string] => e[1] !== null));
}

export async function restorePhotos(photos: Photos) {
  await forgetPhotos();
  for (const [id, base64] of Object.entries(photos)) await writePhoto(id, base64);
  useQueue.setState({ waiting: Object.keys(photos) });
}
