-- Dragon pre-launch punch list, part 2 (21 Aug 2026). Closes: H9, M15,
-- L12 (workout_days duplicate guard + tier-downgrade data-rights split;
-- the auth.users-vs-profiles FK-target inconsistency is intentionally
-- NOT touched here — see note below), L13.
--
-- Companion to 017_security_hardening.sql. Ground truth is the same live
-- pg_constraint/pg_indexes/information_schema dump described there, not
-- the older *.sql files in this directory (see H10 / the migrations
-- README). All tables in this project are small (a single-coach app,
-- low hundreds of rows per table at most) — CREATE INDEX runs plain,
-- not CONCURRENTLY, so every index in this file can ship inside the same
-- transaction as everything else instead of needing separate
-- non-transactional statements.

begin;

-- ---------------------------------------------------------------------
-- H9 — account deletion was structurally broken. profiles.id cascades
-- from auth.users (profiles_id_fkey ... ON DELETE CASCADE), but that
-- cascade was then blocked by three NOT NULL / NO ACTION foreign keys:
-- messages.sender_id_fkey, messages.recipient_id_fkey, weekly_plans.
-- assigned_by_fkey. Any user who ever sent/received a chat message, or
-- had a plan assigned, could not be deleted — the API would return a
-- foreign-key violation — and there was no deletion RPC anywhere in the
-- codebase to work around it. Apple's App Store Guideline 5.1.1(v)
-- requires in-app account deletion; this was a real rejection reason.
--
-- Separately, exercises/programs/workouts/meal_plans.created_by cascade-
-- deleted from the SINGLE coach account (coachdragonn@gmail.com) — so
-- deleting or ever recreating that one profile would have destroyed the
-- entire content library. meal_templates.created_by has the same shape
-- (references auth.users directly rather than profiles, but same
-- cascade risk).
--
-- Fix: history-bearing FKs (who sent/assigned something) go SET NULL —
-- the row survives with an anonymised author. Catalog-content FKs
-- (created_by on the coach's own library) also go SET NULL — content
-- must outlive any one account, single-coach or not.

alter table public.messages alter column sender_id drop not null;
alter table public.messages alter column recipient_id drop not null;
alter table public.messages drop constraint messages_sender_id_fkey;
alter table public.messages add constraint messages_sender_id_fkey
  foreign key (sender_id) references public.profiles(id) on delete set null;
alter table public.messages drop constraint messages_recipient_id_fkey;
alter table public.messages add constraint messages_recipient_id_fkey
  foreign key (recipient_id) references public.profiles(id) on delete set null;

alter table public.weekly_plans alter column assigned_by drop not null;
alter table public.weekly_plans drop constraint weekly_plans_assigned_by_fkey;
alter table public.weekly_plans add constraint weekly_plans_assigned_by_fkey
  foreign key (assigned_by) references public.profiles(id) on delete set null;

alter table public.exercises alter column created_by drop not null;
alter table public.exercises drop constraint exercises_created_by_fkey;
alter table public.exercises add constraint exercises_created_by_fkey
  foreign key (created_by) references public.profiles(id) on delete set null;

alter table public.programs alter column created_by drop not null;
alter table public.programs drop constraint programs_created_by_fkey;
alter table public.programs add constraint programs_created_by_fkey
  foreign key (created_by) references public.profiles(id) on delete set null;

alter table public.workouts alter column created_by drop not null;
alter table public.workouts drop constraint workouts_created_by_fkey;
alter table public.workouts add constraint workouts_created_by_fkey
  foreign key (created_by) references public.profiles(id) on delete set null;

alter table public.meal_plans alter column created_by drop not null;
alter table public.meal_plans drop constraint meal_plans_created_by_fkey;
alter table public.meal_plans add constraint meal_plans_created_by_fkey
  foreign key (created_by) references public.profiles(id) on delete set null;

alter table public.meal_templates alter column created_by drop not null;
alter table public.meal_templates drop constraint meal_templates_created_by_fkey;
alter table public.meal_templates add constraint meal_templates_created_by_fkey
  foreign key (created_by) references public.profiles(id) on delete set null;

-- Self-deletion RPC. SECURITY DEFINER so it can remove the auth.users
-- row (which the calling role can't touch directly); search_path
-- hardened per L11's standing rule. Granted to authenticated only —
-- nobody can invoke this against anyone but themselves, since it always
-- operates on auth.uid().
--
-- Storage objects: every bucket's own object paths are keyed
-- <user_id>/... (see 019/020 in the storage stream), so a plain prefix
-- delete on each bucket the user could plausibly own files in covers all
-- of them without needing per-bucket special-casing.
--
-- profiles/most owned rows: already ON DELETE CASCADE from auth.users →
-- profiles → everything else, so deleting the auth.users row is enough;
-- this function's job is mainly the storage cleanup that CASCADE can't
-- do, then the actual account removal.
create or replace function public.delete_own_account()
returns void
language plpgsql
security definer
set search_path = public, pg_temp, storage, auth
as $$
declare
  uid uuid := auth.uid();
begin
  if uid is null then
    raise exception 'authentication required' using errcode = '42501';
  end if;

  delete from storage.objects
  where owner = uid
     or (bucket_id in ('chat-media', 'feed-images', 'meal-images', 'avatars', 'progress-photos')
         and (storage.foldername(name))[1] = uid::text);

  -- profiles row (and everything that cascades from it: workout_logs,
  -- progress_entries, weekly_plans, conversations, dm_*, friendships,
  -- notifications, posts, push_tokens, ...) is removed by deleting the
  -- auth.users row, which profiles_id_fkey cascades from.
  delete from auth.users where id = uid;
end;
$$;
revoke all on function public.delete_own_account() from public, anon;
grant execute on function public.delete_own_account() to authenticated;

-- ---------------------------------------------------------------------
-- M15 — missing indexes on FK / RLS-predicate columns. Every column
-- below is either a foreign key with no covering index (so a parent
-- DELETE — including the H9 fix above — has to full-scan the child
-- table) or a hot lookup column with only a partial index that misses
-- the common case. messages.recipient_id is the sharpest example: the
-- existing idx_messages_unread is WHERE read_at IS NULL, so the routine
-- "my messages in this conversation, already read" query can't use any
-- index at all.

create index if not exists idx_exercises_created_by on public.exercises (created_by);
create index if not exists idx_programs_created_by on public.programs (created_by);
create index if not exists idx_workouts_created_by on public.workouts (created_by);
create index if not exists idx_weekly_plans_program on public.weekly_plans (program_id);
create index if not exists idx_workout_days_workout on public.workout_days (workout_id);
create index if not exists idx_workout_logs_workout on public.workout_logs (workout_id);
create index if not exists idx_messages_recipient on public.messages (recipient_id, created_at desc);
create index if not exists idx_messages_reply_to on public.messages (reply_to_id) where reply_to_id is not null;
create index if not exists idx_notifications_actor on public.notifications (actor_id);
create index if not exists idx_notifications_post on public.notifications (post_id) where post_id is not null;
create index if not exists idx_notifications_group on public.notifications (group_id) where group_id is not null;
create index if not exists idx_dm_messages_sender on public.dm_messages (sender_id);
create index if not exists idx_dm_messages_reply_to on public.dm_messages (reply_to_id) where reply_to_id is not null;
create index if not exists idx_post_likes_user on public.post_likes (user_id);
create index if not exists idx_post_comments_author on public.post_comments (author_id);
create index if not exists idx_meal_plan_assignments_user on public.meal_plan_assignments (user_id);
create index if not exists idx_meal_plan_assignments_assigned_by on public.meal_plan_assignments (assigned_by);
create index if not exists idx_meal_plans_created_by on public.meal_plans (created_by);
create index if not exists idx_user_goals_user on public.user_goals (user_id);

-- ---------------------------------------------------------------------
-- L12 (partial — see note below) — two of the three gaps closed here:
--
-- (1) nothing stopped a client creating two workouts on the same plan
-- day: workout_days had no UNIQUE(weekly_plan_id, day_number), and
-- clients can write these rows themselves (users_manage_own_workout_
-- days). Guarded with a DO block that only adds the constraint if no
-- duplicates exist today — if it ever raises, that's a signal real
-- duplicate rows need manual triage before the constraint can go on.
--
-- (2) progress_photos / body_measurements were FOR ALL, gated on
-- user_tier()='premium' — so a user ever downgraded from premium would
-- lose the ability to see OR delete their own past photos/measurements,
-- not just add new ones. Split into a tier-free SELECT/DELETE (your own
-- history is always yours) and a tier-gated INSERT/UPDATE (creating new
-- entries is the actual premium feature).
--
-- NOT done here: "standardize all owner FKs on profiles(id)" (currently
-- nutrition_entries/water_intake/meal_templates.created_by reference
-- auth.users(id) directly instead of profiles(id), while most other
-- owner FKs reference profiles(id)). Both auth.users and profiles(id)
-- cascade identically in practice (profiles.id IS auth.users.id, 1:1,
-- and profiles_id_fkey already cascades from auth.users), so this is a
-- structural/readability inconsistency, not a live bug — repointing FKs
-- at a different parent table is exactly the kind of schema change that
-- deserves its own reviewed migration rather than riding along here.

do $$
begin
  if exists (
    select 1 from public.workout_days
    group by weekly_plan_id, day_number
    having count(*) > 1
  ) then
    raise exception 'workout_days has existing duplicate (weekly_plan_id, day_number) rows — resolve manually before this migration can add the UNIQUE constraint. See public.workout_days grouped by (weekly_plan_id, day_number) having count(*) > 1.';
  end if;
end $$;

alter table public.workout_days
  add constraint workout_days_plan_day_unique unique (weekly_plan_id, day_number);

drop policy if exists premium_users_manage_photos on public.progress_photos;
create policy progress_photos_select_own on public.progress_photos
  for select using (user_id = auth.uid());
create policy progress_photos_delete_own on public.progress_photos
  for delete using (user_id = auth.uid());
create policy progress_photos_insert_premium on public.progress_photos
  for insert with check (user_id = auth.uid() and public.user_tier() = 'premium'::subscription_tier);
create policy progress_photos_update_premium on public.progress_photos
  for update
  using (user_id = auth.uid() and public.user_tier() = 'premium'::subscription_tier)
  with check (user_id = auth.uid() and public.user_tier() = 'premium'::subscription_tier);

drop policy if exists premium_users_manage_measurements on public.body_measurements;
create policy body_measurements_select_own on public.body_measurements
  for select using (user_id = auth.uid());
create policy body_measurements_delete_own on public.body_measurements
  for delete using (user_id = auth.uid());
create policy body_measurements_insert_premium on public.body_measurements
  for insert with check (user_id = auth.uid() and public.user_tier() = 'premium'::subscription_tier);
create policy body_measurements_update_premium on public.body_measurements
  for update
  using (user_id = auth.uid() and public.user_tier() = 'premium'::subscription_tier)
  with check (user_id = auth.uid() and public.user_tier() = 'premium'::subscription_tier);

-- ---------------------------------------------------------------------
-- L13 — trg_push_social's case statement matched on 'like'/'comment',
-- but notifications.type's real values (per its CHECK constraint) are
-- 'post_like'/'post_comment' — so those arms were unreachable dead code
-- and every like/comment push silently fell through to a generic
-- 'Известување' with just the actor's name. Renamed the arms to the
-- real values and added the two arms that were missing entirely
-- (coach_post/group_post fell through too).

create or replace function public.trg_push_social()
returns trigger
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare actor_name text; t text; b text;
begin
  select coalesce(full_name, username) into actor_name from public.profiles where id = new.actor_id;
  actor_name := coalesce(actor_name, 'Некој');
  case new.type
    when 'post_like' then t := 'Ново допаѓање'; b := actor_name || ' ја лајкна твојата објава.';
    when 'post_comment' then t := 'Нов коментар'; b := actor_name || ' коментираше на твојата објава.';
    when 'friend_request' then t := 'Барање за пријателство'; b := actor_name || ' ти испрати барање.';
    when 'friend_accept' then t := 'Прифатено пријателство'; b := actor_name || ' го прифати твоето барање.';
    when 'coach_post' then t := 'Нова објава'; b := actor_name || ' објави нешто ново.';
    when 'group_post' then t := 'Нова објава во групата'; b := actor_name || ' објави нешто ново.';
    else t := 'Известување'; b := actor_name;
  end case;
  perform public.fn_push(new.user_id, t, b, jsonb_build_object('type', 'social', 'notif_type', new.type));
  return new;
end;
$$;

commit;
