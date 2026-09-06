-- ============================================================
-- DEMO SEED. client account for the client presentation
-- Client: gogevgelija@gmail.com (auth user created via admin API)
-- Re-runnable: cleans its own previous data first.
--
-- SAFETY (L15, 21 Aug 2026 punch list): the DELETE block below is
-- unconditional against whatever account currently holds this email.
-- If this email is ever reassigned to a real production account, a
-- careless re-run (a future reset, a copy-paste into another project)
-- would destroy their real history with no confirmation. There is no
-- separate dev/staging Supabase project to run this against instead
-- (see L3), so the real safeguard is a one-line, impossible-to-miss
-- confirmation gate: nothing below runs unless the caller explicitly
-- sets `app.confirm_demo_seed = 'yes'` first, e.g.:
--   SET app.confirm_demo_seed = 'yes';
--   \i demo_seed.sql
-- ============================================================

DO $$
BEGIN
  IF coalesce(current_setting('app.confirm_demo_seed', true), '') <> 'yes' THEN
    RAISE EXCEPTION 'demo_seed.sql refuses to run without an explicit confirmation. Run `SET app.confirm_demo_seed = ''yes'';` immediately before this script if you really mean to (re)seed gogevgelija@gmail.com — this DELETEs that account''s workout/plan/progress/conversation history first.';
  END IF;
END $$;

DO $$
DECLARE
  client_id UUID;
  trainer_id UUID;
  program_id UUID;
  w_push UUID; w_pull UUID; w_legs UUID;
  plan_id UUID;
  conv_id UUID;
  log1 UUID; log2 UUID; log3 UUID;
  week_start DATE := date_trunc('week', CURRENT_DATE)::date; -- Monday
  ex_bench UUID; ex_row UUID; ex_squat UUID; ex_press UUID;
  ex_curl UUID; ex_dip UUID; ex_lunge UUID; ex_bridge UUID; ex_dead UUID;
BEGIN
  SELECT id INTO client_id FROM auth.users WHERE email = 'gogevgelija@gmail.com';
  SELECT id INTO trainer_id FROM profiles WHERE is_trainer = true LIMIT 1;
  IF client_id IS NULL OR trainer_id IS NULL THEN
    RAISE EXCEPTION 'client or trainer missing';
  END IF;

  -- Profile (premium so chat/photos/full library are demoable)
  INSERT INTO profiles (id, email, username, full_name, subscription_tier, subscription_status, is_trainer)
  VALUES (client_id, 'gogevgelija@gmail.com', 'filip', 'Филип Мицевски', 'premium', 'active', false)
  ON CONFLICT (id) DO UPDATE
    SET subscription_tier = 'premium', subscription_status = 'active';

  -- Clean previous demo data for idempotent re-runs
  DELETE FROM workout_logs WHERE user_id = client_id;
  DELETE FROM weekly_plans WHERE user_id = client_id;
  DELETE FROM progress_entries WHERE user_id = client_id;
  DELETE FROM conversations WHERE user_id = client_id;
  DELETE FROM programs WHERE created_by = trainer_id AND name = 'Сила и Форма. 8 недели';

  -- Exercise ids
  SELECT id INTO ex_bench  FROM exercises WHERE name_en = 'Bench Press';
  SELECT id INTO ex_row    FROM exercises WHERE name_en = 'Bent-over Row';
  SELECT id INTO ex_squat  FROM exercises WHERE name_en = 'Squat';
  SELECT id INTO ex_press  FROM exercises WHERE name_en = 'Shoulder Press';
  SELECT id INTO ex_curl   FROM exercises WHERE name_en = 'Biceps Curl';
  SELECT id INTO ex_dip    FROM exercises WHERE name_en = 'Triceps Dip';
  SELECT id INTO ex_lunge  FROM exercises WHERE name_en = 'Lunge';
  SELECT id INTO ex_bridge FROM exercises WHERE name_en = 'Glute Bridge';
  SELECT id INTO ex_dead   FROM exercises WHERE name_en = 'Deadlift';

  -- Program + workouts
  INSERT INTO programs (name, description, duration_weeks, days_per_week, difficulty, is_starter, created_by)
  VALUES ('Сила и Форма. 8 недели', 'Програма за градење сила и мускулна маса, 3 тренинзи неделно.', 8, 3, 'intermediate', false, trainer_id)
  RETURNING id INTO program_id;

  INSERT INTO workouts (program_id, name, description, estimated_duration_minutes, created_by)
  VALUES (program_id, 'Туркање (Push)', 'Гради, раменици и трицепс.', 60, trainer_id) RETURNING id INTO w_push;
  INSERT INTO workouts (program_id, name, description, estimated_duration_minutes, created_by)
  VALUES (program_id, 'Влечење (Pull)', 'Грб и бицепс.', 55, trainer_id) RETURNING id INTO w_pull;
  INSERT INTO workouts (program_id, name, description, estimated_duration_minutes, created_by)
  VALUES (program_id, 'Нозе (Legs)', 'Комплетен тренинг за нозе.', 65, trainer_id) RETURNING id INTO w_legs;

  INSERT INTO workout_exercises (workout_id, exercise_id, order_index, sets, reps, rest_seconds) VALUES
    (w_push, ex_bench, 1, 4, '8-10', 120),
    (w_push, ex_press, 2, 3, '10-12', 90),
    (w_push, ex_dip,   3, 3, '12', 60),
    (w_pull, ex_dead,  1, 4, '6-8', 150),
    (w_pull, ex_row,   2, 4, '8-10', 120),
    (w_pull, ex_curl,  3, 3, '12', 60),
    (w_legs, ex_squat, 1, 4, '8-10', 150),
    (w_legs, ex_lunge, 2, 3, '10 по нога', 90),
    (w_legs, ex_bridge,3, 3, '15', 60);

  -- This week's plan: Mon=Push, Wed=Pull, Fri=Legs
  INSERT INTO weekly_plans (user_id, program_id, week_number, start_date, end_date, coach_notes, assigned_by)
  VALUES (client_id, program_id, 1, week_start, week_start + 6,
          'Одлична работа минатата недела! Оваа недела фокус на техника кај мртво кревање. контролирано спуштање. Пиј доволно вода.',
          trainer_id)
  RETURNING id INTO plan_id;

  INSERT INTO workout_days (weekly_plan_id, day_number, day_name, workout_id, is_rest_day) VALUES
    (plan_id, 1, 'Понеделник', w_push, false),
    (plan_id, 2, 'Вторник',    NULL,   true),
    (plan_id, 3, 'Среда',      w_pull, false),
    (plan_id, 4, 'Четврток',   NULL,   true),
    (plan_id, 5, 'Петок',      w_legs, false),
    (plan_id, 6, 'Сабота',     NULL,   true),
    (plan_id, 7, 'Недела',     NULL,   true);

  -- Completed workouts (this week Mon + Wed, plus one last week)
  INSERT INTO workout_logs (user_id, workout_id, weekly_plan_id, started_at, completed_at)
  VALUES (client_id, w_push, plan_id, week_start + time '18:05', week_start + time '19:02')
  RETURNING id INTO log1;
  INSERT INTO workout_logs (user_id, workout_id, weekly_plan_id, started_at, completed_at)
  VALUES (client_id, w_pull, plan_id, week_start + 2 + time '18:10', week_start + 2 + time '19:08')
  RETURNING id INTO log2;
  INSERT INTO workout_logs (user_id, workout_id, started_at, completed_at)
  VALUES (client_id, w_legs, week_start - 3 + time '18:00', week_start - 3 + time '19:05')
  RETURNING id INTO log3;

  INSERT INTO workout_log_exercises (workout_log_id, exercise_id, sets_completed) VALUES
    (log1, ex_bench, '[{"set":1,"weight_kg":70,"reps":10},{"set":2,"weight_kg":75,"reps":9},{"set":3,"weight_kg":75,"reps":8},{"set":4,"weight_kg":75,"reps":8}]'::jsonb),
    (log1, ex_press, '[{"set":1,"weight_kg":40,"reps":12},{"set":2,"weight_kg":42.5,"reps":10},{"set":3,"weight_kg":42.5,"reps":10}]'::jsonb),
    (log1, ex_dip,   '[{"set":1,"weight_kg":0,"reps":12},{"set":2,"weight_kg":0,"reps":12},{"set":3,"weight_kg":0,"reps":10}]'::jsonb),
    (log2, ex_dead,  '[{"set":1,"weight_kg":110,"reps":8},{"set":2,"weight_kg":120,"reps":6},{"set":3,"weight_kg":120,"reps":6},{"set":4,"weight_kg":125,"reps":5}]'::jsonb),
    (log2, ex_row,   '[{"set":1,"weight_kg":60,"reps":10},{"set":2,"weight_kg":65,"reps":9},{"set":3,"weight_kg":65,"reps":8},{"set":4,"weight_kg":65,"reps":8}]'::jsonb),
    (log2, ex_curl,  '[{"set":1,"weight_kg":14,"reps":12},{"set":2,"weight_kg":14,"reps":12},{"set":3,"weight_kg":16,"reps":10}]'::jsonb),
    (log3, ex_squat, '[{"set":1,"weight_kg":90,"reps":10},{"set":2,"weight_kg":100,"reps":8},{"set":3,"weight_kg":100,"reps":8},{"set":4,"weight_kg":105,"reps":6}]'::jsonb);

  -- Weight trend (8 points over ~7 weeks, gradual cut)
  INSERT INTO progress_entries (user_id, date, weight_kg, height_cm) VALUES
    (client_id, CURRENT_DATE - 49, 88.4, 182),
    (client_id, CURRENT_DATE - 42, 87.9, 182),
    (client_id, CURRENT_DATE - 35, 87.1, 182),
    (client_id, CURRENT_DATE - 28, 86.6, 182),
    (client_id, CURRENT_DATE - 21, 86.0, 182),
    (client_id, CURRENT_DATE - 14, 85.2, 182),
    (client_id, CURRENT_DATE - 7,  84.8, 182),
    (client_id, CURRENT_DATE - 1,  84.3, 182);

  -- Chat: conversation + a few messages
  INSERT INTO conversations (user_id, trainer_id) VALUES (client_id, trainer_id)
  RETURNING id INTO conv_id;

  INSERT INTO messages (conversation_id, sender_id, recipient_id, content, created_at, read_at) VALUES
    (conv_id, client_id, trainer_id, 'Здраво тренеру! Завршив со денешниот тренинг, мртвото одеше одлично 💪', NOW() - interval '26 hours', NOW() - interval '25 hours'),
    (conv_id, trainer_id, client_id, 'Браво Филип! Видов во логовите. 125кг за 5 повторувања е нов рекорд. Петок нозете, спреми се 😄', NOW() - interval '24 hours', NOW() - interval '23 hours'),
    (conv_id, trainer_id, client_id, 'И не заборавај. оваа недела фокус на хидратација, минимум 2.5л дневно.', NOW() - interval '2 hours', NULL);

  RAISE NOTICE 'Demo seed complete for %', client_id;
END $$;
