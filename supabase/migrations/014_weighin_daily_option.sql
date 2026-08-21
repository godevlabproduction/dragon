-- Client-owned weigh-in reminder can now be "every day" as well as a
-- specific weekday (weekly_weighin_day, added in 012). When
-- weekly_weighin_daily is true, weekly_weighin_day is ignored/irrelevant.
alter table profiles
  add column if not exists weekly_weighin_daily boolean not null default false;
