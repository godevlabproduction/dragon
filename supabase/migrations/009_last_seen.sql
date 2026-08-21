-- Presence/last-active status. A heartbeat column, not real-time presence
-- channels: the client stamps its own row every ~90s while foregrounded,
-- and any viewer reads it to show "Онлајн" (recent) or "Активен пред Xm".
-- Simpler and more robust across multiple devices/tabs than tracking join/
-- leave events on a presence channel.
ALTER TABLE profiles ADD COLUMN IF NOT EXISTS last_seen_at timestamptz;

-- public_profiles is what friend-DM code reads to see the OTHER (non-trainer)
-- party · profiles' own RLS only lets you read your own row, a trainer's
-- row, or (if you're the trainer) any row, so two ordinary clients can't
-- see each other's raw profiles row. Add last_seen_at here too so DM
-- presence works for that path, not just coach<->client chat.
CREATE OR REPLACE VIEW public.public_profiles AS
SELECT id, username, full_name, avatar_url, is_trainer, created_at, last_seen_at
FROM public.profiles;
