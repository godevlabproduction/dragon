-- chat-media was a private bucket with signed URLs (1yr TTL) stored on
-- messages. Two problems: (1) the URL eventually expires and old media
-- breaks, (2) the RECIPIENT can never re-sign it — the SELECT policy only
-- allowed the uploader's own folder, so only the sender could regenerate a
-- fresh link. Switching to a public bucket (same shape as feed-images /
-- meal-images: anyone can read, only the owner can write/delete their own
-- folder) removes signed-URL expiry entirely; the random path
-- (`{userId}/{timestamp}-{random}.ext`) is unguessable, matching the
-- security posture already used for feed and meal photos.
UPDATE storage.buckets SET public = true WHERE id = 'chat-media';

DROP POLICY IF EXISTS "chat-media read own" ON storage.objects;

CREATE POLICY "chat-media read all"
ON storage.objects FOR SELECT
USING (bucket_id = 'chat-media');
