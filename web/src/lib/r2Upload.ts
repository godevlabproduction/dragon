/**
 * r2Upload.ts · upload an exercise video/thumbnail to Cloudflare R2.
 *
 * Flow: ask the `r2-sign-upload` edge function for a presigned PUT URL (it holds
 * the R2 credentials), PUT the file straight to R2 from the browser, and return
 * the public URL to store on the exercise row. The file never touches Supabase.
 */

import { supabase } from '../services/supabase';
import { toUserMessage } from './errors';

const MAX_VIDEO_BYTES = 100 * 1024 * 1024;
const MAX_IMAGE_BYTES = 10 * 1024 * 1024;
const VIDEO_MIMES = ['video/mp4', 'video/quicktime'];
const IMAGE_MIMES = ['image/jpeg', 'image/png', 'image/webp', 'image/gif'];

function validate(file: File, kind: 'video' | 'thumbnail' | 'coach-photo'): string | null {
  const mime = (file.type || '').toLowerCase();
  if (kind === 'video') {
    if (!VIDEO_MIMES.includes(mime)) return 'Дозволени се само MP4 или MOV видеа.';
    if (file.size > MAX_VIDEO_BYTES) return 'Видеото е преголемо (макс. 100 MB).';
  } else {
    if (!IMAGE_MIMES.includes(mime)) return 'Дозволени се само JPG, PNG, WEBP или GIF слики.';
    if (file.size > MAX_IMAGE_BYTES) return 'Сликата е преголема (макс. 10 MB).';
  }
  if (file.size === 0) return 'Датотеката е празна.';
  return null;
}

export async function uploadToR2(
  file: File,
  kind: 'video' | 'thumbnail' | 'coach-photo',
  onProgress?: (pct: number) => void,
): Promise<{ success: boolean; url?: string; error?: string }> {
  const invalid = validate(file, kind);
  if (invalid) return { success: false, error: invalid };
  const contentType = file.type.toLowerCase();

  const { data, error } = await supabase.functions.invoke('r2-sign-upload', {
    body: { filename: file.name, kind, contentType, size: file.size },
  });
  if (error) return { success: false, error: toUserMessage(error) };
  if (!data?.uploadUrl || !data?.publicUrl) {
    return { success: false, error: data?.error ?? 'Не се доби URL за прикачување.' };
  }

  // Use XHR so we can surface upload progress for large videos.
  const ok = await new Promise<{ ok: boolean; status: number }>((resolve) => {
    const xhr = new XMLHttpRequest();
    xhr.open('PUT', data.uploadUrl, true);
    xhr.setRequestHeader('Content-Type', contentType);
    if (onProgress) {
      xhr.upload.onprogress = (e) => {
        if (e.lengthComputable) onProgress(Math.round((e.loaded / e.total) * 100));
      };
    }
    xhr.onload = () => resolve({ ok: xhr.status >= 200 && xhr.status < 300, status: xhr.status });
    xhr.onerror = () => resolve({ ok: false, status: 0 });
    xhr.send(file);
  });

  if (!ok.ok) {
    return {
      success: false,
      error:
        ok.status === 0
          ? 'Прикачувањето е блокирано (CORS). Провери ја CORS политиката на R2.'
          : `Прикачувањето не успеа (${ok.status}).`,
    };
  }
  return { success: true, url: data.publicUrl };
}
