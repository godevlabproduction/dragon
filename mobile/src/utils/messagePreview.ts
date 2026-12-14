/**
 * One line for a conversation list row. A message without text (photo, voice
 * note, video, shared card) gets a name instead of looking like an empty
 * thread. Same labels as the coach web panel (web/src/lib/chat.ts).
 */

export interface PreviewableMessage {
  content: string | null;
  image_url?: string | null;
  media_type?: string | null;
  card?: unknown;
}

export const messagePreview = (m?: PreviewableMessage | null): string | null => {
  if (!m) return null;
  if (m.content?.trim()) return m.content;
  if (m.card) return 'Споделена картичка';
  if (m.media_type === 'audio') return 'Гласовна порака';
  if (m.media_type === 'video') return 'Видео';
  if (m.media_type === 'image' || m.image_url) return 'Фотографија';
  return null;
};
