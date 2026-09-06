begin;

-- Data repair, not a schema change. meal_templates.created_by is
-- ON DELETE SET NULL (018) — any template created while signed in as an
-- account that was later deleted (e.g. today's account-deletion testing)
-- now has created_by = NULL. RLS's "created_by = auth.uid()" can never
-- match NULL, so that row became permanently un-editable for EVERYONE,
-- including the real coach — an UPDATE against it silently matches zero
-- rows and PostgREST still returns 204, so it looks like a successful
-- save from the client that just quietly does nothing.
--
-- Scoped to created_by IS NULL only — this can only happen via the
-- ON DELETE SET NULL cascade, never via normal creation (personal
-- recipes always have a real creator), so this can't misattribute
-- anyone's actual personal recipe to the coach.
update public.meal_templates
set created_by = (select id from public.profiles where is_trainer limit 1)
where created_by is null
  and exists (select 1 from public.profiles where is_trainer);

commit;
