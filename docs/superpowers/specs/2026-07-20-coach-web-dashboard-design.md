# Coach Web Dashboard — Rebuild

**Date**: 2026-07-20
**Status**: Approved by Filip (scoping Q&A)
**Goal**: A full web dashboard where the coach (Dragan) manages everything the mobile trainer mode can do — but on a big screen where dense work (meal-plan building, reviewing client progress) is far easier. Rebuild the stale `personaltrainer/web/` scaffold against the current Supabase project + Phase 2 schema.

## Decisions
- **Approach**: rebuild on the existing stack (Vite + React 18 + TypeScript + react-router 6 + @supabase/supabase-js + recharts), keeping the folder + Supabase client wiring. Rebuild pages/layout fresh.
- **Scope**: everything from the mobile coach side (see Pages).
- **Auth**: passwordless **OTP** (email + 6-digit), mirroring mobile (`signInWithOtp` / `verifyOtp`). Gate on `is_trainer` via a guard. NOTE (user-aware): OTP delivery is limited until the Resend domain is verified — codes reliably reach only the Resend account inbox; coach codes can be minted server-side for now.
- **Design**: clean, **light, data-dense admin UI** — sidebar nav + top bar, tables, forms, charts. On-brand via the Dragon sky-blue accent (`#0284C7`/`#38BDF8`) and Montserrat (headings) + Inter (body). NOT the mobile glass look.
- **Supabase**: point at the live project `orvynqqtcanhefrimium` (URL + anon key from mobile `src/services/supabase.ts`). Same RLS already gates trainer reads/writes.

## Architecture
- `personaltrainer/web/` rebuilt:
  - `src/services/supabase.ts` — client pointed at `orvynqqtcanhefrimium` (via `.env`: `VITE_SUPABASE_URL`, `VITE_SUPABASE_ANON_KEY`).
  - `src/theme/` — design tokens (colors, spacing, type) + a small CSS/utility layer (CSS modules or a tokens.css); no heavy UI lib required, but may add a light table/primitive set.
  - `src/contexts/AuthContext.tsx` — OTP session, loads trainer profile, `is_trainer` gate.
  - `src/guards/TrainerGuard.tsx` — redirect non-trainers/unauthed to login.
  - `src/components/layout/` — `AppShell` (Sidebar + TopBar + content), reusable primitives (Table, Card, Button, Input, Modal, Field, StatTile, Chart wrappers).
  - `src/pages/` — one folder/page per area (below).
  - `src/lib/` — data hooks/queries per domain (clients, exercises, programs, mealPlans, foods, chat, feed, groups, notifications, analytics), reusing the SAME Supabase tables/RPCs the mobile app uses (`weekly_plans`, `workout_days`, `programs`, `workouts`, `workout_exercises`, `exercises`, `meal_plans`, `meal_plan_items`, `meal_plan_assignments`, `foods`, `conversations`/`messages`, `posts`/`groups`/`group_members`, `notifications`, `progress_entries`, `body_measurements`, `progress_photos`, `get_prs`, `get_exercise_history`, `get_gamification`, `nutrition_entries`).

## Pages (mirror the mobile coach features)
1. **Login** — email → OTP code → verify. Trainer-only (non-trainer sees "not authorized").
2. **Dashboard** — overview: active client count, this-week activity (workouts logged, meals compliance), recent client sessions, unread messages; a couple recharts (workouts/week, new clients). Quick links.
3. **Clients** — searchable table (name, last workout, plan, compliance) → **Client detail**:
   - Assign / replace workout **program** (creates `weekly_plans` + `workout_days`), coach notes.
   - Assign / replace **meal plan**, weekly compliance readout.
   - **Progress**: weight chart, measurement trends, progress photos (grid + compare), PR list (`get_prs`), recent workouts.
   - Open a chat thread with the client.
4. **Exercises** — library table + create/edit/delete (`exercises`): name_mk, muscle groups, difficulty, media URL, starter flag.
5. **Programs** — program list + **builder**: workouts per program, exercises per workout (sets/reps), reorder.
6. **Meal plans** — plan list + **builder** (the big win on web): 7 weekdays × slots grid, add meals via **food search** (`foods`) or manual, copy-day / copy-to-all, duplicate plan, **assign to many clients**. Foods management (trainer-owned foods CRUD).
7. **Inbox / Chat** — conversation list + thread view, send messages, realtime updates; render shared `card` attachments.
8. **Feed & Groups** — coach public feed (create/delete posts), groups list + create + member management (`groups`, `group_members`, `posts`).
9. **Notifications** — the coach's notifications list.
10. **Settings** — profile basics, sign out, app/version info.

## Non-goals (v1)
Client-facing web app (this is coach-only), payments/RevenueCat on web, push notifications, editing the mobile app.

## Constraints
- NO git (user manages VC). All SQL already exists (no schema changes expected; if any, re-runnable file + management API).
- Reuse the live schema/RLS; do not duplicate business logic that lives in RPCs.
- Build must run: `npm run dev` (Vite) with the `.env` pointed at `orvynqqtcanhefrimium`.
- Phased delivery (big scope): (A) scaffold + theme + auth + layout + guard; (B) Clients + client detail + Exercises; (C) Programs + Meal plans builder; (D) Inbox/Chat + Feed/Groups + Notifications + Dashboard + Settings.

## Testing
- `npm run build` (tsc + vite) clean per phase.
- Manual: coach logs in (minted OTP), sees real clients from the live project, can assign a program + meal plan, build a meal plan, message a client, post to feed.
