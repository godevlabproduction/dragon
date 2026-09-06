-- Food tab (22 Aug 2026): meal_templates only had one policy — FOR ALL
-- USING (created_by = auth.uid()) — so only the trainer who authored a
-- template could ever read it. Clients had zero access, which blocks the
-- whole feature: browsing the coach's recipe library from the mobile app.
--
-- Adds a client-facing SELECT-only policy: any authenticated user may read
-- a template whose author is a real trainer. Single-coach app (see
-- migrations/017's H1 note), so this is "the coach's templates, readable
-- by anyone signed in" — not "everyone's templates readable by everyone",
-- since only the trainer ever creates rows here. The existing ALL policy
-- is untouched, still the only path for create/update/delete.

begin;

drop policy if exists "clients_read_trainer_meal_templates" on public.meal_templates;
create policy "clients_read_trainer_meal_templates" on public.meal_templates
  for select
  using (
    exists (
      select 1 from public.profiles p
      where p.id = meal_templates.created_by and p.is_trainer
    )
  );

commit;
