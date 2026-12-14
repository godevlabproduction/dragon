/**
 * storageUpload.ts · upload a picked file to a Supabase Storage bucket by
 * streaming it from disk. React Native's fetch() can't reliably send Blob
 * bodies (uploads fail or arrive empty), so every picture goes this way.
 */

import * as FileSystem from 'expo-file-system/legacy';
import { supabase, SUPABASE_URL, SUPABASE_ANON_KEY } from './supabase';

export const uploadToBucket = async (
  bucket: string,
  path: string,
  uri: string,
  opts: { contentType: string; upsert?: boolean }
): Promise<void> => {
  const { data } = await supabase.auth.getSession();
  const token = data.session?.access_token;
  if (!token) throw new Error('not authenticated');

  const result = await FileSystem.createUploadTask(
    `${SUPABASE_URL}/storage/v1/object/${bucket}/${path}`,
    uri,
    {
      httpMethod: 'POST',
      uploadType: FileSystem.FileSystemUploadType.BINARY_CONTENT,
      headers: {
        Authorization: `Bearer ${token}`,
        apikey: SUPABASE_ANON_KEY,
        'Content-Type': opts.contentType,
        'x-upsert': opts.upsert ? 'true' : 'false',
      },
    }
  ).uploadAsync();

  if (!result || result.status < 200 || result.status >= 300) {
    throw { status: result?.status ?? 0, message: `storage upload failed (${result?.status ?? 0})` };
  }
};
