begin;

-- 026 — meal_plan_items had no way to store an ingredient-level breakdown,
-- only flat calories/protein_g/carbs_g/fat_g. A trainer assigning a meal
-- from the library had no way to adjust individual ingredient grams for
-- one specific client's plan (e.g. a bigger portion) without it affecting
-- the shared meal_templates row.
--
-- Same shape as meal_templates.components (jsonb array of
-- {food_id, name, grams, kcal, protein, carbs, fat}) — copied in when a
-- template is picked, then independently editable per plan item from
-- there on, same "independent snapshot" pattern the rest of this table
-- already uses for name/calories/macros/prep_notes/image_url.
alter table public.meal_plan_items
  add column if not exists components jsonb not null default '[]'::jsonb;

commit;
