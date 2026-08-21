-- Optional per-set prescription: weight (kg) and rest (sec) for each
-- individual set, e.g. s1 = 50kg/30s, s2 = 55kg/30s. Additive and backward
-- compatible: null means "use the flat sets/reps/rest_seconds as before".
-- Shape: [{ "set": 1, "weight_kg": 50, "rest_seconds": 30 }, ...]
ALTER TABLE workout_exercises ADD COLUMN IF NOT EXISTS set_details JSONB;
