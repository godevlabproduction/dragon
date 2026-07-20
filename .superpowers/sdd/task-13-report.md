# Task 13: Progress screen restyle — Report

## Status
Done.

## Files changed
- `mobile/src/screens/progress/ProgressScreen.tsx` — full rewrite to Stitch dark/gold style: header ("Напредок" + subtitle), 2-card bento stat grid (вкупно тренинзи, подигнати kg), weight trend card (current weight, green/red delta badge, `react-native-chart-kit` LineChart with gold line, transparent bg, no grid/dot clutter), horizontal progress-photo gallery with "Додади нова" upload button.
- `mobile/src/hooks/useWorkoutStats.ts` — added `totalWeightKg` (sum of `weight_kg * reps` from `workout_log_exercises.sets_completed`, real data, no invented numbers).
- `mobile/src/hooks/useProgressPhotos.ts` (new) — fetch/insert `progress_photos`; `addPhoto()` handles `expo-image-picker` selection, uploads blob to Supabase Storage bucket `progress-photos`, inserts row with `photo_url`/`storage_path`/`taken_at`. No prior photo-upload code existed anywhere in the repo (grepped confirmed), so this is new, schema-backed logic, not a preservation of an existing flow.

## Data notes
- `body_measurements` table exists but has no body-fat/percentage column — per constraints, the body-fat card was omitted entirely (no invented data).
- Photo gallery labels use real `photo_type` (front/side/back → Спреди/Странично/Отзади) and `taken_at` date instead of the mock's fabricated "Оваа недела" labels.
- Storage bucket `progress-photos` is assumed to exist server-side; not created here (out of scope for this frontend task) — upload will surface a clear error via `Alert` if the bucket is missing.

## tsc summary
20 errors total (was 22 in baseline). ProgressScreen's baseline error is gone; `WorkoutExecutionScreen.tsx` baseline error is also gone (fixed by the concurrent agent, untouched by me). Zero new errors in any file I touched — `useWorkoutStats.ts` retains its 2 pre-existing baseline errors (interface variance), unrelated to my addition.

## Fix note (post-review)
Reviewer-requested fixes applied:
1. Premium gate on photo add (`ProgressScreen.tsx`): `progress_photos` INSERT is RLS-gated to `subscription_tier = 'premium'` (001_initial_schema.sql:822-830). `handleAddPhoto` now checks `isPremium` via `useSubscriptionContext` before launching the picker; free users get an Alert — "Премиум функција" / "Фотографиите за напредок се достапни со Premium." with "Види понуда" → `navigate('Upgrade')` and "Откажи". Hook untouched for gating.
2. Upload contentType (`useProgressPhotos.ts`): now uses `asset.mimeType || 'image/jpeg'` instead of hardcoded `image/jpeg`.

Re-ran `npx tsc --noEmit`: 20 errors, all baseline, zero new.

## Concerns
- Actual visual/functional verification (Expo run) was not performed per task constraints (tsc-only gate).
- `progress-photos` storage bucket + RLS policies must exist in Supabase for uploads to succeed; verify bucket name matches `PHOTOS_BUCKET` constant in `useProgressPhotos.ts`.
