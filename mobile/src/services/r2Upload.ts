/**
 * r2Upload.ts · upload an exercise video/thumbnail to Cloudflare R2 from the
 * trainer app. Asks the `r2-sign-upload` edge function for a presigned PUT URL,
 * then PUTs the file straight to R2 (React Native fetch is not subject to CORS)
 * and returns the public URL to store on the exercise row.
 */

import * as FileSystem from 'expo-file-system/legacy';
import { supabase } from './supabase';
import { toUserMessage } from '../utils/errors';

export async function uploadExerciseMedia(
  uri: string,
  kind: 'video' | 'thumbnail',
  opts?: { filename?: string; contentType?: string; onProgress?: (pct: number) => void },
): Promise<{ success: boolean; url?: string; error?: string }> {
  const filename = opts?.filename || uri.split('/').pop() || (kind === 'video' ? 'video.mp4' : 'image.jpg');
  const contentType = opts?.contentType || (kind === 'video' ? 'video/mp4' : 'image/jpeg');
  console.log('📤 [r2Upload] START', { kind, filename, contentType, uri: uri?.slice(0, 60) });
  try {
    // The edge function signs the upload for exactly this type and size.
    const info = await FileSystem.getInfoAsync(uri);
    if (!info.exists || !info.size) {
      return { success: false, error: 'Датотеката не може да се прочита.' };
    }
    console.log('📤 [r2Upload] invoking edge fn r2-sign-upload…');
    const { data, error } = await supabase.functions.invoke('r2-sign-upload', {
      body: { filename, kind, contentType, size: info.size },
    });
    console.log('📤 [r2Upload] edge fn resp', {
      error: error?.message,
      hasUploadUrl: !!data?.uploadUrl,
      dataError: data?.error,
    });
    if (error) return { success: false, error: toUserMessage(error, 'Прикачувањето не успеа.') };
    if (!data?.uploadUrl || !data?.publicUrl) {
      return { success: false, error: data?.error ?? 'Не се доби URL за прикачување.' };
    }

    // Stream the file straight from disk to R2. RN fetch can't send a file/blob
    // body (fails instantly), and loading a 100+ MB video into a Blob OOMs Expo
    // Go · createUploadTask streams it with no in-memory copy AND reports progress.
    console.log('📤 [r2Upload] streaming PUT to R2 via FileSystem…');
    opts?.onProgress?.(0);
    const task = FileSystem.createUploadTask(
      data.uploadUrl,
      uri,
      {
        httpMethod: 'PUT',
        uploadType: FileSystem.FileSystemUploadType.BINARY_CONTENT,
        headers: { 'Content-Type': contentType },
      },
      (p) => {
        if (p.totalBytesExpectedToSend > 0) {
          opts?.onProgress?.(Math.round((p.totalBytesSent / p.totalBytesExpectedToSend) * 100));
        }
      },
    );
    const put = await task.uploadAsync();
    console.log('📤 [r2Upload] PUT status=', put?.status, (put?.status ?? 0) >= 300 ? put?.body?.slice(0, 200) : '');
    if (!put || put.status < 200 || put.status >= 300) {
      return { success: false, error: `Прикачувањето не успеа (${put?.status ?? 0}).` };
    }
    opts?.onProgress?.(100);

    console.log('✅ [r2Upload] DONE', data.publicUrl?.slice(0, 60));
    return { success: true, url: data.publicUrl };
  } catch (e: any) {
    console.log('❌ [r2Upload] EXCEPTION:', e?.name, e?.message, '\n', e?.stack?.slice(0, 300));
    return { success: false, error: toUserMessage(e, 'Прикачувањето не успеа.') };
  }
}
