begin;

-- 044 — two fixes surfaced by the same live incident (12 Sep 2026).
--
-- (1) RLS gap: a client can read the workouts / workout_exercises /
-- exercises of a program assigned to them (013_read_assigned_workout_content
-- added users_read_assigned_* for those), but NOT the programs row itself —
-- programs only has free→starter / premium→all / trainer / own-created.
-- So for a FREE-tier client assigned a non-starter program, every
-- `program:programs(...)` join comes back NULL; MyProgramsScreen drops
-- rows with a null program (`.filter(p => !!p)`), so the plan is silently
-- invisible in "Мои планови", and "План" shows it nameless. Same shape as
-- the 013 policies: readable iff it is assigned to you.
drop policy if exists users_read_assigned_programs on public.programs;
create policy users_read_assigned_programs on public.programs
  for select
  using (
    id in (select wp.program_id from public.weekly_plans wp where wp.user_id = auth.uid())
  );

-- (2) Orphan cleanup for filipmicevski04@gmail.com: the assign flow's
-- second insert kept failing on the coach's device, each attempt leaving a
-- weekly_plans row with zero workout_days. 041 replaced the first one with
-- a complete 4-week assignment; a further empty week-1 row appeared since
-- (another attempt). Remove any zero-day rows for THIS client only — a
-- plan with no days is never a valid state — and leave the complete ones.
do $$
declare
  v_client uuid;
  r record;
  n int := 0;
begin
  select id into v_client from public.profiles where lower(email) = 'filipmicevski04@gmail.com';
  for r in
    select w.id, w.week_number, w.created_at
    from public.weekly_plans w
    where w.user_id = v_client
      and not exists (select 1 from public.workout_days d where d.weekly_plan_id = w.id)
  loop
    raise notice 'DIAG deleting orphan plan % (week %, created %, 0 workout_days)', r.id, r.week_number, r.created_at;
    delete from public.weekly_plans where id = r.id;
    n := n + 1;
  end loop;
  raise notice 'DIAG orphan cleanup: % row(s) removed', n;

  for r in
    select w.week_number, w.start_date,
           (select count(*) from public.workout_days d where d.weekly_plan_id = w.id) as days
    from public.weekly_plans w where w.user_id = v_client order by w.week_number
  loop
    raise notice 'DIAG remaining: week % from % days=%', r.week_number, r.start_date, r.days;
  end loop;
end $$;

commit;
