-- phase2h_client_plans.sql. clients own their training too.
--
-- 1. Free (ad-hoc) workouts: workout_logs.workout_id becomes NULLABLE so a
--    session started from scratch (no program workout) can still be logged.
-- 2. Client-created programs: non-trainers may create/manage programs they
--    own (created_by = auth.uid()), including their workouts + exercises.
-- 3. Self-activation: users may create/manage their OWN weekly_plans +
--    workout_days, so a client can activate one of their plans for the week.
--
-- Re-runnable.

alter table public.workout_logs alter column workout_id drop not null;

drop policy if exists users_manage_own_programs on public.programs;
create policy users_manage_own_programs on public.programs
  for all using (created_by = auth.uid()) with check (created_by = auth.uid());

drop policy if exists users_manage_own_workouts on public.workouts;
create policy users_manage_own_workouts on public.workouts
  for all
  using (program_id in (select id from public.programs where created_by = auth.uid()))
  with check (program_id in (select id from public.programs where created_by = auth.uid()));

drop policy if exists users_manage_own_workout_exercises on public.workout_exercises;
create policy users_manage_own_workout_exercises on public.workout_exercises
  for all
  using (workout_id in (
    select w.id from public.workouts w
    join public.programs p on p.id = w.program_id
    where p.created_by = auth.uid()))
  with check (workout_id in (
    select w.id from public.workouts w
    join public.programs p on p.id = w.program_id
    where p.created_by = auth.uid()));

drop policy if exists users_manage_own_weekly_plans on public.weekly_plans;
create policy users_manage_own_weekly_plans on public.weekly_plans
  for all using (user_id = auth.uid()) with check (user_id = auth.uid());

drop policy if exists users_manage_own_workout_days on public.workout_days;
create policy users_manage_own_workout_days on public.workout_days
  for all
  using (weekly_plan_id in (select id from public.weekly_plans where user_id = auth.uid()))
  with check (weekly_plan_id in (select id from public.weekly_plans where user_id = auth.uid()));
