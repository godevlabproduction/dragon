begin;

-- 047 — fix "42P17 infinite recursion detected in policy for relation
-- workout_days" (live, 12 Sep 2026). Every program assignment by the coach
-- failed on its workout_days insert with this — surfaced in the app only
-- as the generic "Не успеа доделувањето на програмата" because 42P17 is
-- not a code the client maps. Confirmed by replaying the exact insert
-- with the coach's own session (HTTP 500, 42P17). Moving a workout to
-- another day (UPDATE workout_days) breaks the same way.
--
-- The cycle: any INSERT/UPDATE on workout_days makes Postgres expand the
-- WITH CHECK of every permissive policy on the table — including the
-- client-side users_manage_own_workout_days (017), whose CHECK contains
-- EXISTS(... FROM workouts w LEFT JOIN programs p ...). Expanding that
-- subquery applies workouts' RLS, and workouts.users_read_assigned_workouts
-- (013) is `id IN (SELECT wd.workout_id FROM workout_days wd ...)` — back
-- to workout_days while workout_days is still being expanded. Postgres'
-- recursion guard is per relation, regardless of command or of whether the
-- trainer policy alone would already pass, so it aborts for trainers too.
--
-- Fix: keep the exact same rule, but evaluate the workouts/programs part
-- inside a SECURITY DEFINER function. Definer functions read the tables
-- without applying their RLS (same mechanism is_trainer() already relies
-- on), so nothing re-enters workout_days and the cycle is gone. auth.uid()
-- and user_tier() still resolve to the CALLER inside it. The function only
-- ever answers "may this caller place this workout on their own plan" —
-- a boolean about one uuid — so it exposes no row data.

create or replace function public.workout_allowed_on_own_plan(p_workout_id uuid)
returns boolean
language sql
stable
security definer
set search_path = public, pg_temp
as $$
  select p_workout_id is null
      or exists (
        select 1
        from public.workouts w
        left join public.programs p on p.id = w.program_id
        where w.id = p_workout_id
          and (
            p.created_by = auth.uid()
            or p.is_starter = true
            or public.user_tier() = 'premium'::subscription_tier
            or w.program_id is null
          )
      );
$$;

revoke all on function public.workout_allowed_on_own_plan(uuid) from public, anon;
grant execute on function public.workout_allowed_on_own_plan(uuid) to authenticated;

drop policy if exists users_manage_own_workout_days on public.workout_days;
create policy users_manage_own_workout_days on public.workout_days
  for all
  using (
    weekly_plan_id in (select id from public.weekly_plans where user_id = auth.uid())
  )
  with check (
    weekly_plan_id in (select id from public.weekly_plans where user_id = auth.uid())
    and public.workout_allowed_on_own_plan(workout_id)
  );

commit;
