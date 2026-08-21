-- Mute was AsyncStorage-only (mobile/src/hooks/useMutedThreads.ts): it
-- suppresses the in-app unread badge but the server-side push triggers
-- (phase2j_push.sql) have no way to know a thread is muted, so muted
-- threads still fire OS push notifications. Add a muted_by array to both
-- conversation tables and check it in the push triggers; the client keeps
-- writing AsyncStorage too (fast local reads for badge counting) and now
-- also dual-writes here.

ALTER TABLE conversations ADD COLUMN IF NOT EXISTS muted_by uuid[] NOT NULL DEFAULT '{}';
ALTER TABLE dm_conversations ADD COLUMN IF NOT EXISTS muted_by uuid[] NOT NULL DEFAULT '{}';

CREATE OR REPLACE FUNCTION public.trg_push_message() RETURNS trigger
LANGUAGE plpgsql SECURITY DEFINER AS $$
DECLARE sender_name text; recipient_muted boolean;
BEGIN
  SELECT new.recipient_id = ANY(muted_by) INTO recipient_muted
    FROM public.conversations WHERE id = new.conversation_id;
  IF recipient_muted THEN RETURN new; END IF;
  SELECT coalesce(full_name, username) INTO sender_name FROM public.profiles WHERE id = new.sender_id;
  PERFORM public.fn_push(
    new.recipient_id,
    coalesce(sender_name, 'Нова порака'),
    CASE
      WHEN new.media_type = 'image' THEN 'Фотографија'
      WHEN new.media_type = 'audio' THEN 'Гласовна порака'
      WHEN new.media_type = 'video' THEN 'Видео'
      WHEN new.card IS NOT NULL THEN 'Сподели картичка'
      ELSE left(new.content, 120)
    END,
    jsonb_build_object('type','chat','conversation_id', new.conversation_id)
  );
  RETURN new;
END $$;

CREATE OR REPLACE FUNCTION public.trg_push_dm() RETURNS trigger
LANGUAGE plpgsql SECURITY DEFINER AS $$
DECLARE recipient uuid; sender_name text; recipient_muted boolean;
BEGIN
  SELECT
    CASE WHEN user_one = new.sender_id THEN user_two ELSE user_one END
    INTO recipient
    FROM public.dm_conversations WHERE id = new.conversation_id;
  IF recipient IS NULL THEN RETURN new; END IF;
  SELECT recipient = ANY(muted_by) INTO recipient_muted
    FROM public.dm_conversations WHERE id = new.conversation_id;
  IF recipient_muted THEN RETURN new; END IF;
  SELECT coalesce(full_name, username) INTO sender_name FROM public.profiles WHERE id = new.sender_id;
  PERFORM public.fn_push(
    recipient,
    coalesce(sender_name, 'Нова порака'),
    CASE
      WHEN new.media_type = 'image' THEN 'Фотографија'
      WHEN new.media_type = 'audio' THEN 'Гласовна порака'
      WHEN new.media_type = 'video' THEN 'Видео'
      ELSE left(new.content, 120)
    END,
    jsonb_build_object('type','dm','sender_id', new.sender_id)
  );
  RETURN new;
END $$;
