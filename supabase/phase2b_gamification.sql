-- ============================================================
-- DRAGON — PHASE 2b: GAMIFICATION (streaks, XP, achievements)
-- ============================================================
-- One SECURITY DEFINER RPC returns every stat the app needs;
-- levels + badge definitions live in app code (single source:
-- mobile/src/utils/gamification.ts). Streaks are WEEK-based
-- (consecutive calendar weeks with >= 1 completed workout) —
-- day streaks are wrong for training plans with rest days.
--
-- XP formula (keep in sync with the app's display copy):
--   workout 50 · weight entry 10 · post 20 · comment 5
--   like received 3 · friend 15
--
-- Privacy: callable for yourself always; for others only if
-- their share_progress is on (or caller is the trainer).
-- ============================================================

CREATE OR REPLACE FUNCTION public.get_gamification(target UUID DEFAULT auth.uid())
RETURNS JSONB LANGUAGE plpgsql SECURITY DEFINER STABLE AS $$
DECLARE
  can_view BOOLEAN;
  workouts INT;
  total_kg NUMERIC;
  weight_entries INT;
  early_workouts INT;
  posts_count INT;
  comments_count INT;
  likes_received INT;
  friends_count INT;
  cur_streak INT := 0;
  best_streak INT := 0;
  this_week DATE := date_trunc('week', NOW())::date;
  xp INT;
BEGIN
  SELECT (target = auth.uid() OR share_progress OR public.is_trainer())
  INTO can_view FROM profiles WHERE id = target;
  IF can_view IS DISTINCT FROM true THEN RETURN NULL; END IF;

  SELECT COUNT(*),
         COUNT(*) FILTER (WHERE EXTRACT(HOUR FROM started_at) < 7)
  INTO workouts, early_workouts
  FROM workout_logs
  WHERE user_id = target AND completed_at IS NOT NULL;

  SELECT COALESCE(SUM((s->>'weight_kg')::numeric * (s->>'reps')::numeric), 0)
  INTO total_kg
  FROM workout_logs wl
  JOIN workout_log_exercises wle ON wle.workout_log_id = wl.id
  CROSS JOIN LATERAL jsonb_array_elements(wle.sets_completed) s
  WHERE wl.user_id = target AND wl.completed_at IS NOT NULL
    AND (s->>'weight_kg') IS NOT NULL AND (s->>'reps') IS NOT NULL;

  SELECT COUNT(*) INTO weight_entries FROM progress_entries WHERE user_id = target;
  SELECT COUNT(*) INTO posts_count FROM posts WHERE author_id = target;
  SELECT COUNT(*) INTO comments_count FROM post_comments WHERE author_id = target;
  SELECT COUNT(*) INTO likes_received
  FROM post_likes pl JOIN posts p ON p.id = pl.post_id
  WHERE p.author_id = target AND pl.user_id <> target;
  SELECT COUNT(*) INTO friends_count
  FROM friendships WHERE status = 'accepted' AND target IN (requester_id, addressee_id);

  -- week streaks: gaps-and-islands over distinct training weeks
  WITH weeks AS (
    SELECT DISTINCT date_trunc('week', started_at)::date AS wk
    FROM workout_logs
    WHERE user_id = target AND completed_at IS NOT NULL
  ),
  islands AS (
    SELECT wk,
           wk - (ROW_NUMBER() OVER (ORDER BY wk))::int * 7 AS grp
    FROM weeks
  ),
  runs AS (
    SELECT MIN(wk) AS run_start, MAX(wk) AS run_end, COUNT(*)::int AS len
    FROM islands GROUP BY grp
  )
  SELECT
    COALESCE(MAX(len), 0),
    -- the current streak is alive if its last week is this week or last week
    COALESCE(MAX(len) FILTER (WHERE run_end >= this_week - 7), 0)
  INTO best_streak, cur_streak
  FROM runs;

  xp := workouts * 50
      + weight_entries * 10
      + posts_count * 20
      + comments_count * 5
      + likes_received * 3
      + friends_count * 15;

  RETURN jsonb_build_object(
    'workouts_count', workouts,
    'total_kg', ROUND(total_kg),
    'weight_entries', weight_entries,
    'early_workouts', early_workouts,
    'posts_count', posts_count,
    'comments_count', comments_count,
    'likes_received', likes_received,
    'friends_count', friends_count,
    'current_streak_weeks', cur_streak,
    'best_streak_weeks', best_streak,
    'xp', xp
  );
END;
$$;
