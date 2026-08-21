-- phase2g_chat_media.sql. audio / image / video messages in chat + DMs.
--
-- Media lives in a PRIVATE `chat-media` bucket under a per-user folder
-- (chat-media/{sender_id}/{uuid.ext}). The sender uploads to their own folder,
-- then creates a long-lived signed URL and stores it in `media_url`. recipients
-- load that signed URL directly (signed URLs bypass storage RLS), so we don't
-- need a recipient-aware read policy. `media_type` is image|audio|video;
-- `media_meta` holds duration_ms / width / height / size_bytes.
--
-- Re-runnable.

-- ---- message columns (public.messages = coach<->client, dm_messages = friend DMs) ----
alter table public.messages    add column if not exists media_url  text;
alter table public.messages    add column if not exists media_type text;
alter table public.messages    add column if not exists media_meta jsonb;
alter table public.dm_messages add column if not exists media_url  text;
alter table public.dm_messages add column if not exists media_type text;
alter table public.dm_messages add column if not exists media_meta jsonb;

alter table public.messages
  drop constraint if exists messages_media_type_chk;
alter table public.messages
  add constraint messages_media_type_chk
  check (media_type is null or media_type in ('image','audio','video'));
alter table public.dm_messages
  drop constraint if exists dm_messages_media_type_chk;
alter table public.dm_messages
  add constraint dm_messages_media_type_chk
  check (media_type is null or media_type in ('image','audio','video'));

-- ---- private storage bucket ----
insert into storage.buckets (id, name, public)
values ('chat-media', 'chat-media', false)
on conflict (id) do nothing;

-- ---- bucket RLS: users act only within their own {uid}/ folder ----
drop policy if exists "chat-media insert own" on storage.objects;
create policy "chat-media insert own" on storage.objects
  for insert to authenticated
  with check (bucket_id = 'chat-media' and (storage.foldername(name))[1] = auth.uid()::text);

drop policy if exists "chat-media read own" on storage.objects;
create policy "chat-media read own" on storage.objects
  for select to authenticated
  using (bucket_id = 'chat-media' and (storage.foldername(name))[1] = auth.uid()::text);

drop policy if exists "chat-media delete own" on storage.objects;
create policy "chat-media delete own" on storage.objects
  for delete to authenticated
  using (bucket_id = 'chat-media' and (storage.foldername(name))[1] = auth.uid()::text);
