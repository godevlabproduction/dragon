-- reassign_push_token (010_fix_push_token_reassign_idor.sql) took
-- p_device_type as plain text and assigned it straight to push_tokens.
-- device_type, which is a Postgres enum ('ios'|'android'), not text —
-- every call failed with 42804. Cast explicitly; the client already only
-- ever sends Platform.OS ('ios'|'android'), which matches the enum labels.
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
  VALUES (auth.uid(), p_token, p_device_type::device_type)
  ON CONFLICT (expo_push_token) DO UPDATE
    SET user_id = auth.uid(),
        device_type = coalesce(excluded.device_type, push_tokens.device_type);
END;
$$;

REVOKE ALL ON FUNCTION public.reassign_push_token(text, text) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.reassign_push_token(text, text) TO authenticated;
