-- Real bug found live while testing 021 (not introduced by it): the
-- pre-existing "coach manages own meal templates" policy was
-- `FOR ALL USING (created_by = auth.uid())` with no WITH CHECK — the
-- same missing-check shape as C1 (017_security_hardening.sql). Postgres
-- reuses USING as the INSERT check when none is given, and USING here
-- only compares the client-supplied `created_by` column against the
-- caller's own id — so ANY authenticated user (not just the trainer)
-- could INSERT a row by setting created_by to their own uuid, since that
-- trivially satisfies "created_by = auth.uid()". Confirmed live: a POST
-- as the demo client with created_by set to their own id returned 201.
--
-- meal_plans/meal_plan_items/meal_plan_assignments do NOT have this gap
-- — their ALL policies already gate on is_trainer() (a real role check,
-- not a client-controlled column), confirmed via a live pg_policies
-- query. This migration brings meal_templates in line with that same
-- correct pattern.

begin;

drop policy if exists "coach manages own meal templates" on public.meal_templates;
create policy "coach manages own meal templates" on public.meal_templates
  for all
  using (created_by = auth.uid() and public.is_trainer())
  with check (created_by = auth.uid() and public.is_trainer());

commit;
