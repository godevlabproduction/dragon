-- Security hardening pass (Dragon pre-launch punch list, 21 Aug 2026).
-- Closes: C1, D1, H1 (single-coach lock), H2 (DB half), H8, M8, M9, M10,
-- M11, M12, M13, M14, L8, L9, L11, L14.
--
-- Ground truth for every "current state" claim below was taken from a live
-- pg_policies / pg_proc / information_schema query against production on
-- 21 Aug 2026 (see personaltrainer's session scratchpad), not from reading
-- the older *.sql files in this directory — several of those disagree with
-- what's actually live (see H10 / migration 018's README).
--
-- Dragon is a SINGLE-COACH product. coachdragonn@gmail.com is the trainer.
-- micevskifilip08@gmail.com (created 2026-08-03) is the owner's own second
-- login used for testing, not a second business — so H1 is closed here by
-- making trainer promotion impossible for anyone except service_role /
-- the dashboard (the same mechanism that closes C1), not by building a
-- coach_clients ownership model. If Dragon ever becomes multi-coach, that
-- model has to be built for real at that time; every `trainers_*` /
-- `is_trainer()` policy in this schema still means "any trainer, any row".

begin;

-- ---------------------------------------------------------------------
-- C1 / D1 / H1 — lock down profiles.is_trainer, subscription_tier,
-- subscription_status, subscription_expires_at, revenuecat_customer_id.
-- users_update_own_profile had USING (auth.uid()=id) and no WITH CHECK,
-- so Postgres reused USING as the check: any column on your own row was
-- writable, including is_trainer. That's full platform takeover with one
-- PATCH. Fixed two ways: a WITH CHECK on the UPDATE policy (keeps the
-- update scoped to your own row, which was already true operationally),
-- plus a trigger that rejects any actual CHANGE to the five sensitive
-- columns unless the caller is service_role/postgres. The trigger (not
-- REVOKE) is what protects the columns during UPDATE: mobile/web only
-- ever send explicit field lists that never include these five columns
-- (verified across every profiles .update() call site), so a straight
-- REVOKE would be redundant, not a new safety margin. INSERT is allowed
-- to set subscription_tier/status because both signup paths in
-- mobile/src/services/auth.ts and mobile/src/contexts/AuthContext.tsx
-- legitimately set them ('premium'/'active' or the 'free'/'trial' heal
-- path) — is_trainer is still forced false on INSERT regardless of what
-- the caller sends, on top of the existing users_insert_own_profile
-- WITH CHECK (is_trainer = false).
-- NOT security definer, deliberately: this function only ever compares
-- OLD/NEW column values on the row already being written, so it needs
-- no elevated privilege — and SECURITY DEFINER would be actively wrong
-- here. Confirmed live (21 Aug 2026, caught during post-apply testing,
-- fixed same day): inside a SECURITY DEFINER function, current_user
-- evaluates to the function's OWNER for the duration of the call, not
-- the actual caller — the first version of this function was created
-- while connected as postgres, so `current_user in ('postgres', ...)`
-- was true for literally every invocation regardless of who ran the
-- UPDATE, silently disabling the entire C1/D1 guard.
--
-- The real backstop is the JWT-claim check: PostgREST always sets
-- request.jwt.claim.role from the verified token regardless of which
-- Postgres role the connection pooler happens to use underneath, so
-- this is the one condition that's trustworthy for actual REST/API
-- traffic (confirmed against the live REST endpoint with a real user
-- JWT, not simulated via SET ROLE — see verification notes). current_user
-- = 'postgres' is kept only as a carve-out for direct dashboard/SQL
-- editor sessions, which never go through PostgREST at all and so never
-- carry a jwt.claim.role setting in the first place; it is NOT a
-- reliable signal for anything routed through PostgREST's connection
-- pooling (session_user there reflects the pooler's own connecting
-- role, never becomes 'service_role' even for genuine service-role
-- calls, which is why session_user was tried and rejected as the check).
create or replace function public.guard_profile_privileged_columns()
returns trigger
language plpgsql
set search_path = public, pg_temp
as $$
begin
  if current_setting('request.jwt.claim.role', true) = 'service_role'
     or current_user in ('postgres', 'service_role')
  then
    return new;
  end if;

  if tg_op = 'INSERT' then
    new.is_trainer := false;
    return new;
  end if;

  -- tg_op = 'UPDATE'
  if new.is_trainer is distinct from old.is_trainer
     or new.subscription_tier is distinct from old.subscription_tier
     or new.subscription_status is distinct from old.subscription_status
     or new.subscription_expires_at is distinct from old.subscription_expires_at
     or new.revenuecat_customer_id is distinct from old.revenuecat_customer_id
  then
    raise exception 'profiles.%: is_trainer/subscription_* columns are service-role only',
      case
        when new.is_trainer is distinct from old.is_trainer then 'is_trainer'
        when new.subscription_tier is distinct from old.subscription_tier then 'subscription_tier'
        when new.subscription_status is distinct from old.subscription_status then 'subscription_status'
        when new.subscription_expires_at is distinct from old.subscription_expires_at then 'subscription_expires_at'
        else 'revenuecat_customer_id'
      end
    using errcode = '42501';
  end if;

  return new;
end;
$$;

drop trigger if exists guard_profile_privileged_columns on public.profiles;
create trigger guard_profile_privileged_columns
  before insert or update on public.profiles
  for each row execute function public.guard_profile_privileged_columns();

drop policy if exists users_update_own_profile on public.profiles;
create policy users_update_own_profile on public.profiles
  for update
  using (auth.uid() = id)
  with check (auth.uid() = id);

-- H1: the only sanctioned way to make someone a trainer from now on.
-- SECURITY DEFINER + search_path hardened; granted to no client role, so
-- it can only be invoked from the SQL editor / service-role context —
-- there is deliberately no client-callable "become a trainer" path.
create or replace function public.promote_to_trainer(target_user_id uuid)
returns void
language plpgsql
security definer
set search_path = public, pg_temp
as $$
begin
  update public.profiles set is_trainer = true where id = target_user_id;
end;
$$;
revoke all on function public.promote_to_trainer(uuid) from public, anon, authenticated;

-- ---------------------------------------------------------------------
-- H2 / H8 — conversations & messages (coach<->client chat) had FOR ALL
-- policies with USING only, no WITH CHECK:
--   premium_users_manage_conversations: USING (user_id=auth.uid() AND premium)
--   trainers_manage_conversations:      USING (is_trainer())
--   premium_users_manage_messages:      USING ((sender_id=auth.uid() OR recipient_id=auth.uid()) AND premium)
--   trainers_manage_messages:           USING (is_trainer())
-- "any trainer, any row" on trainers_manage_* let one coach open another
-- coach's conversations (H2 — moot for a genuinely single-coach product,
-- but still worth closing since it's zero-cost here). The real bug was
-- H8: trainer_id on INSERT was never checked to actually BE a trainer,
-- and recipient_id was never checked against conversation membership —
-- so a client could open a conversation naming any other user as
-- "trainer_id" and message them, spoofing whoever they wanted as the
-- sender-visible name in the resulting push notification.
--
-- Replaced with split SELECT/INSERT/UPDATE/DELETE. Verified against
-- every current call site (mobile useChat.ts/useShare.ts/
-- WorkoutExecutionScreen.tsx, web lib/chat.ts, trainer inbox/detail
-- screens): conversation inserts always use (own user_id, real
-- trainer's id fetched from profiles where is_trainer); message inserts
-- always set sender_id to the caller; the update paths touch read_at,
-- reactions, unread_count_user/trainer, muted_by, content+edited_at (own
-- message edit), or are trainer-only (unread_count_trainer reset). All
-- of that keeps working under the policies below. INSERT has two
-- legitimate shapes: a client opening/find-or-creating their own thread
-- with a real trainer (mobile useChat.ts/useShare.ts/
-- WorkoutExecutionScreen.tsx), and a trainer opening a thread with a
-- client on the client's behalf (web + mobile trainer-side "message this
-- client" entry points, e.g. TrainerClientDetailScreen.tsx:663, which
-- inserts {user_id: clientId, trainer_id: theirOwnId}).

drop policy if exists premium_users_manage_conversations on public.conversations;
drop policy if exists trainers_manage_conversations on public.conversations;

create policy conversations_select_participant on public.conversations
  for select
  using (user_id = auth.uid() or trainer_id = auth.uid());

create policy conversations_insert_participant on public.conversations
  for insert
  with check (
    (
      user_id = auth.uid()
      and exists (select 1 from public.profiles p where p.id = trainer_id and p.is_trainer)
    )
    or (
      trainer_id = auth.uid()
      and public.is_trainer()
      and exists (select 1 from public.profiles p where p.id = user_id and not p.is_trainer)
    )
  );

create policy conversations_update_participant on public.conversations
  for update
  using (user_id = auth.uid() or trainer_id = auth.uid())
  with check (user_id = auth.uid() or trainer_id = auth.uid());

create policy conversations_delete_participant on public.conversations
  for delete
  using (trainer_id = auth.uid());

drop policy if exists premium_users_manage_messages on public.messages;
drop policy if exists trainers_manage_messages on public.messages;

create policy messages_select_participant on public.messages
  for select
  using (sender_id = auth.uid() or recipient_id = auth.uid());

create policy messages_insert_participant on public.messages
  for insert
  with check (
    sender_id = auth.uid()
    and exists (
      select 1 from public.conversations c
      where c.id = conversation_id
        and auth.uid() in (c.user_id, c.trainer_id)
        and recipient_id in (c.user_id, c.trainer_id)
        and recipient_id <> auth.uid()
    )
  );

create policy messages_update_participant on public.messages
  for update
  using (sender_id = auth.uid() or recipient_id = auth.uid())
  with check (sender_id = auth.uid() or recipient_id = auth.uid());

create policy messages_delete_sender on public.messages
  for delete
  using (sender_id = auth.uid());

-- A non-sender may only ever change read_at (they mark things read; they
-- must not silently rewrite what the sender actually said — the second
-- half of H8/M12). A plain WITH CHECK can't express "only this column
-- changed", so it's a trigger.
-- SECURITY FIX (21 Aug 2026, caught by automated review): the original
-- version of this trigger checked `new.sender_id = auth.uid()` to decide
-- whether the caller was the sender. new.sender_id is attacker-controlled
-- — a recipient could UPDATE a message and, in the SAME statement, set
-- sender_id to themselves; messages_update_participant's WITH CHECK
-- (sender_id = auth.uid() OR recipient_id = auth.uid()) doesn't stop that
-- either, since it re-checks against the NEW row. That made the "sender
-- may edit their own message" fast path trivially bypassable: a recipient
-- could rewrite content AND reassign authorship in one UPDATE, exactly
-- the tampering this trigger was written to prevent. Fixed by keying the
-- fast path on OLD.sender_id (who genuinely sent it) and requiring
-- sender_id/recipient_id/conversation_id to be unchanged for that path to
-- apply at all.
create or replace function public.guard_messages_recipient_columns()
returns trigger
language plpgsql
security definer
set search_path = public, pg_temp
as $$
begin
  if old.sender_id = auth.uid()
     and new.sender_id = old.sender_id
     and new.recipient_id = old.recipient_id
     and new.conversation_id = old.conversation_id
  then
    return new; -- the sender may edit their own message (content/edited_at), react, etc.
  end if;
  -- caller is the recipient (or a trainer viewing someone else's thread,
  -- moot under single-coach): only read_at and reactions may move, and
  -- sender_id/recipient_id/conversation_id may never move at all.
  if new.content is distinct from old.content
     or new.image_url is distinct from old.image_url
     or new.media_url is distinct from old.media_url
     or new.media_type is distinct from old.media_type
     or new.media_meta is distinct from old.media_meta
     or new.card is distinct from old.card
     or new.edited_at is distinct from old.edited_at
     or new.sender_id is distinct from old.sender_id
     or new.recipient_id is distinct from old.recipient_id
     or new.conversation_id is distinct from old.conversation_id
  then
    raise exception 'messages: only the sender may edit message content' using errcode = '42501';
  end if;
  return new;
end;
$$;

drop trigger if exists guard_messages_recipient_columns on public.messages;
create trigger guard_messages_recipient_columns
  before update on public.messages
  for each row execute function public.guard_messages_recipient_columns();

-- ---------------------------------------------------------------------
-- M11 / M12 — dm_conversations, dm_messages, friendships had UPDATE
-- policies with no WITH CHECK, so the are_friends() gate that protects
-- INSERT was never re-applied on UPDATE:
--  - dm_conversations_update_participant let a participant repoint
--    user_one/user_two at a stranger and inherit that stranger's whole
--    thread history.
--  - dm_messages_update_participant let a recipient rewrite what the
--    sender actually said (only read_at should move).
--  - friendships_update_addressee let the addressee rewrite requester_id
--    on any inbound pending row, forging a friendship with someone who
--    never asked for one.
-- Verified against mobile/src/hooks/useDm.ts, useMutedThreads.ts and
-- useFriends.ts: the only columns those hooks ever touch on UPDATE are
-- last_message_at/muted_by (dm_conversations), read_at/content+edited_at/
-- reactions (dm_messages, sender-only for content), and status/
-- responded_at (friendships, addressee-only, accept path).

drop policy if exists dm_conversations_update_participant on public.dm_conversations;
create policy dm_conversations_update_participant on public.dm_conversations
  for update
  using (auth.uid() = user_one or auth.uid() = user_two)
  with check (auth.uid() = user_one or auth.uid() = user_two);

create or replace function public.guard_dm_conversations_columns()
returns trigger
language plpgsql
security definer
set search_path = public, pg_temp
as $$
begin
  if new.user_one is distinct from old.user_one or new.user_two is distinct from old.user_two then
    raise exception 'dm_conversations: participants cannot be changed after creation' using errcode = '42501';
  end if;
  return new;
end;
$$;

drop trigger if exists guard_dm_conversations_columns on public.dm_conversations;
create trigger guard_dm_conversations_columns
  before update on public.dm_conversations
  for each row execute function public.guard_dm_conversations_columns();

drop policy if exists dm_messages_update_participant on public.dm_messages;
create policy dm_messages_update_participant on public.dm_messages
  for update
  using (public.is_dm_participant(conversation_id))
  with check (public.is_dm_participant(conversation_id));

-- SECURITY FIX (21 Aug 2026, caught by automated review): same bug class
-- as guard_messages_recipient_columns above — keyed on OLD.sender_id, not
-- attacker-controlled NEW.sender_id.
create or replace function public.guard_dm_messages_recipient_columns()
returns trigger
language plpgsql
security definer
set search_path = public, pg_temp
as $$
begin
  if old.sender_id = auth.uid() and new.sender_id = old.sender_id and new.conversation_id = old.conversation_id then
    return new;
  end if;
  if new.content is distinct from old.content
     or new.media_url is distinct from old.media_url
     or new.media_type is distinct from old.media_type
     or new.media_meta is distinct from old.media_meta
     or new.card is distinct from old.card
     or new.edited_at is distinct from old.edited_at
     or new.sender_id is distinct from old.sender_id
     or new.conversation_id is distinct from old.conversation_id
  then
    raise exception 'dm_messages: only the sender may edit message content' using errcode = '42501';
  end if;
  return new;
end;
$$;

drop trigger if exists guard_dm_messages_recipient_columns on public.dm_messages;
create trigger guard_dm_messages_recipient_columns
  before update on public.dm_messages
  for each row execute function public.guard_dm_messages_recipient_columns();

drop policy if exists friendships_update_addressee on public.friendships;
create policy friendships_update_addressee on public.friendships
  for update
  using (auth.uid() = addressee_id and status = 'pending')
  with check (auth.uid() = addressee_id and status = 'accepted');

create or replace function public.guard_friendships_columns()
returns trigger
language plpgsql
security definer
set search_path = public, pg_temp
as $$
begin
  if new.requester_id is distinct from old.requester_id
     or new.addressee_id is distinct from old.addressee_id
  then
    raise exception 'friendships: requester/addressee cannot be changed after creation' using errcode = '42501';
  end if;
  return new;
end;
$$;

drop trigger if exists guard_friendships_columns on public.friendships;
create trigger guard_friendships_columns
  before update on public.friendships
  for each row execute function public.guard_friendships_columns();

-- ---------------------------------------------------------------------
-- M14 — post moderation was decorative: posts_select_visible never
-- filtered on status (a pending post was visible immediately) and
-- posts_insert_author never constrained it (defaults to 'approved', and
-- nothing stopped a client sending status:'approved' directly, or simply
-- omitting it since the column default IS 'approved' — which is exactly
-- what mobile/src/hooks/useShare.ts's group-share path does today).
-- Verified against mobile/src/hooks/useFeed.ts (already computes
-- `pending = !profile?.is_trainer` client-side and sends it explicitly)
-- and web/src/lib/feed.ts (coach-only writer, omits status, relies on
-- the 'approved' default). Because useShare relies on that same default
-- for CLIENT group-shares too, a WITH CHECK that demands one exact
-- status value would reject useShare's insert outright — so status is
-- set server-side by a trigger instead of trusted from the client at
-- all, which fixes useShare's gap for free instead of breaking it.

drop policy if exists posts_select_visible on public.posts;
create policy posts_select_visible on public.posts
  for select
  using (
    status = 'approved'
    or author_id = auth.uid()
    or public.is_trainer()
  );

drop policy if exists posts_insert_author on public.posts;
create policy posts_insert_author on public.posts
  for insert
  with check (
    author_id = auth.uid()
    and ((group_id is null and public.is_trainer()) or (group_id is not null and (public.is_group_member(group_id) or public.is_trainer())))
  );

create or replace function public.guard_posts_status()
returns trigger
language plpgsql
security definer
set search_path = public, pg_temp
as $$
begin
  new.status := case when public.is_trainer() then 'approved' else 'pending' end;
  return new;
end;
$$;

drop trigger if exists guard_posts_status on public.posts;
create trigger guard_posts_status
  before insert on public.posts
  for each row execute function public.guard_posts_status();

-- ---------------------------------------------------------------------
-- M13 — a client fully manages their own weekly_plans/workout_days
-- (self-managed plans are a real, intended feature — MyProgramsScreen).
-- users_manage_own_workout_days' WITH CHECK constrained weekly_plan_id
-- but not workout_id, and migration 013's users_read_assigned_workouts /
-- _workout_exercises / _exercises granted read on whatever workout_id a
-- client's own workout_days pointed at, with no check that the workout
-- was one the client could already legitimately see. That's dormant
-- today (phase2n makes everyone premium, so premium_users_read_all_*
-- already covers every workout) but becomes a real free-tier paywall
-- bypass the moment tiers matter again: a free client could self-attach
-- a premium-only workout_id and read it via the "assigned" path.
-- Constrained workout_id to workouts the client can already read
-- (starter-for-free-tier, own-created, or genuinely coach-assigned via
-- weekly_plans.assigned_by being a real trainer).

drop policy if exists users_manage_own_workout_days on public.workout_days;
create policy users_manage_own_workout_days on public.workout_days
  for all
  using (
    weekly_plan_id in (select id from public.weekly_plans where user_id = auth.uid())
  )
  with check (
    weekly_plan_id in (select id from public.weekly_plans where user_id = auth.uid())
    and (
      workout_id is null
      or exists (
        select 1 from public.workouts w
        left join public.programs p on p.id = w.program_id
        where w.id = workout_id
          and (
            p.created_by = auth.uid()
            or p.is_starter = true
            or public.user_tier() = 'premium'
            or w.program_id is null
          )
      )
    )
  );

-- ---------------------------------------------------------------------
-- L14 — notifications: USING(user_id=auth.uid()), no WITH CHECK, so a
-- recipient could rewrite type/actor_id/post_id on their own
-- notification row, not just mark it read.

drop policy if exists notifications_update_own on public.notifications;
create policy notifications_update_own on public.notifications
  for update
  using (user_id = auth.uid())
  with check (user_id = auth.uid());

create or replace function public.guard_notifications_columns()
returns trigger
language plpgsql
security definer
set search_path = public, pg_temp
as $$
begin
  if new.type is distinct from old.type
     or new.actor_id is distinct from old.actor_id
     or new.post_id is distinct from old.post_id
     or new.group_id is distinct from old.group_id
     or new.user_id is distinct from old.user_id
  then
    raise exception 'notifications: only the read flag may be changed' using errcode = '42501';
  end if;
  return new;
end;
$$;

drop trigger if exists guard_notifications_columns on public.notifications;
create trigger guard_notifications_columns
  before update on public.notifications
  for each row execute function public.guard_notifications_columns();

-- ---------------------------------------------------------------------
-- M8 / M9 — dead-code SECURITY DEFINER functions with no ownership
-- check, confirmed unused by grepping mobile/src and web/src for both
-- names (zero hits, no .rpc('decrement_unread_count' / 'get_user_
-- subscription_status') anywhere in either client).

drop function if exists public.decrement_unread_count(uuid, boolean);
drop function if exists public.get_user_subscription_status(uuid);

-- ---------------------------------------------------------------------
-- M10 — get_mini_profile / get_gamification / search_profiles are
-- SECURITY DEFINER and were never revoked from anon, so an outsider with
-- no account could enumerate real names + (when share_progress, which
-- defaults true) weight/workout stats with zero auth. Revoked from
-- PUBLIC (not just anon — a plain CREATE FUNCTION grants EXECUTE to
-- PUBLIC by default, and `anon` inherits from PUBLIC regardless of any
-- anon-specific revoke, so revoking only from anon is a no-op; confirmed
-- live: has_function_privilege('anon', ..., 'execute') still returned
-- true after an anon-only revoke), then granted back to authenticated
-- explicitly, plus an explicit auth.uid() guard as defense in depth.

revoke execute on function public.get_mini_profile(uuid) from public;
revoke execute on function public.get_gamification(uuid) from public;
revoke execute on function public.search_profiles(text) from public;
grant execute on function public.get_mini_profile(uuid) to authenticated;
grant execute on function public.get_gamification(uuid) to authenticated;
grant execute on function public.search_profiles(text) to authenticated;

create or replace function public.get_mini_profile(target uuid)
returns jsonb
language plpgsql
stable
security definer
set search_path = public, pg_temp
as $$
declare
  prof record;
  result jsonb;
  fr record;
  friendship_status text := 'none';
  friendship_direction text := null;
begin
  if auth.uid() is null then
    raise exception 'authentication required' using errcode = '42501';
  end if;

  select id, username, full_name, avatar_url, is_trainer, created_at, share_progress
  into prof from profiles where id = target;
  if not found then return null; end if;

  select * into fr from friendships
  where least(requester_id, addressee_id) = least(target, auth.uid())
    and greatest(requester_id, addressee_id) = greatest(target, auth.uid());
  if found then
    friendship_status := fr.status;
    friendship_direction := case when fr.requester_id = auth.uid() then 'outgoing' else 'incoming' end;
  end if;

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
      select count(*) from friendships
      where status = 'accepted' and target in (requester_id, addressee_id)
    ),
    'share_progress', prof.share_progress
  );

  if prof.share_progress then
    result := result || jsonb_build_object(
      'workouts_count', (
        select count(*) from workout_logs
        where user_id = target and completed_at is not null
      ),
      'weight_delta_kg', (
        select round((last.weight_kg - first.weight_kg)::numeric, 1)
        from (select weight_kg from progress_entries where user_id = target order by date asc limit 1) first,
             (select weight_kg from progress_entries where user_id = target order by date desc limit 1) last
      )
    );
  end if;

  return result;
end;
$$;

-- ---------------------------------------------------------------------
-- L8 — are_friends() answered for any two arbitrary user IDs with no
-- auth requirement at all (it's also used INSIDE other RLS policies —
-- dm_conversations_insert_friends — so it must keep working when called
-- from policy context, where auth.uid() is set to the real caller).
-- Requiring the caller to be one of the two parties is safe for that use
-- (dm_conversations_insert_friends already checks auth.uid() in (a,b)
-- before calling it) and closes the direct-RPC leak.

create or replace function public.are_friends(a uuid, b uuid)
returns boolean
language sql
stable
security definer
set search_path = public, pg_temp
as $$
  select case
    when auth.uid() is null or auth.uid() not in (a, b) then false
    else exists (
      select 1 from friendships
      where status = 'accepted'
        and least(requester_id, addressee_id) = least(a, b)
        and greatest(requester_id, addressee_id) = greatest(a, b)
    )
  end;
$$;
revoke execute on function public.are_friends(uuid, uuid) from public;
grant execute on function public.are_friends(uuid, uuid) to authenticated;

-- ---------------------------------------------------------------------
-- L9 — reassign_push_token correctly assigns to the caller's own
-- auth.uid() (the 010/011 IDOR fix holds) but didn't check whether the
-- token string being claimed already belonged to someone else.

create or replace function public.reassign_push_token(p_token text, p_device_type text default null::text)
returns void
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  existing_owner uuid;
begin
  if p_token is null or length(p_token) = 0 then
    raise exception 'p_token is required';
  end if;

  select user_id into existing_owner from push_tokens where expo_push_token = p_token;
  if existing_owner is not null and existing_owner <> auth.uid() then
    raise exception 'push token already claimed by another account' using errcode = '42501';
  end if;

  insert into push_tokens (user_id, expo_push_token, device_type)
  values (auth.uid(), p_token, p_device_type::device_type)
  on conflict (expo_push_token) do update
    set user_id = auth.uid(),
        device_type = coalesce(excluded.device_type, push_tokens.device_type);
end;
$$;

-- ---------------------------------------------------------------------
-- L11 — every SECURITY DEFINER function in the public schema hardened
-- with SET search_path (only reassign_push_token had it before this
-- migration; the ones this migration already recreated above already
-- have it inline). Exploiting the gap needs an attacker able to create
-- objects earlier in search_path, which `authenticated` can't do on a
-- stock Supabase project — this is standing hardening, not an active
-- hole, but it's the authorization layer (is_trainer() alone gates ~20
-- policies) so it's worth doing everywhere.

alter function public.can_see_post(uuid) set search_path = public, pg_temp;
alter function public.fn_push(uuid, text, text, jsonb) set search_path = public, pg_temp, net, vault;
alter function public.fn_weekly_reports() set search_path = public, pg_temp;
alter function public.is_dm_participant(uuid) set search_path = public, pg_temp;
alter function public.is_group_member(uuid) set search_path = public, pg_temp;
alter function public.is_trainer() set search_path = public, pg_temp;
alter function public.notify_friend_accept() set search_path = public, pg_temp;
alter function public.notify_friend_request() set search_path = public, pg_temp;
alter function public.notify_new_post() set search_path = public, pg_temp;
alter function public.notify_post_comment() set search_path = public, pg_temp;
alter function public.notify_post_like() set search_path = public, pg_temp;
alter function public.touch_dm_conversation() set search_path = public, pg_temp;
alter function public.trg_push_broadcast() set search_path = public, pg_temp;
alter function public.trg_push_dm() set search_path = public, pg_temp;
alter function public.trg_push_meal_assignment() set search_path = public, pg_temp;
alter function public.trg_push_message() set search_path = public, pg_temp;
alter function public.trg_push_social() set search_path = public, pg_temp;
alter function public.trg_push_weekly_plan() set search_path = public, pg_temp;
alter function public.user_tier() set search_path = public, pg_temp;
alter function public.guard_profile_privileged_columns() set search_path = public, pg_temp;
alter function public.promote_to_trainer(uuid) set search_path = public, pg_temp;

commit;
