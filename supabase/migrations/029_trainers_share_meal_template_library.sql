begin;

-- 029 — meal_templates' write policy (023) is strict ownership
-- (created_by = auth.uid()), needed so a client's personal recipe stays
-- private to them. But it also meant a coach library row is only
-- editable by the EXACT trainer account that created it — if a second
-- account is ever flagged is_trainer (e.g. a dev/test account used
-- alongside the real coach's), it silently can't touch the other
-- trainer's rows: the UPDATE matches zero rows under RLS and PostgREST
-- still returns 204, so it looks like a successful save that quietly did
-- nothing (confirmed live: 60ac440f... created a template, 210a1ff5...
-- couldn't edit it, no error, no visible sign why).
--
-- meal_plans/meal_plan_items already avoid this exact trap by gating on
-- is_trainer() rather than a specific owner id (022's own note). This
-- brings meal_templates' TRAINER-authored rows in line with that, without
-- touching the personal-recipe policy (023) at all — a client's own row
-- only matches this new policy if their OWN account is_trainer, which
-- personal-recipe authors by definition are not.
drop policy if exists "trainers_share_meal_template_library" on public.meal_templates;
create policy "trainers_share_meal_template_library" on public.meal_templates
  for all
  using (
    public.is_trainer()
    and exists (select 1 from public.profiles p where p.id = meal_templates.created_by and p.is_trainer)
  )
  with check (
    public.is_trainer()
    and (
      created_by is null
      or exists (select 1 from public.profiles p where p.id = created_by and p.is_trainer)
    )
  );

commit;
