-- Coach "story" page (bio, achievements, quotes, hero photo) — a
-- single-row-per-trainer content block, editable from the web dashboard,
-- displayed in the mobile app. Public content: readable by anyone,
-- including pre-login (the Welcome screen entry point taps into this
-- before a session exists), writable only by the trainer themselves.

begin;

create table if not exists public.coach_story (
  id uuid primary key default gen_random_uuid(),
  trainer_id uuid not null references public.profiles(id) on delete cascade,
  hero_photo_url text,
  bio text,
  achievements jsonb not null default '[]'::jsonb,
  quotes jsonb not null default '[]'::jsonb,
  updated_at timestamptz not null default now()
);

create unique index if not exists coach_story_trainer_unique on public.coach_story (trainer_id);

alter table public.coach_story enable row level security;

-- Public marketing content, no PII — readable by anyone, including anon
-- (guest mode / pre-login Welcome screen never carries a real auth.uid()).
drop policy if exists coach_story_select_all on public.coach_story;
create policy coach_story_select_all on public.coach_story
  for select
  using (true);

drop policy if exists coach_story_manage_own on public.coach_story;
create policy coach_story_manage_own on public.coach_story
  for all
  using (trainer_id = auth.uid() and public.is_trainer())
  with check (trainer_id = auth.uid() and public.is_trainer());

create or replace function public.touch_coach_story()
returns trigger
language plpgsql
set search_path = public, pg_temp
as $$
begin
  new.updated_at := now();
  return new;
end;
$$;

drop trigger if exists touch_coach_story on public.coach_story;
create trigger touch_coach_story
  before update on public.coach_story
  for each row execute function public.touch_coach_story();

commit;
