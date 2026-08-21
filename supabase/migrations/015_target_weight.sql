-- Client-set goal weight, shown against the trend chart and used to project
-- an estimated date at the current rate of change. Purely informational.
alter table profiles
  add column if not exists target_weight_kg numeric null;
