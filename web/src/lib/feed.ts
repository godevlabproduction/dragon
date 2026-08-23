/**
 * feed.ts · coach broadcast feed + group management.
 *
 * useCoachFeed()  · the coach's own broadcast posts (group_id IS NULL):
 *                   list, create (content + optional image_url), delete.
 * useGroups()     · list / create / delete groups and manage membership
 *                   (group_members: add / remove clients).
 * useClients()    · every client profile (is_trainer = false) for the member
 *                   picker.
 *
 * Same Supabase client + trainer RLS as the rest of the dashboard.
 */

import { useCallback, useEffect, useState } from 'react';
import { supabase } from '../services/supabase';
import { toUserMessage } from './errors';
import { useAuth } from '../contexts/AuthContext';

export interface CoachPost {
  id: string;
  author_id: string;
  group_id: string | null;
  content: string;
  image_url: string | null;
  /** Client posts start 'pending' until approved; coach posts are 'approved'. */
  status?: 'pending' | 'approved';
  created_at: string;
}

/** A client post waiting for approval, with the author's display name. */
export interface PendingPost extends CoachPost {
  author_name: string;
  group_name: string | null;
}

export interface CoachGroup {
  id: string;
  name: string;
  description: string | null;
  cover_url: string | null;
  created_by: string;
  created_at: string;
  member_count: number;
}

export interface ClientProfile {
  id: string;
  username: string;
  full_name: string | null;
  avatar_url: string | null;
}

type Result = { success: boolean; error?: string };

/** The coach's broadcast posts (not scoped to any group). */
export const useCoachFeed = () => {
  const { session } = useAuth();
  const coachId = session?.user?.id;
  const [posts, setPosts] = useState<CoachPost[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const fetchPosts = useCallback(async () => {
    if (!coachId) return;
    try {
      setError(null);
      const { data, error: fetchError } = await supabase
        .from('posts')
        .select('id, author_id, group_id, content, image_url, created_at')
        .eq('author_id', coachId)
        .is('group_id', null)
        .order('created_at', { ascending: false })
        .limit(100);
      if (fetchError) throw fetchError;
      setPosts((data ?? []) as CoachPost[]);
    } catch (err: any) {
      console.error('Грешка при вчитување на феедот:', err.message);
      setError(toUserMessage(err));
    } finally {
      setLoading(false);
    }
  }, [coachId]);

  useEffect(() => {
    fetchPosts();
  }, [fetchPosts]);

  const createPost = useCallback(
    async (content: string, imageUrl?: string): Promise<Result> => {
      const text = content.trim();
      if (!coachId || !text) return { success: false, error: 'Внесете содржина.' };
      const { error: insertError } = await supabase.from('posts').insert({
        author_id: coachId,
        group_id: null,
        content: text,
        image_url: imageUrl?.trim() || null,
      });
      if (insertError) {
        console.error('Грешка при објавување:', insertError.message);
        return { success: false, error: toUserMessage(insertError) };
      }
      await fetchPosts();
      return { success: true };
    },
    [coachId, fetchPosts]
  );

  const deletePost = useCallback(async (postId: string): Promise<Result> => {
    const { error: delError } = await supabase.from('posts').delete().eq('id', postId);
    if (delError) return { success: false, error: toUserMessage(delError) };
    setPosts((prev) => prev.filter((p) => p.id !== postId));
    return { success: true };
  }, []);

  return { posts, loading, error, refetch: fetchPosts, createPost, deletePost };
};

/**
 * Client posts with status 'pending' (the trainer's approval queue):
 * list, approve (status -> 'approved'), delete.
 */
export const usePendingPosts = () => {
  const { session } = useAuth();
  const coachId = session?.user?.id;
  const [posts, setPosts] = useState<PendingPost[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const fetchPending = useCallback(async () => {
    if (!coachId) return;
    try {
      setError(null);
      const { data, error: fetchError } = await supabase
        .from('posts')
        .select('id, author_id, group_id, content, image_url, status, created_at')
        .eq('status', 'pending')
        .neq('author_id', coachId)
        .order('created_at', { ascending: false })
        .limit(100);
      if (fetchError) throw fetchError;
      const rows = (data ?? []) as CoachPost[];

      const authorIds = [...new Set(rows.map((p) => p.author_id))];
      const groupIds = [...new Set(rows.map((p) => p.group_id).filter(Boolean))] as string[];
      const [{ data: authors }, { data: groups }] = await Promise.all([
        authorIds.length
          ? supabase.from('profiles').select('id, username, full_name').in('id', authorIds)
          : Promise.resolve({ data: [] as { id: string; username: string; full_name: string | null }[] }),
        groupIds.length
          ? supabase.from('groups').select('id, name').in('id', groupIds)
          : Promise.resolve({ data: [] as { id: string; name: string }[] }),
      ]);

      const nameMap: Record<string, string> = Object.fromEntries(
        (authors ?? []).map((a: any) => [a.id, a.full_name || a.username])
      );
      const groupMap: Record<string, string> = Object.fromEntries(
        (groups ?? []).map((g: any) => [g.id, g.name])
      );
      setPosts(
        rows.map((p) => ({
          ...p,
          author_name: nameMap[p.author_id] ?? 'Клиент',
          group_name: p.group_id ? groupMap[p.group_id] ?? null : null,
        }))
      );
    } catch (err: any) {
      console.error('Грешка при вчитување на објавите за одобрување:', err.message);
      setError(toUserMessage(err));
    } finally {
      setLoading(false);
    }
  }, [coachId]);

  useEffect(() => {
    fetchPending();
  }, [fetchPending]);

  const approvePost = useCallback(async (postId: string): Promise<Result> => {
    const { data, error: updError } = await supabase
      .from('posts')
      .update({ status: 'approved' })
      .eq('id', postId)
      .select('id');
    // `.select()` exposes silent RLS misses · 0 rows means nothing changed.
    if (updError || !data?.length) {
      return { success: false, error: toUserMessage(updError, 'Ажурирањето не е дозволено.') };
    }
    setPosts((prev) => prev.filter((p) => p.id !== postId));
    return { success: true };
  }, []);

  const rejectPost = useCallback(async (postId: string): Promise<Result> => {
    const { error: delError } = await supabase.from('posts').delete().eq('id', postId);
    if (delError) return { success: false, error: toUserMessage(delError) };
    setPosts((prev) => prev.filter((p) => p.id !== postId));
    return { success: true };
  }, []);

  return { posts, loading, error, refetch: fetchPending, approvePost, rejectPost };
};

/** Coach groups + membership management. */
export const useGroups = () => {
  const { session } = useAuth();
  const coachId = session?.user?.id;
  const [groups, setGroups] = useState<CoachGroup[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const fetchGroups = useCallback(async () => {
    if (!coachId) return;
    try {
      setError(null);
      const { data, error: fetchError } = await supabase
        .from('groups')
        .select('id, name, description, cover_url, created_by, created_at')
        .order('created_at', { ascending: false });
      if (fetchError) throw fetchError;
      const rows = (data ?? []) as Omit<CoachGroup, 'member_count'>[];

      const counts: Record<string, number> = {};
      if (rows.length) {
        const { data: members } = await supabase
          .from('group_members')
          .select('group_id')
          .in('group_id', rows.map((g) => g.id));
        (members ?? []).forEach((m: any) => {
          counts[m.group_id] = (counts[m.group_id] || 0) + 1;
        });
      }
      setGroups(rows.map((g) => ({ ...g, member_count: counts[g.id] || 0 })));
    } catch (err: any) {
      console.error('Грешка при вчитување на групите:', err.message);
      setError(toUserMessage(err));
    } finally {
      setLoading(false);
    }
  }, [coachId]);

  useEffect(() => {
    fetchGroups();
  }, [fetchGroups]);

  const createGroup = useCallback(
    async (name: string, description?: string): Promise<Result> => {
      const trimmed = name.trim();
      if (!coachId || !trimmed) return { success: false, error: 'Внесете име на групата.' };
      const { error: insertError } = await supabase
        .from('groups')
        .insert({ name: trimmed, description: description?.trim() || null, created_by: coachId });
      if (insertError) return { success: false, error: toUserMessage(insertError) };
      await fetchGroups();
      return { success: true };
    },
    [coachId, fetchGroups]
  );

  const deleteGroup = useCallback(
    async (groupId: string): Promise<Result> => {
      const { error: delError } = await supabase.from('groups').delete().eq('id', groupId);
      if (delError) return { success: false, error: toUserMessage(delError) };
      setGroups((prev) => prev.filter((g) => g.id !== groupId));
      return { success: true };
    },
    []
  );

  const fetchMembers = useCallback(async (groupId: string): Promise<ClientProfile[]> => {
    const { data: rows } = await supabase.from('group_members').select('user_id').eq('group_id', groupId);
    if (!rows?.length) return [];
    const { data: profiles } = await supabase
      .from('profiles')
      .select('id, username, full_name, avatar_url')
      .in('id', rows.map((r: any) => r.user_id));
    return (profiles ?? []) as ClientProfile[];
  }, []);

  const addMember = useCallback(
    async (groupId: string, userId: string): Promise<Result> => {
      const { error: insErr } = await supabase.from('group_members').insert({ group_id: groupId, user_id: userId });
      if (insErr && insErr.code !== '23505') return { success: false, error: toUserMessage(insErr) };
      await fetchGroups();
      return { success: true };
    },
    [fetchGroups]
  );

  const removeMember = useCallback(
    async (groupId: string, userId: string): Promise<Result> => {
      const { error: delErr } = await supabase
        .from('group_members')
        .delete()
        .eq('group_id', groupId)
        .eq('user_id', userId);
      if (delErr) return { success: false, error: toUserMessage(delErr) };
      await fetchGroups();
      return { success: true };
    },
    [fetchGroups]
  );

  return {
    groups,
    loading,
    error,
    refetch: fetchGroups,
    createGroup,
    deleteGroup,
    fetchMembers,
    addMember,
    removeMember,
  };
};

/** All client profiles (is_trainer = false), for the group member picker. */
export const useClients = () => {
  const [clients, setClients] = useState<ClientProfile[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let active = true;
    const load = async () => {
      const { data, error } = await supabase
        .from('profiles')
        .select('id, username, full_name, avatar_url')
        .eq('is_trainer', false)
        .order('full_name', { ascending: true, nullsFirst: false });
      if (!active) return;
      if (error) console.error('Грешка при вчитување на клиентите:', error.message);
      setClients((data ?? []) as ClientProfile[]);
      setLoading(false);
    };
    void load();
    return () => {
      active = false;
    };
  }, []);

  return { clients, loading };
};
