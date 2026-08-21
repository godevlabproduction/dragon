-- Free-tier / non-premium clients could not read workouts/workout_exercises/
-- exercises for a coach-assigned program unless it happened to be marked
-- is_starter or the client happened to be premium (users_read_workouts,
-- users_read_workout_exercises via workout_id join, free_users_read_starter_
-- exercises / premium_users_read_all_exercises). A workout genuinely
-- assigned to the client via their own weekly_plans/workout_days was never
-- covered, so the exercise list on the "План" screen would silently render
-- empty for those clients. These policies grant read access whenever the
-- row is referenced by one of the current user's own weekly_plans, regardless
-- of tier or starter status.

create policy "users_read_assigned_workouts" on workouts for select
using (
  id in (
    select wd.workout_id from workout_days wd
    join weekly_plans wp on wp.id = wd.weekly_plan_id
    where wp.user_id = auth.uid()
  )
);

create policy "users_read_assigned_workout_exercises" on workout_exercises for select
using (
  workout_id in (
    select wd.workout_id from workout_days wd
    join weekly_plans wp on wp.id = wd.weekly_plan_id
    where wp.user_id = auth.uid()
  )
);

create policy "users_read_assigned_exercises" on exercises for select
using (
  id in (
    select we.exercise_id from workout_exercises we
    join workout_days wd on wd.workout_id = we.workout_id
    join weekly_plans wp on wp.id = wd.weekly_plan_id
    where wp.user_id = auth.uid()
  )
);
