-- Storage bucket for meal photos (meal_plan_items.image_url / meal_templates.image_url).
-- Public bucket (same shape as feed-images): only trainers upload, everyone can view.
INSERT INTO storage.buckets (id, name, public)
VALUES ('meal-images', 'meal-images', true)
ON CONFLICT (id) DO NOTHING;

CREATE POLICY "meal_images_read_all"
ON storage.objects FOR SELECT
USING (bucket_id = 'meal-images');

CREATE POLICY "meal_images_trainer_insert"
ON storage.objects FOR INSERT
WITH CHECK (bucket_id = 'meal-images' AND is_trainer());

CREATE POLICY "meal_images_trainer_delete"
ON storage.objects FOR DELETE
USING (bucket_id = 'meal-images' AND is_trainer());
