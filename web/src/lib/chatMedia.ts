/**
 * chatMedia.ts · upload audio / image / video into the private `chat-media`
 * bucket and return a long-lived signed URL to store on the message.
 *
 * Files live under `chat-media/{userId}/{uuid}.ext` (per-user folder, enforced
 * by storage RLS). We sign the object for a year and store that URL on the
 * message · recipients load it directly, no recipient-side read policy needed.
 */

import { supabase } from '../services/supabase';

export type ChatMediaType = 'image' | 'audio' | 'video';

export interface ChatMediaMeta {
  size?: number;
  mime?: string;
  duration_ms?: number;
  width?: number;
  height?: number;
}

export interface UploadedMedia {
  media_url: string;
  media_type: ChatMediaType;
  media_meta: ChatMediaMeta;
}

const SIGNED_TTL = 60 * 60 * 24 * 365; // 1 year

const EXT_BY_MIME: Record<string, string> = {
  'image/jpeg': 'jpg',
  'image/png': 'png',
  'image/webp': 'webp',
  'image/gif': 'gif',
  'audio/webm': 'weba',
  'audio/ogg': 'ogg',
  'audio/mpeg': 'mp3',
  'audio/mp4': 'm4a',
  'audio/aac': 'aac',
  'video/mp4': 'mp4',
  'video/webm': 'webm',
  'video/quicktime': 'mov',
};

export function chatMediaType(mime: string): ChatMediaType | null {
  if (mime.startsWith('image/')) return 'image';
  if (mime.startsWith('audio/')) return 'audio';
  if (mime.startsWith('video/')) return 'video';
  return null;
}

function extFor(mime: string, name?: string): string {
  if (EXT_BY_MIME[mime]) return EXT_BY_MIME[mime];
  const fromName = name?.split('.').pop()?.toLowerCase();
  if (fromName && fromName.length <= 5) return fromName;
  return mime.split('/')[1]?.split(';')[0] || 'bin';
}

export async function uploadChatMedia(
  file: Blob,
  userId: string,
  opts?: { name?: string; durationMs?: number },
): Promise<{ success: boolean; media?: UploadedMedia; error?: string }> {
  const mime = file.type || '';
  const type = chatMediaType(mime);
  if (!type) return { success: false, error: 'Неподдржан тип на датотека.' };

  const path = `${userId}/${crypto.randomUUID()}.${extFor(mime, opts?.name)}`;
  const { error: upErr } = await supabase.storage
    .from('chat-media')
    .upload(path, file, { contentType: mime, upsert: false });
  if (upErr) return { success: false, error: upErr.message };

  const { data: signed, error: signErr } = await supabase.storage
    .from('chat-media')
    .createSignedUrl(path, SIGNED_TTL);
  if (signErr || !signed) {
    return { success: false, error: signErr?.message ?? 'Потпишувањето на URL не успеа.' };
  }

  return {
    success: true,
    media: {
      media_url: signed.signedUrl,
      media_type: type,
      media_meta: { size: (file as File).size, mime, duration_ms: opts?.durationMs },
    },
  };
}
