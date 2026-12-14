begin;

-- 049 — photo, video and voice messages between friends.
--
-- dm_messages only accepted text or a shared card, so a media message sent
-- without a caption (every voice message) was refused with 23514 after the
-- file had already been uploaded. Coach messages have no such rule.
-- An empty message with no text, card or media is still refused.

alter table public.dm_messages drop constraint if exists dm_messages_content_check;
alter table public.dm_messages add constraint dm_messages_content_check
  check (char_length(content) > 0 or card is not null or media_url is not null);

commit;
