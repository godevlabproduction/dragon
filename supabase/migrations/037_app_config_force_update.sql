begin;

-- 037 — server-controlled minimum app version (force-update gate).
--
-- Every bug this month that "came back" turned out to be a user on an
-- older build that predated the fix (coach on build 24, a client on an old
-- Android build). The app now checks this row on launch and on every
-- return to foreground; if the running native build is below the minimum
-- for its platform it shows a blocking "update required" screen with a
-- store link and nothing else. Raising the minimum is a one-row UPDATE —
-- no rebuild — so once a build carrying the gate is out, every later
-- forced update is instant.
--
-- Single row, id = 'default'. Build values are compared segment-wise
-- numerically on the client ("1.0.25" < "1.0.26"; "12" < "13"), matching
-- what EAS writes into the binaries (iOS CFBundleVersion "1.0.N", Android
-- versionCode). '0' = not enforced.
create table if not exists public.app_config (
  id text primary key,
  min_ios_build text not null default '0',
  min_android_build text not null default '0',
  ios_store_url text,
  android_store_url text,
  message text,
  updated_at timestamptz not null default now()
);

insert into public.app_config (id, min_ios_build, min_android_build, ios_store_url, android_store_url, message)
values (
  'default',
  '0',
  '0',
  'https://apps.apple.com/app/id6791649204',
  'https://play.google.com/store/apps/details?id=com.dragonfitness.app',
  null
)
on conflict (id) do nothing;

alter table public.app_config enable row level security;

-- The check runs before/regardless of login, so anon must be able to read
-- it. Nothing here is sensitive. No client write path at all — changes go
-- through SQL / the dashboard only.
drop policy if exists "anyone_reads_app_config" on public.app_config;
create policy "anyone_reads_app_config" on public.app_config
  for select to anon, authenticated using (true);

commit;
