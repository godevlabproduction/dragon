-- Reactions, quoted replies, and edited-message tracking for both chat
-- systems (coach chat `messages`, friend DMs `dm_messages`). reactions is
-- a map of emoji -> array of user ids who reacted, e.g. {"❤️": ["uuid1"]}.
-- reply_to_id points at another row in the SAME table (nullable, no
-- enforced FK across the two systems since they're separate tables).

ALTER TABLE messages ADD COLUMN IF NOT EXISTS reactions jsonb NOT NULL DEFAULT '{}'::jsonb;
ALTER TABLE messages ADD COLUMN IF NOT EXISTS reply_to_id uuid REFERENCES messages(id) ON DELETE SET NULL;
ALTER TABLE messages ADD COLUMN IF NOT EXISTS edited_at timestamptz;

ALTER TABLE dm_messages ADD COLUMN IF NOT EXISTS reactions jsonb NOT NULL DEFAULT '{}'::jsonb;
ALTER TABLE dm_messages ADD COLUMN IF NOT EXISTS reply_to_id uuid REFERENCES dm_messages(id) ON DELETE SET NULL;
ALTER TABLE dm_messages ADD COLUMN IF NOT EXISTS edited_at timestamptz;
