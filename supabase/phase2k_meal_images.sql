-- Phase 2K: meal images.
-- Coach attaches an image to a meal template (web, uploaded to R2); the URL is
-- copied onto meal_plan_items when the template is added to a plan so clients
-- see the image in their assigned plan on mobile.
-- Applied to orvynqqtcanhefrimium on 2026-07-27 via the Management API.

alter table meal_templates add column if not exists image_url text;
alter table meal_plan_items add column if not exists image_url text;
