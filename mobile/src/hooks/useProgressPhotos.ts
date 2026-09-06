/**
 * useProgressPhotos Hook
 *
 * Fetch progress photos and handle adding a new one via the device image
 * library, uploading to Supabase Storage and inserting a `progress_photos`
 * row.
 *
 * Pass `userId` to view another user's photos (trainers only, per RLS -
 * `trainers_read_all_photos`). When viewing someone else, `addPhoto` /
 * `deletePhoto` still only ever act on the signed-in user's own rows.
 */

import { useEffect, useState } from 'react';
import * as ImagePicker from 'expo-image-picker';
import { supabase } from '../services/supabase';
import { ProgressPhoto, PhotoType } from '../types/database';
import { useAuthContext } from '../contexts/AuthContext';
import { localDateString } from '../utils/formatters';
import { toUserMessage } from '../utils/errors';

const PHOTOS_BUCKET = 'progress-photos';

export const useProgressPhotos = (userId?: string) => {
  const { user } = useAuthContext();
  const [photos, setPhotos] = useState<ProgressPhoto[]>([]);
  const [loading, setLoading] = useState(true);
  const [uploading, setUploading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const targetId = userId || user?.id;

  useEffect(() => {
    if (targetId) {
      fetchPhotos();
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [targetId]);

  const fetchPhotos = async () => {
    if (!targetId) return;

    try {
      setLoading(true);
      setError(null);

      const { data, error: fetchError } = await supabase
        .from('progress_photos')
        .select('*')
        .eq('user_id', targetId)
        // full history for the monthly-grid screen · the horizontal
        // carousel on ProgressScreen only shows a handful anyway.
        .order('taken_at', { ascending: false })
        .limit(500);

      if (fetchError) throw fetchError;

      setPhotos(data || []);
    } catch (err: any) {
      console.error('❌ Error fetching progress photos:', err);
      setError(toUserMessage(err));
    } finally {
      setLoading(false);
    }
  };

  const addPhoto = async (photoType: PhotoType = 'front') => {
    if (!user) return { success: false, error: 'Not authenticated' };

    try {
      const permission = await ImagePicker.requestMediaLibraryPermissionsAsync();
      if (!permission.granted) {
        return { success: false, error: 'Немате дозвола за пристап до фотографии' };
      }

      const result = await ImagePicker.launchImageLibraryAsync({
        mediaTypes: ImagePicker.MediaTypeOptions.Images,
        quality: 0.7,
        allowsEditing: true,
        aspect: [3, 4],
      });

      if (result.canceled || !result.assets?.length) {
        return { success: false, error: null };
      }

      setUploading(true);
      setError(null);

      const asset = result.assets[0];
      const today = localDateString();
      const storagePath = `${user.id}/${Date.now()}.jpg`;

      const response = await fetch(asset.uri);
      const blob = await response.blob();

      const { error: uploadError } = await supabase.storage
        .from(PHOTOS_BUCKET)
        .upload(storagePath, blob, { contentType: asset.mimeType || 'image/jpeg' });

      if (uploadError) throw uploadError;

      // progress-photos is a PRIVATE bucket · getPublicUrl() would silently
      // store a dead link (Supabase's /object/public/ route 404s for
      // non-public buckets). Sign it instead so the photo actually renders.
      const { data: signedData, error: signError } = await supabase.storage
        .from(PHOTOS_BUCKET)
        .createSignedUrl(storagePath, 60 * 60 * 24 * 365); // 1 year

      if (signError || !signedData?.signedUrl) throw signError || new Error('Signing failed');

      const { data: inserted, error: insertError } = await supabase
        .from('progress_photos')
        .insert({
          user_id: user.id,
          photo_url: signedData.signedUrl,
          photo_type: photoType,
          taken_at: today,
          storage_path: storagePath,
        })
        .select()
        .single();

      if (insertError) throw insertError;

      await fetchPhotos();
      return { success: true, data: inserted };
    } catch (err: any) {
      console.error('❌ Error adding progress photo:', err);
      setError(toUserMessage(err));
      return { success: false, error: toUserMessage(err) };
    } finally {
      setUploading(false);
    }
  };

  const deletePhoto = async (photo: ProgressPhoto) => {
    if (!user || photo.user_id !== user.id) return { success: false };
    await supabase.storage.from(PHOTOS_BUCKET).remove([photo.storage_path]);
    const { error: deleteError } = await supabase.from('progress_photos').delete().eq('id', photo.id);
    if (!deleteError) setPhotos((prev) => prev.filter((p) => p.id !== photo.id));
    return { success: !deleteError };
  };

  // Photos live in a private bucket · share flows need a temporary signed
  // URL rather than the (broken, private) public URL.
  const signedUrl = async (storagePath: string) => {
    const { data } = await supabase.storage
      .from(PHOTOS_BUCKET)
      .createSignedUrl(storagePath, 60 * 60 * 24 * 365); // 1 year
    return data?.signedUrl ?? null;
  };

  return {
    photos,
    loading,
    uploading,
    error,
    addPhoto,
    deletePhoto,
    signedUrl,
    refetch: fetchPhotos,
  };
};
