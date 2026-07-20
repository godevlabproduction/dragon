# Phase 2 "Depth" — Progress, Nutrition, Meal Plans, Sharing

**Date**: 2026-07-16
**Status**: Approved by Filip (via design Q&A)
**Scope**: Deepen existing functionality in the Dragon app (Expo 54 / Supabase `orvynqqtcanhefrimium`). Four workstreams: progress & body depth, nutrition depth, coach meal plans, share-everything cards. All features must work in Expo Go (no dev-build dependencies), all UI in Macedonian, Liquid Glass 2.0 design system, verified at 360×800.

---

## Decisions made with the user

| Question | Decision |
|---|---|
| Focus areas | Progress & body depth, Nutrition depth, + coach meal plans (new) |
| Meal plan interaction | Check off + auto-log: tapping "Изедено" logs macros into the diary and records compliance |
| Food data source | Built-in curated Macedonian food list (~120 foods, per-100g macros), plus manual entry |
| Progress scope | Photos + compare, measurement trends, strength charts + PRs, coach sees all of it |
| Sharing | "99% of features" shareable to feed/groups/trainer — structured JSONB `card` attachments rendered as native glass cards (not generated images, not plain text) |
| Meal plan shape | Weekly template (7 weekdays × meal slots), reusable across clients — same pattern as workout weekly plans |

---

## 1. Progress & body depth

### 1.1 Progress photos + compare
Existing foundation: `progress_photos` table (`photo_type` front/side/back, `taken_at`, `storage_path`), private `progress-photos` bucket, `useProgressPhotos` hook.

- **PhotosScreen** (stack route `ProgressPhotos`): grid timeline grouped by month, filter chips Напред / Страна / Грб, add-photo button (existing upload flow), long-press delete with confirm.
- **Compare mode**: select any two photos → side-by-side full-width view showing each photo's date and the user's body weight closest to that date (from `progress_entries`). Share button (see §4).
- Entry point: a photos card/row on ProgressScreen.
- **Coach access**: trainer SELECT policy on `progress_photos` + storage policy so the trainer can view client photos (bucket is private; add a storage RLS policy for `is_trainer()`).

### 1.2 Measurement trends
Existing foundation: `body_measurements` (7 columns: chest/waist/hips/left+right arm/left+right leg), add-measurement GlassSheet.

- On ProgressScreen's measurements section, tapping a measurement opens a line chart over time for that measurement — reuse the existing weight-chart component including range pills and tap-to-inspect.
- Show delta vs first and vs previous entry (e.g. "−4 cm од почеток").

### 1.3 Strength charts + PRs
Existing foundation: `workout_log_exercises.sets_completed` JSONB (`[{set, weight_kg, reps}]`) joined to `workout_logs (user_id, started_at, completed_at)`.

- **`get_exercise_history(p_exercise_id)` RPC** (SECURITY INVOKER, own data via RLS; also callable by trainer for a client via `p_user_id` param guarded by `is_trainer()`): returns per-session top set (max weight and the reps at that weight) ordered by date.
- **PR definition**: a set is a PR if its weight is strictly greater than any previous weight for that exercise (ties broken by reps). Computed client-side from history — no PR table; the source of truth stays the logs.
- **ExerciseDetailScreen** gains a "Прогрес" section: line chart of top-set weight per session + best-ever set.
- **WorkoutExecutionScreen**: on finish, detect fresh PRs in the session and show them in the completion summary with a share button.
- **ProgressScreen** gains "Рекорди": list of the user's current PRs per exercise (best weight × reps + date), most recent first.

### 1.4 Coach sees client progress
`TrainerClientDetailScreen` gains sections (segmented or stacked): weight chart, measurement trends, progress photos grid (read-only, with compare), PR list. Data access via the trainer RLS policies (most already exist; add the missing `progress_photos` ones).

---

## 2. Nutrition depth

Existing foundation: `nutrition_entries` already has `protein_g / carbs_g / fat_g`; `water_intake` + `useHydration` exist; `profiles.daily_calorie_goal` exists; NutritionScreen with add-meal GlassSheet, quick re-add, local-midnight dates.

### 2.1 Foods database
- New table **`foods`**: `id, name_mk, category, kcal_per_100, protein_per_100, carbs_per_100, fat_per_100, created_by (NULL = built-in), created_at`. RLS: everyone authenticated can SELECT; only trainer can INSERT/UPDATE/DELETE (his custom foods).
- Seed **~120 common Macedonian foods** (пилешко, говедско, ориз, јајца, овесни снегулки, урда, кашкавал, тавче гравче, леќа, банана…) across categories: месо/риба, млечни, житарки, овошје, зеленчук, јаткасти, друго.
- Add-meal sheet gains a food search: type-ahead over `foods.name_mk` (ilike), pick food → enter grams → macros computed and shown live → saved into `nutrition_entries` (name = "Пилешко 150g" style). Manual free-entry stays as a second tab of the same sheet.

### 2.2 Macro goals + display
- `profiles` gains `daily_protein_goal, daily_carbs_goal, daily_fat_goal` (INT, nullable).
- NutritionScreen: under the existing calorie ring/number, three compact macro bars (П / Ј / М) with current/goal. Goals editable in the same place the calorie goal is edited.

### 2.3 Weekly view
- NutritionScreen gains a "Недела" segment (or section): 7-day bar chart of calories vs goal + averages for calories and macros over the week. Data = one query over `nutrition_entries` for the last 7 local dates.

---

## 3. Coach meal plans (weekly template)

### 3.1 Schema
- **`meal_plans`**: `id, name, description, created_by → profiles, created_at, updated_at`.
- **`meal_plan_items`**: `id, plan_id → meal_plans (CASCADE), weekday INT 0–6 (Monday=0), slot TEXT CHECK IN ('појадок','ручек','ужина','вечера'), name TEXT, calories INT, protein_g, carbs_g, fat_g NUMERIC, notes TEXT, sort_order INT`. Macros are stored denormalized on the item (coach may compose from `foods` in the builder UI, but the item keeps a snapshot — plans never break if a food is edited).
- **`meal_plan_assignments`**: `id, plan_id → meal_plans, user_id → profiles, assigned_by, starts_on DATE, is_active BOOLEAN, created_at`; partial unique index: one active assignment per user.
- **`nutrition_entries.meal_plan_item_id`** UUID nullable → `meal_plan_items(id) ON DELETE SET NULL`. An entry with this set = the client checked off that planned meal that day. This is the compliance record — no extra table.
- RLS: trainer full CRUD on plans/items/assignments; client SELECT on their assigned plan + its items + their assignment. Trainer already has SELECT on `nutrition_entries` (policy `trainers_read_all_nutrition_entries`) for compliance.

### 3.2 Coach UI
- Trainer **Library tab** gains a third segment "Исхрана": list of meal plans → **MealPlanBuilderScreen**: weekday chips (Пон–Нед) × slot sections; add/edit item via GlassSheet with food search (same component as client add-meal) or manual macros; copy-day helper ("копирај од Пон").
- **TrainerClientDetailScreen**: assign/replace/remove meal plan (same flow as assigning a workout program) + a compliance card: "Оваа недела: 9/28 оброци" and per-day dots.

### 3.3 Client UI
- NutritionScreen top section **"Мој план — денес"** (only when an active assignment exists): today's weekday items grouped by slot, each with name + macros + "Изедено" button. Tapping inserts a `nutrition_entries` row (today, item's macros, `meal_plan_item_id`) — totals and macro bars update instantly. Checked items show as done; un-checking deletes the entry.
- A "Цела недела" link opens the full 7-day plan read-only view.

---

## 4. Share everything (structured glass cards)

### 4.1 Schema
- `posts.card JSONB NULL`, `messages.card JSONB NULL`, `dm_messages.card JSONB NULL`.
- Relax content checks: a post/dm_message is valid if it has text OR image OR card.
- Card shape: `{ "type": "...", "v": 1, ...payload }`. Types in Phase 2:
  - `workout_summary` — workout name, date, duration, exercises count, total volume kg, PRs in session
  - `pr` — exercise name, weight, reps, date, previous best
  - `weight` — current weight, delta over chosen range
  - `measurement` — which measurement, value, delta
  - `photo_compare` — two image URLs + dates. The bucket is private (owner + trainer only), so at share time the app creates long-lived signed URLs (1 year) for the two photos and embeds those in the card — viewers need no bucket access. The share sheet warns that shared photos become visible to the chosen audience.
  - `badge` — badge id (name/icon resolved from `utils/gamification.ts`)

### 4.2 Client components
- **`ShareCard`** (components/social/): renders any card type as a glass card — used by FeedScreen post items, ChatScreen, DmChatScreen. Unknown type/version → graceful fallback (plain text line).
- **`ShareSheet`** (GlassSheet): destination picker — Група (member groups list), Тренер (coach chat), Пријател (DM threads) — plus optional text. One `useShare` hook does the insert (post or message with `card`).
- **Entry points** (share icon → ShareSheet):
  1. Workout completion summary (WorkoutExecutionScreen finish state)
  2. Fresh PR row in the completion summary / PR list on ProgressScreen
  3. Photo compare view
  4. Measurement / weight save confirmation and chart views
  5. Badge unlock (AchievementsScreen badge detail)
- Trainer side renders the same cards (inbox + feed) automatically since components are shared.

### 4.3 Gamification interaction
Shared cards posted to groups/feed are ordinary `posts` rows → existing XP triggers/computation (post 20 XP) apply with no changes.

---

## Delivery & constraints

- **One re-runnable SQL file** `supabase/phase2c_depth.sql` (IF NOT EXISTS / OR REPLACE / DROP POLICY IF EXISTS style, matching phase2_social.sql) containing: foods table + seed, meal plan tables + RLS, profile macro-goal columns, `nutrition_entries.meal_plan_item_id`, card columns + relaxed checks, `get_exercise_history` RPC, trainer policies for `progress_photos` (table + storage).
- Applied via the Supabase management API (token in `~/.zshrc`), same as previous phases.
- **No git commands** — Filip manages version control himself.
- Charts reuse the existing in-app chart component (no new chart library).
- Everything must work in Expo Go; screenshots verified at **360×800**; no emoji in UI copy; headings/typography per constants.ts tokens.
- Demo seed additions: assign a meal plan + a few checked meals and one PR-bearing workout log to gogevgelija@gmail.com so every new screen has data.

## Testing
- SQL applied twice in a row (re-runnability check).
- RLS spot-checks via SQL: client can read own plan but not other clients'; trainer reads all; friend cannot read someone's photos unless shared as a card.
- Manual flows at 360×800 (client: log food from database, check off planned meal, compare photos, view PR chart, share PR to group; trainer: build meal plan, assign, see compliance, view client photos/PRs).

## Out of scope (Phase 2)
Barcode scanning, Open Food Facts, generated share images for Instagram, dated (non-template) meal calendars, water goal changes, wearables, push notifications (still gated on EAS dev build).
