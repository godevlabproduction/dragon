-- Per-client weigh-in day (1=Mon..7=Sun). Coach-set, informational only —
-- it's a reporting/reminder label, it never restricts when a client can
-- actually log a weight entry.
alter table profiles
  add column if not exists weekly_weighin_day smallint
  check (weekly_weighin_day is null or (weekly_weighin_day between 1 and 7));
