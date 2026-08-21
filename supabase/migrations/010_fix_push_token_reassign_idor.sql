-- 003_fix_push_tokens_rls_reassignment.sql introduced
-- `USING (true) WITH CHECK (user_id = auth.uid())` on UPDATE to let a device
-- token be reassigned across accounts (needed because expo_push_token is
-- unique per-device, not per-user). USING(true) makes EVERY row visible for
-- UPDATE though, not just the one row the client's upsert targets — nothing
-- stops a malicious authenticated client from running an UPDATE with no (or
-- a broad) WHERE clause and reassigning every push_tokens row to itself,
-- mass-hijacking other users' notification delivery.
--
-- Fix: move reassignment into a SECURITY DEFINER function scoped to a
-- single expo_push_token value (owned by postgres, so it bypasses RLS
-- internally — the table owner is exempt from RLS by default). Remove the
-- broad UPDATE policy entirely; all writes now go through this function.

DROP POLICY IF EXISTS "users_reassign_push_tokens" ON push_tokens;
DROP POLICY IF EXISTS "users_insert_own_push_tokens" ON push_tokens;

CREATE OR REPLACE FUNCTION public.reassign_push_token(p_token text, p_device_type text DEFAULT NULL)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  IF p_token IS NULL OR length(p_token) = 0 THEN
    RAISE EXCEPTION 'p_token is required';
  END IF;
  INSERT INTO push_tokens (user_id, expo_push_token, device_type)
  VALUES (auth.uid(), p_token, p_device_type)
  ON CONFLICT (expo_push_token) DO UPDATE
    SET user_id = auth.uid(),
        device_type = coalesce(excluded.device_type, push_tokens.device_type);
END;
$$;

REVOKE ALL ON FUNCTION public.reassign_push_token(text, text) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.reassign_push_token(text, text) TO authenticated;
