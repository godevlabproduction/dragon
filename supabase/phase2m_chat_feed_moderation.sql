-- Phase 2m · chat unsend + feed approval policies.
--
-- 1. dm_messages has no DELETE policy, so "Отповикај" (unsend) in friend DMs
--    silently deletes 0 rows. Allow the sender to delete their own message.
-- 2. posts has no UPDATE policy, so the trainer cannot approve pending client
--    posts (status 'pending' -> 'approved'). Allow trainers to update posts.
--
-- (posts.status text default 'approved' already exists; messages already has
-- an ALL policy covering DELETE for premium participants and trainers.)

create policy dm_messages_delete_sender
  on public.dm_messages
  for delete
  using ((auth.uid() = sender_id) and is_dm_participant(conversation_id));

create policy posts_update_trainer
  on public.posts
  for update
  using (is_trainer())
  with check (is_trainer());
