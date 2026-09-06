-- Food tab, part 3: the meal-images storage bucket's INSERT/DELETE
-- policies were trainer-only (meal_images_trainer_insert/_delete), so a
-- client creating their own personal recipe (023) could never attach a
-- photo — uploadMealImage() would hit storage RLS even though the
-- meal_templates row itself now allows it. Adds an own-folder upload
-- policy: any authenticated user may write under their own
-- <uid>/... prefix (uploadMealImage() already paths by the caller's own
-- id), matching the folder-ownership check already used elsewhere in
-- this schema (delete_own_account()'s storage cleanup, migrations/018).

begin;

drop policy if exists "meal_images_own_insert" on storage.objects;
create policy "meal_images_own_insert" on storage.objects
  for insert
  with check (
    bucket_id = 'meal-images'
    and (storage.foldername(name))[1] = auth.uid()::text
  );

drop policy if exists "meal_images_own_delete" on storage.objects;
create policy "meal_images_own_delete" on storage.objects
  for delete
  using (
    bucket_id = 'meal-images'
    and (storage.foldername(name))[1] = auth.uid()::text
  );

commit;
