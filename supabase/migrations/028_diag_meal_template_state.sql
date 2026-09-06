-- DIAGNOSTIC ONLY, no schema/data change — prints the live state of the
-- specific meal_templates row that's failing to save, plus who the coach
-- account actually is, so we can see exactly what's mismatched instead of
-- guessing further.
do $$
declare
  r record;
  coach record;
begin
  select id, created_by, name, prep_notes, updated_at
  into r
  from public.meal_templates
  where id = '18c144ac-6aab-4cbb-b68f-52f732a3f0dc';

  if r.id is null then
    raise notice 'DIAG: no meal_templates row with that id exists at all';
  else
    raise notice 'DIAG: template id=% created_by=% name=% prep_notes=% updated_at=%',
      r.id, r.created_by, r.name, coalesce(r.prep_notes, '<NULL>'), r.updated_at;
  end if;

  for coach in select id, email, is_trainer from public.profiles where is_trainer loop
    raise notice 'DIAG: trainer profile id=% email=% is_trainer=%', coach.id, coach.email, coach.is_trainer;
  end loop;
end $$;
