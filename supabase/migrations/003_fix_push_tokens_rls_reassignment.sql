-- push_tokens.expo_push_token is UNIQUE per physical device, not per user.
-- The client upserts on that column (onConflict: 'expo_push_token'), so
-- logging into the same device/simulator as a different account resolves
-- to an UPDATE on a row still owned by the previous user. The old
-- single FOR ALL policy checked `user_id = auth.uid()` against the row's
-- CURRENT owner, blocking that reassignment with a 42501 RLS violation.
-- Split into per-operation policies: UPDATE stays visible to any
-- authenticated user (USING (true)) but the new value must still belong
-- to the caller (WITH CHECK), so a token can be reassigned but never
-- pointed at someone else.

DROP POLICY IF EXISTS "users_manage_own_push_tokens" ON push_tokens;

CREATE POLICY "users_select_own_push_tokens"
ON push_tokens FOR SELECT
USING (user_id = auth.uid());

CREATE POLICY "users_insert_own_push_tokens"
ON push_tokens FOR INSERT
WITH CHECK (user_id = auth.uid());

CREATE POLICY "users_reassign_push_tokens"
ON push_tokens FOR UPDATE
USING (true)
WITH CHECK (user_id = auth.uid());

CREATE POLICY "users_delete_own_push_tokens"
ON push_tokens FOR DELETE
USING (user_id = auth.uid());
