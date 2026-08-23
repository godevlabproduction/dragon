begin;

-- 025 — public.delete_own_account() raised '42501 permission denied' on the
-- `delete from auth.users` line: even as SECURITY DEFINER, the function
-- owner doesn't have DELETE on auth.users in this project (Supabase keeps
-- that schema locked down — direct SQL against auth.users isn't the
-- supported path). The supported path is the Auth Admin API
-- (auth.admin.deleteUser), which only the service_role key can call, so the
-- actual account removal now happens in the delete-own-account Edge
-- Function instead of here.
--
-- This function is trimmed to just the part SQL can safely do: the storage
-- cleanup CASCADE can't reach. Renamed so nothing reads it as "the account
-- is gone after calling this" — it no longer is. The Edge Function calls
-- this (forwarding the caller's own JWT, so auth.uid() still scopes it to
-- themselves) and then calls admin.deleteUser(), whose cascade from
-- auth.users -> profiles -> everything else handles the rest.
drop function if exists public.delete_own_account();

create or replace function public.cleanup_own_storage_objects()
returns void
language plpgsql
security definer
set search_path = public, pg_temp, storage
as $$
declare
  uid uuid := auth.uid();
begin
  if uid is null then
    raise exception 'authentication required' using errcode = '42501';
  end if;

  delete from storage.objects
  where owner = uid
     or (bucket_id in ('chat-media', 'feed-images', 'meal-images', 'avatars', 'progress-photos')
         and (storage.foldername(name))[1] = uid::text);
end;
$$;
revoke all on function public.cleanup_own_storage_objects() from public, anon;
grant execute on function public.cleanup_own_storage_objects() to authenticated;

commit;
