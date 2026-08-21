/**
 * chatMedia.ts · upload a picked/recorded file into the public `chat-media`
 * bucket and return its public URL to store on the message.
 *
 * Public (not signed) so the URL never expires and works for BOTH sides of
 * the conversation, not just the uploader · a signed URL's owner-only RLS
 * meant only the sender could ever re-sign an expired link, leaving the
 * recipient permanently unable to view old media. Files still live under
 * `chat-media/{userId}/...` with an unguessable random filename; only the
 * owner's folder is writable (storage RLS), same upload pattern as
 * useProgressPhotos otherwise.
 */

import * as FileSystem from 'expo-file-system/legacy';
import { supabase, SUPABASE_URL, SUPABASE_ANON_KEY } from './supabase';

export type ChatMediaType = 'image' | 'audio' | 'video';

const BUCKET = 'chat-media';

export interface ChatMediaResult {
  media_url: string;
  media_type: ChatMediaType;
  media_meta: {
    mime?: string;
    duration_ms?: number;
    width?: number;
    height?: number;
  };
}

const DEFAULT_MIME: Record<ChatMediaType, string> = {
  image: 'image/jpeg',
  audio: 'audio/m4a',
  video: 'video/mp4',
};

function extForMime(mime: string): string {
  const map: Record<string, string> = {
    'image/jpeg': 'jpg',
    'image/png': 'png',
    'image/webp': 'webp',
    'image/heic': 'heic',
    'audio/m4a': 'm4a',
    'audio/mp4': 'm4a',
    'audio/aac': 'aac',
    'audio/mpeg': 'mp3',
    'video/mp4': 'mp4',
    'video/quicktime': 'mov',
  };
  return map[mime] ?? mime.split('/')[1]?.split(';')[0] ?? 'bin';
}

export async function uploadChatMedia(
  uri: string,
  userId: string,
  type: ChatMediaType,
  opts?: {
    mime?: string;
    durationMs?: number;
    width?: number;
    height?: number;
    onProgress?: (pct: number) => void;
  },
): Promise<{ success: boolean; media?: ChatMediaResult; error?: string }> {
  const mime = opts?.mime || DEFAULT_MIME[type];
  const path = `${userId}/${Date.now()}-${Math.round(Math.random() * 1e6)}.${extForMime(mime)}`;
  console.log('📤 [chatMedia] START', { type, mime, uri: uri?.slice(0, 60), path });
  try {
    // Stream the file straight from disk to the Storage REST endpoint.
    // React Native's fetch cannot send a Blob/file body (fails instantly with
    // "Network request failed"), so we use FileSystem.uploadAsync instead.
    const { data: sessionData } = await supabase.auth.getSession();
    const token = sessionData.session?.access_token;
    if (!token) return { success: false, error: 'Не сте најавени.' };

    const endpoint = `${SUPABASE_URL}/storage/v1/object/${BUCKET}/${path}`;
    console.log('📤 [chatMedia] streaming upload via FileSystem…');
    opts?.onProgress?.(0);
    const task = FileSystem.createUploadTask(
      endpoint,
      uri,
      {
        httpMethod: 'POST',
        uploadType: FileSystem.FileSystemUploadType.BINARY_CONTENT,
        headers: {
          Authorization: `Bearer ${token}`,
          apikey: SUPABASE_ANON_KEY,
          'Content-Type': mime,
          'x-upsert': 'false',
        },
      },
      (p) => {
        if (p.totalBytesExpectedToSend > 0) {
          opts?.onProgress?.(Math.round((p.totalBytesSent / p.totalBytesExpectedToSend) * 100));
        }
      },
    );
    const up = await task.uploadAsync();
    console.log('📤 [chatMedia] upload status=', up?.status, (up?.status ?? 0) >= 300 ? up?.body?.slice(0, 200) : '');
    if (!up || up.status < 200 || up.status >= 300) {
      return { success: false, error: `Прикачувањето не успеа (${up?.status ?? 0}).` };
    }
    opts?.onProgress?.(100);
    const { data } = supabase.storage.from(BUCKET).getPublicUrl(path);
    console.log('✅ [chatMedia] DONE, url len=', data.publicUrl?.length);

    return {
      success: true,
      media: {
        media_url: data.publicUrl,
        media_type: type,
        media_meta: {
          mime,
          duration_ms: opts?.durationMs,
          width: opts?.width,
          height: opts?.height,
        },
      },
    };
  } catch (e: any) {
    console.log('❌ [chatMedia] EXCEPTION:', e?.name, e?.message, '\n', e?.stack?.slice(0, 300));
    return { success: false, error: e?.message ?? 'Прикачувањето не успеа.' };
  }
}
