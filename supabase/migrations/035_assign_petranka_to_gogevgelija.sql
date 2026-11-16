-- Data change (requested 6 Sep 2026): assign the "Petranka" meal plan to
-- the client account gogevgelija@gmail.com. Mirrors exactly what the
-- app's assign() does (useMealPlanBuilder.ts): deactivate any existing
-- active assignment first — a partial unique index allows only one active
-- assignment per user, so inserting before deactivating would fail — then
-- insert the new one. Aborts (whole transaction rolls back) if either the
-- profile or the plan can't be found, so nothing half-applies.
begin;

do $$
declare
  v_user uuid;
  v_plan uuid;
  v_coach uuid := '210a1ff5-f27c-4cfd-8776-e9ea9289b86e'; -- coachdragonn@gmail.com, the plan's author
  v_deactivated int;
begin
  select id into v_user from public.profiles where lower(email) = 'gogevgelija@gmail.com';
  if v_user is null then
    raise exception 'no profile with email gogevgelija@gmail.com';
  end if;

  select id into v_plan from public.meal_plans where name = 'Petranka';
  if v_plan is null then
    raise exception 'no meal plan named Petranka';
  end if;

  update public.meal_plan_assignments
  set is_active = false
  where user_id = v_user and is_active = true;
  get diagnostics v_deactivated = row_count;

  insert into public.meal_plan_assignments (plan_id, user_id, assigned_by)
  values (v_plan, v_user, v_coach);

  raise notice 'DIAG assigned Petranka (%) to user % · previous active assignments deactivated: %',
    v_plan, v_user, v_deactivated;
end $$;

commit;
