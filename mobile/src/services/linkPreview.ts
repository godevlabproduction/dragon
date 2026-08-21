/**
 * linkPreview.ts · fetches OpenGraph metadata for a URL via the link-preview
 * edge function (server-side fetch, dodges RN fetch CORS on third-party
 * sites). In-memory cache so re-rendering the same message bubble (or
 * scrolling it back into view) never re-fetches.
 */

import { supabase } from './supabase';

export interface LinkPreviewData {
  url: string;
  title: string | null;
  description: string | null;
  image: string | null;
  siteName: string | null;
}

/** First http(s) URL in a string, or null. */
export const firstUrl = (text: string): string | null => {
  const match = text.match(/https?:\/\/[^\s]+/i);
  return match ? match[0].replace(/[.,!?)\]]+$/, '') : null;
};

const cache = new Map<string, LinkPreviewData | null>();

export const fetchLinkPreview = async (url: string): Promise<LinkPreviewData | null> => {
  if (cache.has(url)) return cache.get(url) ?? null;
  try {
    const { data, error } = await supabase.functions.invoke('link-preview', { body: { url } });
    if (error || !data || data.error) {
      cache.set(url, null);
      return null;
    }
    const preview: LinkPreviewData = {
      url: data.url,
      title: data.title ?? null,
      description: data.description ?? null,
      image: data.image ?? null,
      siteName: data.siteName ?? null,
    };
    cache.set(url, preview);
    return preview;
  } catch (err) {
    console.error('❌ Error fetching link preview:', err);
    cache.set(url, null);
    return null;
  }
};
