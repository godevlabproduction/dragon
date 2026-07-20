# Trainer Mode — Dedicated Trainer Experience

**Goal:** When `profile.is_trainer`, the app shows a management app, not the client app.
Client app is a consumption app; trainer app answers "which client needs attention today".

## Global constraints
- NEVER run git. Macedonian Cyrillic UI. COLORS/FONTS tokens only (src/utils/constants.ts).
- StyleSheet only, no shadows, radius 12/24/pill, lucide-react-native icons.
- Gate: `npx tsc --noEmit` = 0 errors. No runtime test infra; final web smoke test.
- RLS: trainer has read-all on profiles/progress/logs, CRUD on exercises/programs/workouts/weekly_plans/workout_days/conversations/messages.

## Architecture
- `TrainerNavigator` (bottom tabs): Преглед / Клиенти / Пораки / Библиотека / Профил.
- `MainNavigator` is replaced at AppNavigator level: `user ? (profile.is_trainer ? TrainerTabs : MainNavigator) : Auth`.
- Existing root-stack routes (Chat, ExerciseDetail, TrainerClientDetail, …) stay shared.
- Chat becomes parametrizable: route `Chat: { conversationId?: string; title?: string }` —
  no params = client behavior (own conversation); params = trainer opening a specific thread.

## Tasks
1. **T-Dash** `src/screens/trainer/TrainerDashboardScreen.tsx` (new): today's trained clients,
   attention list (no completed workout ≥4 days), unread message total, weekly compliance stat.
2. **T-Clients** upgrade `TrainerClientsScreen` (search, attention sort, compliance dot) and
   `TrainerClientDetailScreen` (recent logs w/ lifted weights, chat button).
3. **T-Library-Ex** `src/screens/trainer/ExerciseEditorScreen.tsx` + `ExerciseFormModal` (new):
   list all exercises, create/edit (name_mk/en, description_mk, muscle groups, difficulty,
   youtube_url/video_url/thumbnail_url, is_starter_exercise).
4. **T-Library-Prog** `src/screens/trainer/ProgramBuilderScreen.tsx` + detail (new): programs list,
   create program, manage its workouts and per-workout exercises (sets/reps/rest/order).
5. **T-Inbox+Nav** (controller): `TrainerInboxScreen` (conversations + unread badges + client names),
   `useChat(conversationId?)` param, Chat route params, `TrainerNavigator`, AppNavigator switch,
   trainer Library tab hosting Ex/Prog segments.
6. **Final** tsc + web smoke + review.
