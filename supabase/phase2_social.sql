-- ============================================================
-- DRAGON — PHASE 2: SOCIAL LAYER
-- ============================================================
-- Friends + friend DMs, coach public feed, groups with posts /
-- likes / comments, activity notifications, public mini-profiles.
--
-- Run AFTER new_project_setup.sql. Re-runnable (IF NOT EXISTS /
-- OR REPLACE / DROP POLICY IF EXISTS everywhere).
-- ============================================================

-- ============================================================
-- PROFILES: privacy toggle for mini-profile stats
-- ============================================================

ALTER TABLE profiles ADD COLUMN IF NOT EXISTS share_progress BOOLEAN NOT NULL DEFAULT true;
COMMENT ON COLUMN profiles.share_progress IS 'Show workout count / weight trend on the public mini-profile';

-- ============================================================
-- PUBLIC PROFILES VIEW
-- ============================================================
-- profiles RLS is own-row + trainer only; the social layer needs
-- everyone to see usernames/avatars. A definer view exposes ONLY
-- the safe columns (no email, no subscription).

CREATE OR REPLACE VIEW public_profiles AS
SELECT id, username, full_name, avatar_url, is_trainer, created_at
FROM profiles;

REVOKE ALL ON public_profiles FROM anon, authenticated;
GRANT SELECT ON public_profiles TO authenticated;

-- ============================================================
-- TABLES
-- ============================================================

-- ---------- friendships ----------
CREATE TABLE IF NOT EXISTS friendships (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  requester_id UUID NOT NULL REFERENCES profiles(id) ON DELETE CASCADE,
  addressee_id UUID NOT NULL REFERENCES profiles(id) ON DELETE CASCADE,
  status TEXT NOT NULL DEFAULT 'pending' CHECK (status IN ('pending', 'accepted')),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  responded_at TIMESTAMPTZ,
  CHECK (requester_id <> addressee_id)
);

-- one row per pair regardless of direction
CREATE UNIQUE INDEX IF NOT EXISTS idx_friendships_pair
ON friendships (LEAST(requester_id, addressee_id), GREATEST(requester_id, addressee_id));
CREATE INDEX IF NOT EXISTS idx_friendships_addressee ON friendships(addressee_id, status);
CREATE INDEX IF NOT EXISTS idx_friendships_requester ON friendships(requester_id, status);

-- ---------- friend DMs ----------
-- Separate from coach chat (conversations/messages): different
-- policies, different UX, no unread-counter columns (computed).
CREATE TABLE IF NOT EXISTS dm_conversations (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  user_one UUID NOT NULL REFERENCES profiles(id) ON DELETE CASCADE,
  user_two UUID NOT NULL REFERENCES profiles(id) ON DELETE CASCADE,
  last_message_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  CHECK (user_one < user_two),
  UNIQUE (user_one, user_two)
);

CREATE INDEX IF NOT EXISTS idx_dm_conversations_one ON dm_conversations(user_one, last_message_at DESC);
CREATE INDEX IF NOT EXISTS idx_dm_conversations_two ON dm_conversations(user_two, last_message_at DESC);

CREATE TABLE IF NOT EXISTS dm_messages (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  conversation_id UUID NOT NULL REFERENCES dm_conversations(id) ON DELETE CASCADE,
  sender_id UUID NOT NULL REFERENCES profiles(id) ON DELETE CASCADE,
  content TEXT NOT NULL CHECK (char_length(content) > 0),
  read_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_dm_messages_conversation ON dm_messages(conversation_id, created_at DESC);

-- ---------- groups ----------
CREATE TABLE IF NOT EXISTS groups (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  name TEXT NOT NULL CHECK (char_length(name) BETWEEN 1 AND 80),
  description TEXT,
  cover_url TEXT,
  created_by UUID NOT NULL REFERENCES profiles(id) ON DELETE CASCADE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS group_members (
  group_id UUID NOT NULL REFERENCES groups(id) ON DELETE CASCADE,
  user_id UUID NOT NULL REFERENCES profiles(id) ON DELETE CASCADE,
  joined_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  PRIMARY KEY (group_id, user_id)
);

CREATE INDEX IF NOT EXISTS idx_group_members_user ON group_members(user_id);

-- ---------- posts ----------
-- group_id NULL  = coach public post (visible to everyone)
-- group_id set   = group post (visible to that group's members)
CREATE TABLE IF NOT EXISTS posts (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  author_id UUID NOT NULL REFERENCES profiles(id) ON DELETE CASCADE,
  group_id UUID REFERENCES groups(id) ON DELETE CASCADE,
  content TEXT NOT NULL DEFAULT '',
  image_url TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  CHECK (char_length(content) > 0 OR image_url IS NOT NULL)
);

CREATE INDEX IF NOT EXISTS idx_posts_group ON posts(group_id, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_posts_coach_feed ON posts(created_at DESC) WHERE group_id IS NULL;
CREATE INDEX IF NOT EXISTS idx_posts_author ON posts(author_id, created_at DESC);

-- ---------- likes / comments ----------
CREATE TABLE IF NOT EXISTS post_likes (
  post_id UUID NOT NULL REFERENCES posts(id) ON DELETE CASCADE,
  user_id UUID NOT NULL REFERENCES profiles(id) ON DELETE CASCADE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  PRIMARY KEY (post_id, user_id)
);

CREATE TABLE IF NOT EXISTS post_comments (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  post_id UUID NOT NULL REFERENCES posts(id) ON DELETE CASCADE,
  author_id UUID NOT NULL REFERENCES profiles(id) ON DELETE CASCADE,
  content TEXT NOT NULL CHECK (char_length(content) > 0),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_post_comments_post ON post_comments(post_id, created_at);

-- ---------- notifications ----------
-- Rows are written ONLY by SECURITY DEFINER triggers below; the
-- app just reads and marks read.
CREATE TABLE IF NOT EXISTS notifications (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  user_id UUID NOT NULL REFERENCES profiles(id) ON DELETE CASCADE,
  actor_id UUID NOT NULL REFERENCES profiles(id) ON DELETE CASCADE,
  type TEXT NOT NULL CHECK (type IN ('friend_request', 'friend_accept', 'post_like', 'post_comment', 'coach_post', 'group_post')),
  post_id UUID REFERENCES posts(id) ON DELETE CASCADE,
  group_id UUID REFERENCES groups(id) ON DELETE CASCADE,
  read BOOLEAN NOT NULL DEFAULT false,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_notifications_user ON notifications(user_id, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_notifications_unread ON notifications(user_id) WHERE read = false;

-- ============================================================
-- SECURITY DEFINER HELPERS (avoid RLS recursion)
-- ============================================================

CREATE OR REPLACE FUNCTION public.is_group_member(gid UUID)
RETURNS BOOLEAN LANGUAGE sql SECURITY DEFINER STABLE AS $$
  SELECT EXISTS (
    SELECT 1 FROM group_members
    WHERE group_id = gid AND user_id = auth.uid()
  );
$$;

CREATE OR REPLACE FUNCTION public.are_friends(a UUID, b UUID)
RETURNS BOOLEAN LANGUAGE sql SECURITY DEFINER STABLE AS $$
  SELECT EXISTS (
    SELECT 1 FROM friendships
    WHERE status = 'accepted'
      AND LEAST(requester_id, addressee_id) = LEAST(a, b)
      AND GREATEST(requester_id, addressee_id) = GREATEST(a, b)
  );
$$;

CREATE OR REPLACE FUNCTION public.can_see_post(pid UUID)
RETURNS BOOLEAN LANGUAGE sql SECURITY DEFINER STABLE AS $$
  SELECT EXISTS (
    SELECT 1 FROM posts p
    WHERE p.id = pid
      AND (p.group_id IS NULL OR public.is_group_member(p.group_id) OR public.is_trainer())
  );
$$;

CREATE OR REPLACE FUNCTION public.is_dm_participant(cid UUID)
RETURNS BOOLEAN LANGUAGE sql SECURITY DEFINER STABLE AS $$
  SELECT EXISTS (
    SELECT 1 FROM dm_conversations
    WHERE id = cid AND auth.uid() IN (user_one, user_two)
  );
$$;

-- ============================================================
-- ROW LEVEL SECURITY
-- ============================================================

ALTER TABLE friendships ENABLE ROW LEVEL SECURITY;
ALTER TABLE dm_conversations ENABLE ROW LEVEL SECURITY;
ALTER TABLE dm_messages ENABLE ROW LEVEL SECURITY;
ALTER TABLE groups ENABLE ROW LEVEL SECURITY;
ALTER TABLE group_members ENABLE ROW LEVEL SECURITY;
ALTER TABLE posts ENABLE ROW LEVEL SECURITY;
ALTER TABLE post_likes ENABLE ROW LEVEL SECURITY;
ALTER TABLE post_comments ENABLE ROW LEVEL SECURITY;
ALTER TABLE notifications ENABLE ROW LEVEL SECURITY;

-- ---------- friendships ----------
DROP POLICY IF EXISTS "friendships_select_involved" ON friendships;
CREATE POLICY "friendships_select_involved"
ON friendships FOR SELECT
USING (auth.uid() IN (requester_id, addressee_id));

DROP POLICY IF EXISTS "friendships_insert_requester" ON friendships;
CREATE POLICY "friendships_insert_requester"
ON friendships FOR INSERT
WITH CHECK (auth.uid() = requester_id AND status = 'pending');

-- only the addressee can accept
DROP POLICY IF EXISTS "friendships_update_addressee" ON friendships;
CREATE POLICY "friendships_update_addressee"
ON friendships FOR UPDATE
USING (auth.uid() = addressee_id);

-- either side can decline / cancel / unfriend
DROP POLICY IF EXISTS "friendships_delete_involved" ON friendships;
CREATE POLICY "friendships_delete_involved"
ON friendships FOR DELETE
USING (auth.uid() IN (requester_id, addressee_id));

-- ---------- dm_conversations ----------
DROP POLICY IF EXISTS "dm_conversations_select_participant" ON dm_conversations;
CREATE POLICY "dm_conversations_select_participant"
ON dm_conversations FOR SELECT
USING (auth.uid() IN (user_one, user_two));

DROP POLICY IF EXISTS "dm_conversations_insert_friends" ON dm_conversations;
CREATE POLICY "dm_conversations_insert_friends"
ON dm_conversations FOR INSERT
WITH CHECK (
  auth.uid() IN (user_one, user_two)
  AND public.are_friends(user_one, user_two)
);

DROP POLICY IF EXISTS "dm_conversations_update_participant" ON dm_conversations;
CREATE POLICY "dm_conversations_update_participant"
ON dm_conversations FOR UPDATE
USING (auth.uid() IN (user_one, user_two));

-- ---------- dm_messages ----------
DROP POLICY IF EXISTS "dm_messages_select_participant" ON dm_messages;
CREATE POLICY "dm_messages_select_participant"
ON dm_messages FOR SELECT
USING (public.is_dm_participant(conversation_id));

DROP POLICY IF EXISTS "dm_messages_insert_participant" ON dm_messages;
CREATE POLICY "dm_messages_insert_participant"
ON dm_messages FOR INSERT
WITH CHECK (auth.uid() = sender_id AND public.is_dm_participant(conversation_id));

-- recipient marks messages read
DROP POLICY IF EXISTS "dm_messages_update_participant" ON dm_messages;
CREATE POLICY "dm_messages_update_participant"
ON dm_messages FOR UPDATE
USING (public.is_dm_participant(conversation_id));

-- ---------- groups ----------
DROP POLICY IF EXISTS "groups_select_member_or_trainer" ON groups;
CREATE POLICY "groups_select_member_or_trainer"
ON groups FOR SELECT
USING (public.is_group_member(id) OR public.is_trainer());

DROP POLICY IF EXISTS "groups_insert_trainer" ON groups;
CREATE POLICY "groups_insert_trainer"
ON groups FOR INSERT
WITH CHECK (public.is_trainer() AND created_by = auth.uid());

DROP POLICY IF EXISTS "groups_update_trainer" ON groups;
CREATE POLICY "groups_update_trainer"
ON groups FOR UPDATE
USING (public.is_trainer());

DROP POLICY IF EXISTS "groups_delete_trainer" ON groups;
CREATE POLICY "groups_delete_trainer"
ON groups FOR DELETE
USING (public.is_trainer());

-- ---------- group_members ----------
DROP POLICY IF EXISTS "group_members_select_visible" ON group_members;
CREATE POLICY "group_members_select_visible"
ON group_members FOR SELECT
USING (
  user_id = auth.uid()
  OR public.is_group_member(group_id)
  OR public.is_trainer()
);

DROP POLICY IF EXISTS "group_members_insert_trainer" ON group_members;
CREATE POLICY "group_members_insert_trainer"
ON group_members FOR INSERT
WITH CHECK (public.is_trainer());

DROP POLICY IF EXISTS "group_members_delete_trainer" ON group_members;
CREATE POLICY "group_members_delete_trainer"
ON group_members FOR DELETE
USING (public.is_trainer());

-- ---------- posts ----------
DROP POLICY IF EXISTS "posts_select_visible" ON posts;
CREATE POLICY "posts_select_visible"
ON posts FOR SELECT
USING (
  group_id IS NULL
  OR public.is_group_member(group_id)
  OR public.is_trainer()
);

DROP POLICY IF EXISTS "posts_insert_author" ON posts;
CREATE POLICY "posts_insert_author"
ON posts FOR INSERT
WITH CHECK (
  author_id = auth.uid()
  AND (
    -- public coach post
    (group_id IS NULL AND public.is_trainer())
    -- group post by a member (or the trainer)
    OR (group_id IS NOT NULL AND (public.is_group_member(group_id) OR public.is_trainer()))
  )
);

DROP POLICY IF EXISTS "posts_delete_author_or_trainer" ON posts;
CREATE POLICY "posts_delete_author_or_trainer"
ON posts FOR DELETE
USING (author_id = auth.uid() OR public.is_trainer());

-- ---------- post_likes ----------
DROP POLICY IF EXISTS "post_likes_select_visible" ON post_likes;
CREATE POLICY "post_likes_select_visible"
ON post_likes FOR SELECT
USING (public.can_see_post(post_id));

DROP POLICY IF EXISTS "post_likes_insert_own" ON post_likes;
CREATE POLICY "post_likes_insert_own"
ON post_likes FOR INSERT
WITH CHECK (user_id = auth.uid() AND public.can_see_post(post_id));

DROP POLICY IF EXISTS "post_likes_delete_own" ON post_likes;
CREATE POLICY "post_likes_delete_own"
ON post_likes FOR DELETE
USING (user_id = auth.uid());

-- ---------- post_comments ----------
DROP POLICY IF EXISTS "post_comments_select_visible" ON post_comments;
CREATE POLICY "post_comments_select_visible"
ON post_comments FOR SELECT
USING (public.can_see_post(post_id));

DROP POLICY IF EXISTS "post_comments_insert_own" ON post_comments;
CREATE POLICY "post_comments_insert_own"
ON post_comments FOR INSERT
WITH CHECK (author_id = auth.uid() AND public.can_see_post(post_id));

DROP POLICY IF EXISTS "post_comments_delete_author_or_trainer" ON post_comments;
CREATE POLICY "post_comments_delete_author_or_trainer"
ON post_comments FOR DELETE
USING (author_id = auth.uid() OR public.is_trainer());

-- ---------- notifications ----------
DROP POLICY IF EXISTS "notifications_select_own" ON notifications;
CREATE POLICY "notifications_select_own"
ON notifications FOR SELECT
USING (user_id = auth.uid());

DROP POLICY IF EXISTS "notifications_update_own" ON notifications;
CREATE POLICY "notifications_update_own"
ON notifications FOR UPDATE
USING (user_id = auth.uid());

DROP POLICY IF EXISTS "notifications_delete_own" ON notifications;
CREATE POLICY "notifications_delete_own"
ON notifications FOR DELETE
USING (user_id = auth.uid());

-- ============================================================
-- NOTIFICATION TRIGGERS (SECURITY DEFINER — bypass RLS to write)
-- ============================================================

CREATE OR REPLACE FUNCTION public.notify_friend_request()
RETURNS TRIGGER LANGUAGE plpgsql SECURITY DEFINER AS $$
BEGIN
  INSERT INTO notifications (user_id, actor_id, type)
  VALUES (NEW.addressee_id, NEW.requester_id, 'friend_request');
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_notify_friend_request ON friendships;
CREATE TRIGGER trg_notify_friend_request
AFTER INSERT ON friendships
FOR EACH ROW EXECUTE FUNCTION public.notify_friend_request();

CREATE OR REPLACE FUNCTION public.notify_friend_accept()
RETURNS TRIGGER LANGUAGE plpgsql SECURITY DEFINER AS $$
BEGIN
  IF OLD.status = 'pending' AND NEW.status = 'accepted' THEN
    INSERT INTO notifications (user_id, actor_id, type)
    VALUES (NEW.requester_id, NEW.addressee_id, 'friend_accept');
  END IF;
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_notify_friend_accept ON friendships;
CREATE TRIGGER trg_notify_friend_accept
AFTER UPDATE ON friendships
FOR EACH ROW EXECUTE FUNCTION public.notify_friend_accept();

CREATE OR REPLACE FUNCTION public.notify_post_like()
RETURNS TRIGGER LANGUAGE plpgsql SECURITY DEFINER AS $$
DECLARE
  post_author UUID;
BEGIN
  SELECT author_id INTO post_author FROM posts WHERE id = NEW.post_id;
  IF post_author IS NOT NULL AND post_author <> NEW.user_id THEN
    INSERT INTO notifications (user_id, actor_id, type, post_id)
    VALUES (post_author, NEW.user_id, 'post_like', NEW.post_id);
  END IF;
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_notify_post_like ON post_likes;
CREATE TRIGGER trg_notify_post_like
AFTER INSERT ON post_likes
FOR EACH ROW EXECUTE FUNCTION public.notify_post_like();

CREATE OR REPLACE FUNCTION public.notify_post_comment()
RETURNS TRIGGER LANGUAGE plpgsql SECURITY DEFINER AS $$
DECLARE
  post_author UUID;
BEGIN
  SELECT author_id INTO post_author FROM posts WHERE id = NEW.post_id;
  IF post_author IS NOT NULL AND post_author <> NEW.author_id THEN
    INSERT INTO notifications (user_id, actor_id, type, post_id)
    VALUES (post_author, NEW.author_id, 'post_comment', NEW.post_id);
  END IF;
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_notify_post_comment ON post_comments;
CREATE TRIGGER trg_notify_post_comment
AFTER INSERT ON post_comments
FOR EACH ROW EXECUTE FUNCTION public.notify_post_comment();

CREATE OR REPLACE FUNCTION public.notify_new_post()
RETURNS TRIGGER LANGUAGE plpgsql SECURITY DEFINER AS $$
BEGIN
  IF NEW.group_id IS NULL THEN
    -- coach post: notify every client
    INSERT INTO notifications (user_id, actor_id, type, post_id)
    SELECT p.id, NEW.author_id, 'coach_post', NEW.id
    FROM profiles p
    WHERE p.is_trainer = false AND p.id <> NEW.author_id;
  ELSE
    -- group post: notify the other members
    INSERT INTO notifications (user_id, actor_id, type, post_id, group_id)
    SELECT gm.user_id, NEW.author_id, 'group_post', NEW.id, NEW.group_id
    FROM group_members gm
    WHERE gm.group_id = NEW.group_id AND gm.user_id <> NEW.author_id;
  END IF;
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_notify_new_post ON posts;
CREATE TRIGGER trg_notify_new_post
AFTER INSERT ON posts
FOR EACH ROW EXECUTE FUNCTION public.notify_new_post();

-- keep DM thread ordering fresh
CREATE OR REPLACE FUNCTION public.touch_dm_conversation()
RETURNS TRIGGER LANGUAGE plpgsql SECURITY DEFINER AS $$
BEGIN
  UPDATE dm_conversations SET last_message_at = NEW.created_at WHERE id = NEW.conversation_id;
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_touch_dm_conversation ON dm_messages;
CREATE TRIGGER trg_touch_dm_conversation
AFTER INSERT ON dm_messages
FOR EACH ROW EXECUTE FUNCTION public.touch_dm_conversation();

-- ============================================================
-- RPCs
-- ============================================================

-- username / name search (excludes self), safe columns only
CREATE OR REPLACE FUNCTION public.search_profiles(q TEXT)
RETURNS TABLE (id UUID, username TEXT, full_name TEXT, avatar_url TEXT, is_trainer BOOLEAN)
LANGUAGE sql SECURITY DEFINER STABLE AS $$
  SELECT p.id, p.username, p.full_name, p.avatar_url, p.is_trainer
  FROM profiles p
  WHERE p.id <> auth.uid()
    AND (p.username ILIKE '%' || q || '%' OR p.full_name ILIKE '%' || q || '%')
  ORDER BY p.username
  LIMIT 20;
$$;

-- public mini-profile: basics always; stats only if share_progress
CREATE OR REPLACE FUNCTION public.get_mini_profile(target UUID)
RETURNS JSONB LANGUAGE plpgsql SECURITY DEFINER STABLE AS $$
DECLARE
  prof RECORD;
  result JSONB;
  fr RECORD;
  friendship_status TEXT := 'none';
  friendship_direction TEXT := NULL;
BEGIN
  SELECT id, username, full_name, avatar_url, is_trainer, created_at, share_progress
  INTO prof FROM profiles WHERE id = target;
  IF NOT FOUND THEN RETURN NULL; END IF;

  SELECT * INTO fr FROM friendships
  WHERE LEAST(requester_id, addressee_id) = LEAST(target, auth.uid())
    AND GREATEST(requester_id, addressee_id) = GREATEST(target, auth.uid());
  IF FOUND THEN
    friendship_status := fr.status;
    friendship_direction := CASE WHEN fr.requester_id = auth.uid() THEN 'outgoing' ELSE 'incoming' END;
  END IF;

  result := jsonb_build_object(
    'id', prof.id,
    'username', prof.username,
    'full_name', prof.full_name,
    'avatar_url', prof.avatar_url,
    'is_trainer', prof.is_trainer,
    'member_since', prof.created_at,
    'friendship_status', friendship_status,
    'friendship_direction', friendship_direction,
    'friends_count', (
      SELECT COUNT(*) FROM friendships
      WHERE status = 'accepted' AND target IN (requester_id, addressee_id)
    ),
    'share_progress', prof.share_progress
  );

  IF prof.share_progress THEN
    result := result || jsonb_build_object(
      'workouts_count', (
        SELECT COUNT(*) FROM workout_logs
        WHERE user_id = target AND completed_at IS NOT NULL
      ),
      'weight_delta_kg', (
        SELECT ROUND((last.weight_kg - first.weight_kg)::numeric, 1)
        FROM (SELECT weight_kg FROM progress_entries WHERE user_id = target ORDER BY date ASC LIMIT 1) first,
             (SELECT weight_kg FROM progress_entries WHERE user_id = target ORDER BY date DESC LIMIT 1) last
      )
    );
  END IF;

  RETURN result;
END;
$$;

-- ============================================================
-- REALTIME
-- ============================================================

DO $$
BEGIN
  BEGIN
    ALTER PUBLICATION supabase_realtime ADD TABLE dm_messages;
  EXCEPTION WHEN duplicate_object THEN NULL;
  END;
  BEGIN
    ALTER PUBLICATION supabase_realtime ADD TABLE notifications;
  EXCEPTION WHEN duplicate_object THEN NULL;
  END;
END $$;

-- ============================================================
-- STORAGE: feed images (public bucket, own-folder writes)
-- ============================================================

INSERT INTO storage.buckets (id, name, public)
VALUES ('feed-images', 'feed-images', true)
ON CONFLICT (id) DO NOTHING;

DROP POLICY IF EXISTS "feed_images_insert_own_folder" ON storage.objects;
CREATE POLICY "feed_images_insert_own_folder"
ON storage.objects FOR INSERT
WITH CHECK (
  bucket_id = 'feed-images'
  AND auth.uid()::text = (storage.foldername(name))[1]
);

DROP POLICY IF EXISTS "feed_images_read_all" ON storage.objects;
CREATE POLICY "feed_images_read_all"
ON storage.objects FOR SELECT
USING (bucket_id = 'feed-images');

DROP POLICY IF EXISTS "feed_images_delete_own_or_trainer" ON storage.objects;
CREATE POLICY "feed_images_delete_own_or_trainer"
ON storage.objects FOR DELETE
USING (
  bucket_id = 'feed-images'
  AND (auth.uid()::text = (storage.foldername(name))[1] OR public.is_trainer())
);
