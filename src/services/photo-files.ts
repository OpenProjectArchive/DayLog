import { Directory, File, Paths } from 'expo-file-system';

/** Pictures live as files in the app's own folder, which no other app can read. */
const folder = new Directory(Paths.document, 'photos');
const fileOf = (id: string) => new File(folder, `${id}.jpg`);

export async function writePhoto(id: string, base64: string) {
  if (!folder.exists) folder.create({ intermediates: true });
  const file = fileOf(id);
  file.create({ overwrite: true });
  file.write(base64, { encoding: 'base64' });
}

export async function readPhoto(id: string): Promise<string | null> {
  const file = fileOf(id);
  return file.exists ? file.base64() : null;
}

/** An address `Image` can show. */
export async function photoUri(id: string): Promise<string | null> {
  const file = fileOf(id);
  return file.exists ? file.uri : null;
}

export async function listPhotos(): Promise<string[]> {
  return folder.exists ? folder.list().map((f) => f.name.replace(/\.jpg$/, '')) : [];
}

export async function deletePhoto(id: string) {
  const file = fileOf(id);
  if (file.exists) file.delete();
}

export async function clearPhotos() {
  if (folder.exists) folder.delete();
}
