/**
 * r2Upload.ts · upload an exercise video/thumbnail to Cloudflare R2.
 *
 * Flow: ask the `r2-sign-upload` edge function for a presigned PUT URL (it holds
 * the R2 credentials), PUT the file straight to R2 from the browser, and return
 * the public URL to store on the exercise row. The file never touches Supabase.
 */

import { supabase } from '../services/supabase';

export async function uploadToR2(
  file: File,
  kind: 'video' | 'thumbnail',
  onProgress?: (pct: number) => void,
): Promise<{ success: boolean; url?: string; error?: string }> {
  const { data, error } = await supabase.functions.invoke('r2-sign-upload', {
    body: { filename: file.name, kind },
  });
  if (error) return { success: false, error: error.message };
  if (!data?.uploadUrl || !data?.publicUrl) {
    return { success: false, error: data?.error ?? 'Не се доби URL за прикачување.' };
  }

  // Use XHR so we can surface upload progress for large videos.
  const ok = await new Promise<{ ok: boolean; status: number }>((resolve) => {
    const xhr = new XMLHttpRequest();
    xhr.open('PUT', data.uploadUrl, true);
    xhr.setRequestHeader('Content-Type', file.type || 'application/octet-stream');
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
