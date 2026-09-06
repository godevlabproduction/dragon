-- Food tab, part 2 (22 Aug 2026): two variants requested —
-- (1) clients can create their own private recipes, (2) the coach's
-- library gets freeform category labels ("Пред тренинг" etc.) to group
-- into sub-sections.
--
-- category is nullable text, coach-only in practice (clients never set it
-- — "my recipes" stays a flat list, no sub-sections requested for it).
--
-- Personal recipes reuse meal_templates rather than a new table — same
-- shape (name/macros/components/prep_notes/image_url), same RLS
-- primitive this migration adds. Privacy falls out of the existing
-- policies composing correctly, not from a new check: the client-read
-- policy (021) only ever matches rows whose author is_trainer, so a
-- row created_by a non-trainer client is never visible to any OTHER
-- client — it only becomes visible to its own author via the new policy
-- below. No separate "is_personal" flag needed; it's fully derived from
-- who created the row.

begin;

alter table public.meal_templates add column if not exists category text;

-- Replaces (not layers on top of) "coach manages own meal templates"
-- (022) — that policy's `created_by = auth.uid() AND is_trainer()` is
-- strictly narrower than this one and would become dead/redundant
-- permissive-OR'd alongside it, which is confusing to audit later even
-- though harmless. One correct "own row" policy instead of two
-- overlapping ones.
drop policy if exists "coach manages own meal templates" on public.meal_templates;
drop policy if exists "users_manage_own_recipes" on public.meal_templates;
create policy "users_manage_own_recipes" on public.meal_templates
  for all
  using (created_by = auth.uid())
  with check (created_by = auth.uid());

commit;
