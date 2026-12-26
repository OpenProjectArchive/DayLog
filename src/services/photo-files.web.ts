import { base64Of, bytesOf } from '@/lib/bytes';

/** Pictures are kept in IndexedDB: localStorage has room for only a few of them. */
const STORE = 'photos';
let database: Promise<IDBDatabase> | null = null;
const uris = new Map<string, string>();

const done = <T>(request: IDBRequest<T>) =>
  new Promise<T>((resolve, reject) => {
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error);
  });

function open() {
  database ??= new Promise<IDBDatabase>((resolve, reject) => {
    const request = indexedDB.open('daylog', 1);
    request.onupgradeneeded = () => request.result.createObjectStore(STORE);
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => {
      database = null;
      reject(request.error);
    };
  });
  return database;
}

const store = async (mode: IDBTransactionMode) => (await open()).transaction(STORE, mode).objectStore(STORE);

function forget(id: string) {
  const uri = uris.get(id);
  if (uri) URL.revokeObjectURL(uri);
  uris.delete(id);
}

export async function writePhoto(id: string, base64: string) {
  await done((await store('readwrite')).put(new Blob([bytesOf(base64)], { type: 'image/jpeg' }), id));
  forget(id);
}

const blobOf = async (id: string): Promise<Blob | undefined> => done((await store('readonly')).get(id));

export async function readPhoto(id: string): Promise<string | null> {
  const blob = await blobOf(id);
  return blob ? base64Of(new Uint8Array(await blob.arrayBuffer())) : null;
}

/** An address `Image` can show. */
export async function photoUri(id: string): Promise<string | null> {
  const known = uris.get(id);
  if (known) return known;
  const blob = await blobOf(id);
  if (!blob) return null;
  const uri = uris.get(id) ?? URL.createObjectURL(blob);
  uris.set(id, uri);
  return uri;
}

export const listPhotos = async (): Promise<string[]> => (await done((await store('readonly')).getAllKeys())).map(String);

export async function deletePhoto(id: string) {
  await done((await store('readwrite')).delete(id));
  forget(id);
}

export async function clearPhotos() {
  await done((await store('readwrite')).clear());
  [...uris.keys()].forEach(forget);
}
