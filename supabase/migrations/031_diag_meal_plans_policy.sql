-- DIAGNOSTIC ONLY, no schema/data change.
do $$
declare
  pol record;
  coach record;
begin
  for pol in
    select polname, pg_get_expr(polqual, polrelid) as using_expr,
           pg_get_expr(polwithcheck, polrelid) as check_expr
    from pg_policy
    where polrelid = 'public.meal_plans'::regclass
  loop
    raise notice 'DIAG policy: % USING=% CHECK=%', pol.polname, pol.using_expr, pol.check_expr;
  end loop;

  select id, email, is_trainer, updated_at
  into coach
  from public.profiles
  where email = 'coachdragonn@gmail.com';
  raise notice 'DIAG coach profile: id=% is_trainer=% updated_at=%', coach.id, coach.is_trainer, coach.updated_at;

  raise notice 'DIAG is_trainer() def: %', pg_get_functiondef('public.is_trainer()'::regprocedure);
end $$;
