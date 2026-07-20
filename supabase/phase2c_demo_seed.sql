-- ============================================================
-- DRAGON — Phase 2C demo seed.
-- Seeds macro goals, a weekly meal plan + assignment, today's
-- checked-off breakfast, and a body-measurements trend for the
-- demo client (gogevgelija@gmail.com), assigned by a trainer
-- profile (is_trainer = true).
-- Re-runnable (delete-then-insert scoped to demo rows).
-- Run AFTER new_project_setup.sql + phase2_social.sql +
-- phase2b_gamification.sql + phase2c_depth.sql + foods_seed.sql.
-- ============================================================
DO $$
DECLARE
  v_client UUID;
  v_trainer UUID;
  v_plan UUID;
BEGIN
  SELECT id INTO v_client FROM profiles WHERE email = 'gogevgelija@gmail.com';
  SELECT id INTO v_trainer FROM profiles WHERE is_trainer = true LIMIT 1;
  IF v_client IS NULL OR v_trainer IS NULL THEN RAISE EXCEPTION 'demo accounts missing'; END IF;

  -- macro goals
  UPDATE profiles SET daily_protein_goal = 160, daily_carbs_goal = 250, daily_fat_goal = 70
  WHERE id = v_client;

  -- Clean today's seeded check-off BEFORE deleting the plan: the plan
  -- delete cascades to meal_plan_items, whose FK on nutrition_entries is
  -- ON DELETE SET NULL — deleting the plan first would orphan the row
  -- (meal_plan_item_id = NULL) where the IS NOT NULL cleanup can't see it.
  -- The name predicate also sweeps orphans left by earlier seed versions.
  DELETE FROM nutrition_entries
  WHERE user_id = v_client
    AND eaten_at = CURRENT_DATE
    AND (meal_plan_item_id IS NOT NULL
         OR name = 'Овесна каша со банана и путер од кикирики');

  -- meal plan
  -- Timezone note: CURRENT_DATE is the DB's date (UTC). Run during normal
  -- daytime hours — between 00:00 and 02:00 Skopje time the seeded
  -- check-off would land on the previous local day.
  DELETE FROM meal_plans WHERE name = 'Демо режим на исхрана';
  INSERT INTO meal_plans (name, description, created_by)
  VALUES ('Демо режим на исхрана', 'Балансиран план за градење мускули', v_trainer)
  RETURNING id INTO v_plan;

  INSERT INTO meal_plan_items (plan_id, weekday, slot, name, calories, protein_g, carbs_g, fat_g)
  SELECT v_plan, d.wd, m.slot, m.name, m.cal, m.p, m.c, m.f
  FROM generate_series(0, 6) AS d(wd)
  CROSS JOIN (VALUES
    ('појадок', 'Овесна каша со банана и путер од кикирики', 520, 18, 68, 18),
    ('ручек', 'Пилешки гради со ориз и салата', 650, 45, 70, 14),
    ('ужина', 'Грчки јогурт со ореви и мед', 320, 15, 25, 17),
    ('вечера', 'Печена риба со варен компир и брокула', 480, 35, 40, 16)
  ) AS m(slot, name, cal, p, c, f);

  UPDATE meal_plan_assignments SET is_active = false WHERE user_id = v_client AND is_active;
  INSERT INTO meal_plan_assignments (plan_id, user_id, assigned_by)
  VALUES (v_plan, v_client, v_trainer);

  -- check off today's breakfast (compliance + diary demo)
  INSERT INTO nutrition_entries (user_id, name, calories, protein_g, carbs_g, fat_g, eaten_at, meal_plan_item_id)
  SELECT v_client, i.name, i.calories, i.protein_g, i.carbs_g, i.fat_g, CURRENT_DATE, i.id
  FROM meal_plan_items i
  WHERE i.plan_id = v_plan
    AND i.weekday = (EXTRACT(ISODOW FROM CURRENT_DATE)::int - 1)
    AND i.slot = 'појадок';

  -- body measurements trend (3 dated entries; upsert on user+date)
  INSERT INTO body_measurements (user_id, date, chest_cm, waist_cm, hips_cm, left_arm_cm, right_arm_cm, left_leg_cm, right_leg_cm)
  VALUES
    (v_client, CURRENT_DATE - 60, 102, 92, 101, 36, 36.5, 58, 58),
    (v_client, CURRENT_DATE - 30, 103, 89, 100, 36.8, 37.2, 58.5, 58.5),
    (v_client, CURRENT_DATE, 104, 86.5, 99, 37.5, 38, 59, 59)
  ON CONFLICT (user_id, date) DO UPDATE SET
    chest_cm = EXCLUDED.chest_cm, waist_cm = EXCLUDED.waist_cm, hips_cm = EXCLUDED.hips_cm,
    left_arm_cm = EXCLUDED.left_arm_cm, right_arm_cm = EXCLUDED.right_arm_cm,
    left_leg_cm = EXCLUDED.left_leg_cm, right_leg_cm = EXCLUDED.right_leg_cm;

  -- Note: get_prs(v_client) already returns rows from existing demo_seed.sql
  -- workout logs (rising bench weights) — no extra workout_logs needed here.
END $$;
