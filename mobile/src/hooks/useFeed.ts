/**
 * Feed, groups, posts, likes, comments.
 *
 * useFeed(groupId?)   · groupId set: that group's posts; omitted: everything
 *                       visible to me (coach posts + my groups) merged.
 * useGroups()         · my groups (all groups for the trainer) + management.
 * usePostComments(id) · comments for one post.
 */

import { useState, useEffect, useCallback } from 'react';
import * as FileSystem from 'expo-file-system/legacy';
import { supabase, SUPABASE_URL, SUPABASE_ANON_KEY } from '../services/supabase';
import { useAuthContext } from '../contexts/AuthContext';
import { Group, Post, PostComment, PublicProfile } from '../types/social';
import { toUserMessage } from '../utils/errors';

const FEED_IMAGES_BUCKET = 'feed-images';

/**
 * Streams the file straight from disk to the Storage REST endpoint. React
 * Native's fetch can't send a Blob/file body (fails instantly with "Network
 * request failed"), so this uses FileSystem.createUploadTask instead ·
 * same pattern as chatMedia.ts.
 */
export const uploadFeedImage = async (
  userId: string,
  uri: string,
  mimeType?: string,
  onProgress?: (pct: number) => void
): Promise<string> => {
  const mime = mimeType || 'image/jpeg';
  const ext = mime.includes('png') ? 'png' : 'jpg';
  const path = `${userId}/${Date.now()}.${ext}`;

  const { data: sessionData } = await supabase.auth.getSession();
  const token = sessionData.session?.access_token;
  if (!token) throw new Error('Не сте најавени.');

  const endpoint = `${SUPABASE_URL}/storage/v1/object/${FEED_IMAGES_BUCKET}/${path}`;
  onProgress?.(0);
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
    p => {
      if (p.totalBytesExpectedToSend > 0) {
        onProgress?.(Math.round((p.totalBytesSent / p.totalBytesExpectedToSend) * 100));
      }
    }
  );
  const up = await task.uploadAsync();
  if (!up || up.status < 200 || up.status >= 300) {
    throw new Error(`Прикачувањето не успеа (${up?.status ?? 0}).`);
  }
  onProgress?.(100);

  const { data } = supabase.storage.from(FEED_IMAGES_BUCKET).getPublicUrl(path);
  return data.publicUrl;
};

const enrichPosts = async (rows: any[], userId: string): Promise<Post[]> => {
  if (!rows.length) return [];
  const postIds = rows.map(p => p.id);
  const authorIds = [...new Set(rows.map(p => p.author_id))];
  const groupIds = [...new Set(rows.map(p => p.group_id).filter(Boolean))];

  const [{ data: authors }, { data: likes }, { data: comments }, { data: groups }] =
    await Promise.all([
      supabase.from('public_profiles').select('*').in('id', authorIds),
      supabase.from('post_likes').select('post_id, user_id').in('post_id', postIds),
      supabase.from('post_comments').select('post_id').in('post_id', postIds),
      groupIds.length
        ? supabase.from('groups').select('id, name').in('id', groupIds)
        : Promise.resolve({ data: [] as { id: string; name: string }[] }),
    ]);

  const authorMap: Record<string, PublicProfile> = Object.fromEntries(
    (authors || []).map(a => [a.id, a])
  );
  const groupMap: Record<string, string> = Object.fromEntries(
    (groups || []).map(g => [g.id, g.name])
  );
  const likeCounts: Record<string, number> = {};
  const likedByMe: Record<string, boolean> = {};
  (likes || []).forEach(l => {
    likeCounts[l.post_id] = (likeCounts[l.post_id] || 0) + 1;
    if (l.user_id === userId) likedByMe[l.post_id] = true;
  });
  const commentCounts: Record<string, number> = {};
  (comments || []).forEach(c => {
    commentCounts[c.post_id] = (commentCounts[c.post_id] || 0) + 1;
  });

  return rows.map(p => ({
    ...p,
    author: authorMap[p.author_id],
    group_name: p.group_id ? groupMap[p.group_id] : undefined,
    like_count: likeCounts[p.id] || 0,
    comment_count: commentCounts[p.id] || 0,
    liked_by_me: likedByMe[p.id] || false,
  }));
};

export const useFeed = (groupId?: string) => {
  const { user, profile } = useAuthContext();
  const [posts, setPosts] = useState<Post[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const fetchPosts = useCallback(async () => {
    if (!user) return;
    try {
      setError(null);
      // RLS already limits rows to coach posts + groups I'm in.
      // Approval gate: everyone sees approved posts; my own pending posts
      // stay visible to me (marked "Чека одобрување" on the card).
      let query = supabase
        .from('posts')
        .select('*')
        .or(`status.eq.approved,author_id.eq.${user.id}`)
        .order('created_at', { ascending: false })
        .limit(50);
      if (groupId) query = query.eq('group_id', groupId);

      const { data, error: fetchError } = await query;
      if (fetchError) throw fetchError;
      setPosts(await enrichPosts(data || [], user.id));
      console.log('📰 Feed loaded:', (data || []).length, groupId ? `(group ${groupId})` : '');
    } catch (err: any) {
      console.error('❌ Error fetching feed:', err);
      setError(toUserMessage(err));
    } finally {
      setLoading(false);
    }
  }, [user?.id, groupId]);

  useEffect(() => {
    fetchPosts();
  }, [fetchPosts]);

  const createPost = async (opts: {
    content: string;
    imageUri?: string;
    imageMimeType?: string;
    groupId?: string | null;
    onImageProgress?: (pct: number) => void;
  }) => {
    if (!user) return { success: false, error: 'Не сте најавени.' };
    try {
      let imageUrl: string | undefined;
      if (opts.imageUri) {
        imageUrl = await uploadFeedImage(user.id, opts.imageUri, opts.imageMimeType, opts.onImageProgress);
      }
      // Client posts wait for the trainer's approval; trainer posts go live.
      const pending = !profile?.is_trainer;
      const { error: insertError } = await supabase.from('posts').insert({
        author_id: user.id,
        group_id: opts.groupId ?? null,
        content: opts.content.trim(),
        image_url: imageUrl ?? null,
        status: pending ? 'pending' : 'approved',
      });
      if (insertError) throw insertError;
      await fetchPosts();
      return { success: true, pending };
    } catch (err: any) {
      console.error('❌ Error creating post:', err);
      return { success: false, error: toUserMessage(err) };
    }
  };

  const toggleLike = async (post: Post) => {
    if (!user) return;
    // optimistic flip
    setPosts(prev =>
      prev.map(p =>
        p.id === post.id
          ? {
              ...p,
              liked_by_me: !post.liked_by_me,
              like_count: p.like_count + (post.liked_by_me ? -1 : 1),
            }
          : p
      )
    );
    const revert = () =>
      setPosts(prev =>
        prev.map(p =>
          p.id === post.id
            ? { ...p, liked_by_me: post.liked_by_me, like_count: post.like_count }
            : p
        )
      );
    if (post.liked_by_me) {
      const { error: delError } = await supabase
        .from('post_likes')
        .delete()
        .eq('post_id', post.id)
        .eq('user_id', user.id);
      if (delError) revert();
    } else {
      const { error: insError } = await supabase
        .from('post_likes')
        .insert({ post_id: post.id, user_id: user.id });
      if (insError && insError.code !== '23505') revert();
    }
  };

  const deletePost = async (postId: string) => {
    const { error: delError } = await supabase.from('posts').delete().eq('id', postId);
    if (delError) {
      console.error('❌ Error deleting post:', delError);
      return { success: false, error: delError.message };
    }
    setPosts(prev => prev.filter(p => p.id !== postId));
    return { success: true };
  };

  return { posts, loading, error, refetch: fetchPosts, createPost, toggleLike, deletePost };
};

/**
 * Trainer moderation queue: client posts with status 'pending', with
 * approve (status -> 'approved') and delete actions. Empty for non-trainers.
 */
export const usePendingPosts = () => {
  const { user, profile } = useAuthContext();
  const isTrainer = Boolean(profile?.is_trainer);
  const [posts, setPosts] = useState<Post[]>([]);
  const [loading, setLoading] = useState(true);

  const fetchPending = useCallback(async () => {
    if (!user || !isTrainer) {
      setLoading(false);
      return;
    }
    try {
      const { data, error } = await supabase
        .from('posts')
        .select('*')
        .eq('status', 'pending')
        .neq('author_id', user.id)
        .order('created_at', { ascending: false })
        .limit(50);
      if (error) throw error;
      setPosts(await enrichPosts(data || [], user.id));
    } catch (err) {
      console.error('❌ Error fetching pending posts:', err);
    } finally {
      setLoading(false);
    }
  }, [user?.id, isTrainer]);

  useEffect(() => {
    fetchPending();
  }, [fetchPending]);

  const approvePost = async (postId: string) => {
    const { data, error } = await supabase
      .from('posts')
      .update({ status: 'approved' })
      .eq('id', postId)
      .select('id');
    // `.select()` exposes silent RLS misses · 0 rows means nothing changed.
    if (error || !data?.length) {
      console.error('❌ Error approving post:', error);
      return { success: false, error: error?.message ?? 'update blocked' };
    }
    setPosts(prev => prev.filter(p => p.id !== postId));
    return { success: true };
  };

  const rejectPost = async (postId: string) => {
    const { error } = await supabase.from('posts').delete().eq('id', postId);
    if (error) {
      console.error('❌ Error rejecting post:', error);
      return { success: false, error: toUserMessage(error) };
    }
    setPosts(prev => prev.filter(p => p.id !== postId));
    return { success: true };
  };

  return { posts, loading, refetch: fetchPending, approvePost, rejectPost };
};

export const useGroups = () => {
  const { user, profile } = useAuthContext();
  const [groups, setGroups] = useState<Group[]>([]);
  const [loading, setLoading] = useState(true);

  const fetchGroups = useCallback(async () => {
    if (!user) return;
    try {
      const { data, error } = await supabase
        .from('groups')
        .select('*')
        .order('created_at', { ascending: false });
      if (error) throw error;
      const rows = (data || []) as Group[];

      if (rows.length) {
        const { data: members } = await supabase
          .from('group_members')
          .select('group_id')
          .in('group_id', rows.map(g => g.id));
        const counts: Record<string, number> = {};
        (members || []).forEach(m => {
          counts[m.group_id] = (counts[m.group_id] || 0) + 1;
        });
        rows.forEach(g => (g.member_count = counts[g.id] || 0));
      }
      setGroups(rows);
      console.log('👥 Groups loaded:', rows.length);
    } catch (err) {
      console.error('❌ Error fetching groups:', err);
    } finally {
      setLoading(false);
    }
  }, [user?.id]);

  useEffect(() => {
    fetchGroups();
  }, [fetchGroups]);

  const createGroup = async (name: string, description?: string) => {
    if (!user) return { success: false, error: 'Не сте најавени.' };
    const { data, error } = await supabase
      .from('groups')
      .insert({ name: name.trim(), description: description?.trim() || null, created_by: user.id })
      .select()
      .single();
    if (error) {
      console.error('❌ Error creating group:', error);
      return { success: false, error: toUserMessage(error) };
    }
    await fetchGroups();
    return { success: true, group: data as Group };
  };

  const fetchMembers = async (groupId: string): Promise<PublicProfile[]> => {
    const { data: memberRows, error } = await supabase
      .from('group_members')
      .select('user_id')
      .eq('group_id', groupId);
    if (error || !memberRows?.length) return [];
    const { data: profiles } = await supabase
      .from('public_profiles')
      .select('*')
      .in('id', memberRows.map(m => m.user_id));
    return profiles || [];
  };

  const addMember = async (groupId: string, userId: string) => {
    const { error } = await supabase
      .from('group_members')
      .insert({ group_id: groupId, user_id: userId });
    if (error && error.code !== '23505') {
      console.error('❌ Error adding member:', error);
      return { success: false, error: toUserMessage(error) };
    }
    return { success: true };
  };

  const removeMember = async (groupId: string, userId: string) => {
    const { error } = await supabase
      .from('group_members')
      .delete()
      .eq('group_id', groupId)
      .eq('user_id', userId);
    if (error) {
      console.error('❌ Error removing member:', error);
      return { success: false, error: toUserMessage(error) };
    }
    return { success: true };
  };

  const deleteGroup = async (groupId: string) => {
    const { error } = await supabase.from('groups').delete().eq('id', groupId);
    if (error) {
      console.error('❌ Error deleting group:', error);
      return { success: false, error: toUserMessage(error) };
    }
    await fetchGroups();
    return { success: true };
  };

  return {
    groups,
    loading,
    isTrainer: Boolean(profile?.is_trainer),
    refetch: fetchGroups,
    createGroup,
    fetchMembers,
    addMember,
    removeMember,
    deleteGroup,
  };
};

export const usePostComments = (postId: string) => {
  const { user } = useAuthContext();
  const [comments, setComments] = useState<PostComment[]>([]);
  const [loading, setLoading] = useState(true);

  const fetchComments = useCallback(async () => {
    try {
      const { data, error } = await supabase
        .from('post_comments')
        .select('*')
        .eq('post_id', postId)
        .order('created_at', { ascending: true });
      if (error) throw error;
      const rows = (data || []) as PostComment[];
      if (rows.length) {
        const authorIds = [...new Set(rows.map(c => c.author_id))];
        const { data: authors } = await supabase
          .from('public_profiles')
          .select('*')
          .in('id', authorIds);
        const map: Record<string, PublicProfile> = Object.fromEntries(
          (authors || []).map(a => [a.id, a])
        );
        rows.forEach(c => (c.author = map[c.author_id]));
      }
      setComments(rows);
    } catch (err) {
      console.error('❌ Error fetching comments:', err);
    } finally {
      setLoading(false);
    }
  }, [postId]);

  useEffect(() => {
    fetchComments();
  }, [fetchComments]);

  const addComment = async (content: string) => {
    if (!user || !content.trim()) return { success: false };
    const { error } = await supabase
      .from('post_comments')
      .insert({ post_id: postId, author_id: user.id, content: content.trim() });
    if (error) {
      console.error('❌ Error adding comment:', error);
      return { success: false, error: toUserMessage(error) };
    }
    await fetchComments();
    return { success: true };
  };

  const deleteComment = async (commentId: string) => {
    const { error } = await supabase.from('post_comments').delete().eq('id', commentId);
    if (error) return { success: false, error: toUserMessage(error) };
    setComments(prev => prev.filter(c => c.id !== commentId));
    return { success: true };
  };

  return { comments, loading, refetch: fetchComments, addComment, deleteComment };
};
