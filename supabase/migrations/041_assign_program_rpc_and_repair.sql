begin;

-- 041 — atomic program assignment + repair of a half-applied one.
--
-- The app assigned a program with 2×N separate requests (per week: insert
-- weekly_plans, then insert its 7 workout_days) with no transaction. If any
-- later request failed, the earlier ones stayed: a weekly_plans row with
-- ZERO workout_days — which still fires push_on_weekly_plan, so the client
-- gets "your trainer assigned you a program" while neither the coach
-- (who saw an error) nor the client (whose screens render days) can see
-- it. Seen live 12 Sep 2026 for filipmicevski04@gmail.com, plan 271fc480:
-- weekly_plans present, workout_days = 0. The DB accepts the exact rows
-- (verified by re-running the insert as owner), so the second request was
-- rejected by RLS — i.e. it went out without the coach's session, the same
-- stale-token window fixed client-side in build 25. Regardless of trigger,
-- the flow must be all-or-nothing.
--
-- assign_program_to_client() does every week × 7 days in ONE transaction
-- and ONE request. SECURITY INVOKER on purpose: RLS still applies to every
-- insert inside it, so only a trainer (is_trainer()) can assign, exactly as
-- before — nothing is bypassed. Day layout mirrors the app's
-- buildWorkoutDayRows(): each workout takes its day_numbers (1..7), first
-- claim wins; workouts with no valid day fill the first free days;
-- remaining days are rest days.

create or replace function public.assign_program_to_client(
  p_client_id uuid,
  p_program_id uuid,
  p_week_start date
)
returns int
language plpgsql
security invoker
set search_path = public, pg_temp
as $$
declare
  v_weeks int;
  v_week int;
  v_plan_id uuid;
  v_day int;
  v_workout uuid;
  v_assigned uuid[] := array_fill(null::uuid, array[7]);
  v_unplaced uuid[] := '{}';
  w record;
  d int;
  placed boolean;
  day_names constant text[] := array['Понеделник','Вторник','Среда','Четврток','Петок','Сабота','Недела'];
  v_created int := 0;
begin
  if p_week_start is null or p_client_id is null or p_program_id is null then
    raise exception 'assign_program_to_client: missing argument' using errcode = '22023';
  end if;

  select greatest(1, coalesce(duration_weeks, 1)) into v_weeks from public.programs where id = p_program_id;
  if v_weeks is null then
    raise exception 'program % not found' , p_program_id using errcode = 'P0002';
  end if;

  -- Day layout, computed once (same for every week).
  for w in
    select id, day_numbers from public.workouts where program_id = p_program_id order by created_at
  loop
    placed := false;
    if w.day_numbers is not null then
      foreach d in array w.day_numbers loop
        if d between 1 and 7 and v_assigned[d] is null then
          v_assigned[d] := w.id;
          placed := true;
        end if;
      end loop;
    end if;
    if not placed then v_unplaced := v_unplaced || w.id; end if;
  end loop;
  for d in 1..7 loop
    exit when coalesce(array_length(v_unplaced, 1), 0) = 0;
    if v_assigned[d] is null then
      v_assigned[d] := v_unplaced[1];
      v_unplaced := v_unplaced[2:];
    end if;
  end loop;

  for v_week in 1..v_weeks loop
    insert into public.weekly_plans (user_id, program_id, week_number, start_date, end_date, assigned_by)
    values (
      p_client_id, p_program_id, v_week,
      p_week_start + (v_week - 1) * 7,
      p_week_start + (v_week - 1) * 7 + 6,
      auth.uid()
    )
    returning id into v_plan_id;

    for v_day in 1..7 loop
      v_workout := v_assigned[v_day];
      insert into public.workout_days (weekly_plan_id, day_number, day_name, workout_id, is_rest_day)
      values (v_plan_id, v_day, day_names[v_day], v_workout, v_workout is null);
    end loop;
    v_created := v_created + 1;
  end loop;

  return v_created;
end;
$$;

revoke all on function public.assign_program_to_client(uuid, uuid, date) from public, anon;
grant execute on function public.assign_program_to_client(uuid, uuid, date) to authenticated;

-- ---------------------------------------------------------------------
-- Repair the half-applied assignment: drop the orphan week-1 row (its
-- 0 workout_days make it invisible anyway) and recreate the full program
-- for that client with the coach as assigned_by — the same result the
-- coach's tap was supposed to produce. Direct SQL rather than the function:
-- a migration has no auth.uid(), so assigned_by must be passed explicitly.
do $$
declare
  v_client uuid;
  v_coach uuid := '210a1ff5-f27c-4cfd-8776-e9ea9289b86e'; -- coachdragonn@gmail.com
  v_program uuid := '2f4b27ec-bab3-458b-b2dd-c481280bea19';
  v_orphan uuid := '271fc480-8eec-4fb1-b8ac-f22504ebb7cc';
  v_week_start date := date '2026-09-07';
  v_weeks int;
  v_week int;
  v_plan uuid;
  v_days int;
  v_total_days int := 0;
  w record;
  v_assigned uuid[] := array_fill(null::uuid, array[7]);
  d int;
  day_names text[] := array['Понеделник','Вторник','Среда','Четврток','Петок','Сабота','Недела'];
begin
  select id into v_client from public.profiles where lower(email) = 'filipmicevski04@gmail.com';
  if v_client is null then raise exception 'client not found'; end if;

  select greatest(1, coalesce(duration_weeks, 1)) into v_weeks from public.programs where id = v_program;
  raise notice 'DIAG repair: program % duration_weeks=%', v_program, v_weeks;

  -- guard: only touch the known orphan, and only if it is still empty
  select count(*) into v_days from public.workout_days where weekly_plan_id = v_orphan;
  if v_days <> 0 then
    raise exception 'orphan plan % unexpectedly has % workout_days — aborting repair', v_orphan, v_days;
  end if;
  delete from public.weekly_plans where id = v_orphan and user_id = v_client;

  for w in select id, day_numbers from public.workouts where program_id = v_program order by created_at loop
    if w.day_numbers is not null then
      foreach d in array w.day_numbers loop
        if d between 1 and 7 and v_assigned[d] is null then v_assigned[d] := w.id; end if;
      end loop;
    end if;
  end loop;

  for v_week in 1..v_weeks loop
    insert into public.weekly_plans (user_id, program_id, week_number, start_date, end_date, assigned_by)
    values (v_client, v_program, v_week, v_week_start + (v_week-1)*7, v_week_start + (v_week-1)*7 + 6, v_coach)
    returning id into v_plan;
    for d in 1..7 loop
      insert into public.workout_days (weekly_plan_id, day_number, day_name, workout_id, is_rest_day)
      values (v_plan, d, day_names[d], v_assigned[d], v_assigned[d] is null);
      v_total_days := v_total_days + 1;
    end loop;
  end loop;

  raise notice 'DIAG repair done: % week(s), % workout_days created for client %', v_weeks, v_total_days, v_client;
end $$;

commit;
