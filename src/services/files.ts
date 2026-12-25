import { File, Paths } from 'expo-file-system';
import * as DocumentPicker from 'expo-document-picker';
import * as Sharing from 'expo-sharing';

/** Hands a text file to the share sheet, where it can be saved or sent. */
export async function saveText(name: string, text: string, mimeType: string) {
  const file = new File(Paths.cache, name);
  file.create({ overwrite: true });
  file.write(text);
  await Sharing.shareAsync(file.uri, { mimeType });
}

export async function openText(types: string[]): Promise<{ name: string; text: string } | null> {
  const picked = await DocumentPicker.getDocumentAsync({ type: types, copyToCacheDirectory: true });
  const asset = picked.assets?.[0];
  if (!asset) return null;
  return { name: asset.name, text: await new File(asset.uri).text() };
}
