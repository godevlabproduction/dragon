-- A workout can now be scheduled on multiple days of the week (e.g. a
-- "Грб/Бицепс" workout run twice a week) instead of exactly one. Adds a new
-- `day_numbers smallint[]` column, backfilled from the existing single
-- `day_number` column. Application code has fully switched to
-- `day_numbers` · the old `day_number` column is left in place (unused,
-- not dropped) as a safety margin rather than risking a destructive
-- migration on production data. It can be dropped in a later cleanup once
-- the new column has been stable for a while.
alter table workouts add column if not exists day_numbers smallint[] null;

update workouts
set day_numbers = array[day_number]
where day_number is not null and day_numbers is null;
