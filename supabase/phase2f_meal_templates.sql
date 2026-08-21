-- phase2f_meal_templates.sql. coach's reusable "whole meals" library.
--
-- A meal template is a named dish the coach composes from ingredients (foods):
-- e.g. "Пилешко со ориз" = 150g chicken + 100g rice + 80g salad. Totals are
-- precomputed and stored for fast display + drag-into-plan; `components` keeps
-- the ingredient breakdown as JSONB so the coach can edit the meal later.
-- Dragging a template into a meal-plan cell creates a meal_plan_items row from
-- these totals. Owned per-coach (created_by = auth.uid()).
--
-- Re-runnable.

create table if not exists public.meal_templates (
  id uuid primary key default gen_random_uuid(),
  created_by uuid not null references auth.users(id) on delete cascade,
  name text not null,
  calories integer not null default 0,
  protein_g numeric,
  carbs_g numeric,
  fat_g numeric,
  components jsonb not null default '[]'::jsonb,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists meal_templates_created_by_idx
  on public.meal_templates (created_by, name);

alter table public.meal_templates enable row level security;

drop policy if exists "coach manages own meal templates" on public.meal_templates;
create policy "coach manages own meal templates"
  on public.meal_templates
  for all
  using (created_by = auth.uid())
  with check (created_by = auth.uid());
