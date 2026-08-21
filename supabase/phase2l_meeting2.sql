-- Phase 2L: second meeting batch (applied 2026-07-29 via Management API).
alter table profiles add column if not exists gender text check (gender in ('male','female'));
alter table profiles add column if not exists birth_date date;
alter table exercises add column if not exists target text; -- sub-muscle (delts, lats, glutes...) backfilled from Vital metadata
alter table posts add column if not exists status text not null default 'approved' check (status in ('pending','approved'));
create table if not exists user_goals (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references profiles(id) on delete cascade,
  title text not null,
  period text not null default 'weekly' check (period in ('weekly','monthly')),
  target int not null default 1 check (target > 0),
  progress int not null default 0 check (progress >= 0),
  created_at timestamptz not null default now()
);
alter table user_goals enable row level security;
create policy user_goals_own on user_goals for all using (auth.uid() = user_id) with check (auth.uid() = user_id);
