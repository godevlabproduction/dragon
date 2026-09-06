-- L4 (21 Aug 2026), second half. review-login's rate limiter was pure
-- in-memory state — reset on every cold start, which Deno edge functions
-- hit often, effectively giving an attacker a fresh budget on demand. The
-- first half (only count FAILED attempts, not successes) shipped in the
-- function code already; this adds the persistent-counter half.
--
-- Two buckets, same shape as the in-memory version: one row per source IP,
-- one 'global' row so rotating IPs can't route around the per-IP cap.
-- Written only by review-login via the service-role key, which bypasses
-- RLS — RLS is still enabled with zero policies as a deny-all backstop so
-- anon/authenticated can never read or write attempt history directly.

begin;

create table if not exists public.review_login_attempts (
  bucket_key text primary key,
  attempt_count integer not null default 0,
  window_started_at timestamptz not null default now()
);

alter table public.review_login_attempts enable row level security;

-- Atomic "record one failure" — resets the window if it has expired,
-- otherwise increments in place. A single UPSERT ... ON CONFLICT DO UPDATE
-- is race-safe under concurrent requests in a way a JS read-then-write
-- round trip would not be.
create or replace function public.review_login_record_failure(p_bucket_key text, p_window_seconds integer)
returns integer
language sql
security definer
set search_path = public, pg_temp
as $$
  insert into public.review_login_attempts (bucket_key, attempt_count, window_started_at)
  values (p_bucket_key, 1, now())
  on conflict (bucket_key) do update
    set attempt_count = case
          when public.review_login_attempts.window_started_at < now() - make_interval(secs => p_window_seconds)
          then 1
          else public.review_login_attempts.attempt_count + 1
        end,
        window_started_at = case
          when public.review_login_attempts.window_started_at < now() - make_interval(secs => p_window_seconds)
          then now()
          else public.review_login_attempts.window_started_at
        end
  returning attempt_count;
$$;
revoke all on function public.review_login_record_failure(text, integer) from public, anon, authenticated;

-- Read-only check, current-window-aware — a row from an EXPIRED window
-- doesn't count against the caller even if attempt_count is high.
create or replace function public.review_login_is_locked_out(p_bucket_key text, p_max_attempts integer, p_window_seconds integer)
returns boolean
language sql
stable
security definer
set search_path = public, pg_temp
as $$
  select coalesce(
    (
      select attempt_count > p_max_attempts
      from public.review_login_attempts
      where bucket_key = p_bucket_key
        and window_started_at >= now() - make_interval(secs => p_window_seconds)
    ),
    false
  );
$$;
revoke all on function public.review_login_is_locked_out(text, integer, integer) from public, anon, authenticated;

commit;
