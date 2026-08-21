-- phase2j_push.sql. push notifications for EVERYTHING.
--
-- One helper (fn_push) posts to the push-dispatch edge function via pg_net.
-- Triggers cover: coach<->client chat, friend DMs, social notifications
-- (likes/comments/friends), program assignments, and meal-plan assignments.
-- Re-runnable.

create or replace function public.fn_push(p_user uuid, p_title text, p_body text, p_data jsonb default '{}'::jsonb)
returns void language plpgsql security definer as $$
declare v_secret text;
begin
  -- Shared secret lives in Supabase Vault (name: push_dispatch_secret) -
  -- never hardcoded here. Rotate via vault.create_secret + the edge env var.
  select decrypted_secret into v_secret from vault.decrypted_secrets where name = 'push_dispatch_secret' limit 1;
  if v_secret is null then return; end if;
  perform net.http_post(
    url := 'https://orvynqqtcanhefrimium.supabase.co/functions/v1/push-dispatch',
    headers := jsonb_build_object('Content-Type','application/json','x-push-secret', v_secret),
    body := jsonb_build_object('user_id', p_user, 'title', p_title, 'body', p_body, 'data', p_data)
  );
exception when others then null; -- push failure must never break the write
end $$;

-- Internal use only · called from the trigger functions below (which run
-- SECURITY DEFINER as the function owner regardless of the invoking user's
-- grants). Without this, any authenticated/anon client could call fn_push
-- directly via PostgREST RPC and push arbitrary notifications to any user.
revoke all on function public.fn_push(uuid, text, text, jsonb) from public, anon, authenticated;

-- ---- coach<->client chat ----
create or replace function public.trg_push_message() returns trigger
language plpgsql security definer as $$
declare sender_name text;
begin
  select coalesce(full_name, username) into sender_name from public.profiles where id = new.sender_id;
  perform public.fn_push(
    new.recipient_id,
    coalesce(sender_name, 'Нова порака'),
    case
      when new.media_type = 'image' then 'Фотографија'
      when new.media_type = 'audio' then 'Гласовна порака'
      when new.media_type = 'video' then 'Видео'
      when new.card is not null then 'Сподели картичка'
      else left(new.content, 120)
    end,
    jsonb_build_object('type','chat','conversation_id', new.conversation_id)
  );
  return new;
end $$;
drop trigger if exists push_on_message on public.messages;
create trigger push_on_message after insert on public.messages
  for each row execute function public.trg_push_message();

-- ---- friend DMs ----
create or replace function public.trg_push_dm() returns trigger
language plpgsql security definer as $$
declare recipient uuid; sender_name text;
begin
  select case when user_one = new.sender_id then user_two else user_one end
    into recipient from public.dm_conversations where id = new.conversation_id;
  if recipient is null then return new; end if;
  select coalesce(full_name, username) into sender_name from public.profiles where id = new.sender_id;
  perform public.fn_push(
    recipient,
    coalesce(sender_name, 'Нова порака'),
    case
      when new.media_type = 'image' then 'Фотографија'
      when new.media_type = 'audio' then 'Гласовна порака'
      when new.media_type = 'video' then 'Видео'
      else left(new.content, 120)
    end,
    jsonb_build_object('type','dm','sender_id', new.sender_id)
  );
  return new;
end $$;
drop trigger if exists push_on_dm on public.dm_messages;
create trigger push_on_dm after insert on public.dm_messages
  for each row execute function public.trg_push_dm();

-- ---- social notifications (likes, comments, friend requests…) ----
create or replace function public.trg_push_social() returns trigger
language plpgsql security definer as $$
declare actor_name text; t text; b text;
begin
  select coalesce(full_name, username) into actor_name from public.profiles where id = new.actor_id;
  actor_name := coalesce(actor_name, 'Некој');
  case new.type
    when 'like' then t := 'Ново допаѓање'; b := actor_name || ' ја лајкна твојата објава.';
    when 'comment' then t := 'Нов коментар'; b := actor_name || ' коментираше на твојата објава.';
    when 'friend_request' then t := 'Барање за пријателство'; b := actor_name || ' ти испрати барање.';
    when 'friend_accept' then t := 'Прифатено пријателство'; b := actor_name || ' го прифати твоето барање.';
    else t := 'Известување'; b := actor_name;
  end case;
  perform public.fn_push(new.user_id, t, b, jsonb_build_object('type','social','notif_type', new.type));
  return new;
end $$;
drop trigger if exists push_on_notification on public.notifications;
create trigger push_on_notification after insert on public.notifications
  for each row execute function public.trg_push_social();

-- ---- program assignment (coach → client) ----
create or replace function public.trg_push_weekly_plan() returns trigger
language plpgsql security definer as $$
declare pname text;
begin
  if new.assigned_by = new.user_id then return new; end if; -- self-activated
  select name into pname from public.programs where id = new.program_id;
  perform public.fn_push(
    new.user_id,
    'Нова програма за тренинг',
    'Тренерот ти додели: ' || coalesce(pname, 'нова програма') || '.',
    jsonb_build_object('type','program_assigned')
  );
  return new;
end $$;
drop trigger if exists push_on_weekly_plan on public.weekly_plans;
create trigger push_on_weekly_plan after insert on public.weekly_plans
  for each row execute function public.trg_push_weekly_plan();

-- ---- meal-plan assignment (coach → client) ----
create or replace function public.trg_push_meal_assignment() returns trigger
language plpgsql security definer as $$
declare pname text;
begin
  if not new.is_active or new.assigned_by = new.user_id then return new; end if;
  select name into pname from public.meal_plans where id = new.plan_id;
  perform public.fn_push(
    new.user_id,
    'Нов план за исхрана',
    'Тренерот ти додели: ' || coalesce(pname, 'нов план') || '.',
    jsonb_build_object('type','meal_plan_assigned')
  );
  return new;
end $$;
drop trigger if exists push_on_meal_assignment on public.meal_plan_assignments;
create trigger push_on_meal_assignment after insert on public.meal_plan_assignments
  for each row execute function public.trg_push_meal_assignment();
