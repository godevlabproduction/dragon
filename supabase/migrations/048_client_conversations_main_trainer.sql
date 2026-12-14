begin;

-- 048 — client conversations always go to the main trainer.
--
-- More than one profile can have is_trainer = true (a test login next to the
-- real coach). Installed app versions up to 1.1.x pick the trainer for a new
-- conversation with `is_trainer = true LIMIT 1` and no order, so a client
-- could be tied to the test login, whose chats the coach cannot see.
--
-- The main trainer is the one whose story the app shows (coach_story). The
-- new app version looks that up itself; this trigger gives the installed
-- versions the same result. Only conversations a client opens for themselves
-- are touched · a trainer who opens one with a client keeps their own id.

create or replace function public.route_client_conversation_to_main_trainer()
returns trigger
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  main_trainer uuid;
begin
  if new.user_id = auth.uid() then
    select cs.trainer_id into main_trainer
    from public.coach_story cs
    join public.profiles p on p.id = cs.trainer_id and p.is_trainer
    order by p.created_at
    limit 1;
    if main_trainer is not null then
      new.trainer_id := main_trainer;
    end if;
  end if;
  return new;
end;
$$;

revoke all on function public.route_client_conversation_to_main_trainer() from public, anon, authenticated;

drop trigger if exists route_client_conversation_to_main_trainer on public.conversations;
create trigger route_client_conversation_to_main_trainer
  before insert on public.conversations
  for each row execute function public.route_client_conversation_to_main_trainer();

commit;
