# Coach Web Dashboard — Phase A Report

Foundation for the Dragon coach dashboard: theme, auth (OTP), trainer guard,
app shell, UI primitives, login, dashboard stub, and end-to-end routing.

**Build:** `npm run build` (tsc + vite) passes with **0 errors**.
**Stack:** Vite 5 + React 18 + TS 5 + react-router-dom 6 + @supabase/supabase-js 2 + recharts (unused yet).

---

## Dependency added
- `lucide-react` (installed via `npm install lucide-react`) — icon set for nav, primitives, pages.

Nothing else added. `.env` already points at the live project `orvynqqtcanhefrimium`
(`VITE_SUPABASE_URL`, `VITE_SUPABASE_ANON_KEY`); `src/services/supabase.ts` reads those.

---

## Files created / rebuilt

### Theme
- `src/theme/tokens.ts` — TS tokens: `colors`, `spacing`, `radius`, `shadow`, `font`, `layout`
  (default export `tokens`). Light palette, Dragon sky-blue primary `#0284C7` / light `#38BDF8`.
- `src/index.css` — the SAME tokens mirrored as CSS custom properties (`--color-primary`,
  `--space-lg`, `--radius-md`, `--fs-lg`, …), a reset, base typography (Montserrat headings /
  Inter body), and utility classes (`.page`, `.page-head`, `.stat-grid`, `.u-muted`, `.u-row`,
  `.u-page-title`, gap/flex helpers). **Keep tokens.ts and the `:root` block in sync.**
- Fonts loaded in `index.html` via Google Fonts `<link>` (normal Vite app, not an Artifact).

### Services / auth
- `src/services/supabase.ts` — client from env, `persistSession` + `autoRefreshToken` +
  `localStorage`, `detectSessionInUrl:false`.
- `src/contexts/AuthContext.tsx` — passwordless OTP. Exposes
  `{ session, profile, loading, requestOtp, verifyOtp, signOut }`.
  - `requestOtp(email)` → `signInWithOtp({ email, options:{ shouldCreateUser:false } })`
  - `verifyOtp(email, token)` → `verifyOtp({ email, token, type:'email' })`
  - Loads the `profiles` row after auth via `.maybeSingle()`. **Only signs out when the row is
    genuinely absent** (no profile = cannot be a coach); transient/RLS errors keep the session.
  - Subscribes to `onAuthStateChange`; a `useRef` guards against reloading the profile on
    duplicate/token-refresh events for the same user.
- `src/guards/TrainerGuard.tsx` — `loading` → centered `Spinner`; no `session` → `<Navigate
  to="/login">`; `profile.is_trainer !== true` → "Пристапот е дозволен само за тренери" card with
  a sign-out button; otherwise `<Outlet/>`.

### Layout
- `src/components/layout/AppShell.tsx` + `AppShell.css` — fixed sidebar (brand + nav) + sticky
  top bar (page title derived from active nav, coach initials/name, sign-out) + `<Outlet/>`.
  - Exports **`NAV_ITEMS`** (`{ path, label, icon }[]`) — the single source for nav + title.
    Paths: `/dashboard` Преглед, `/clients` Клиенти, `/exercises` Вежби, `/programs` Програми,
    `/meal-plans` Исхрана, `/inbox` Пораки, `/feed` Феед, `/notifications` Известувања,
    `/settings` Поставки. Active link styled via `NavLink` `isActive`.

### UI primitives — `src/components/ui/` (barrel `index.ts`, styles `ui.css`)
Import from the barrel: `import { Button, Card, Table, Field } from '../components/ui';`
(the barrel imports `ui.css` once).

| Component    | Key props |
|--------------|-----------|
| `Button`     | `variant: 'primary'\|'secondary'\|'ghost'\|'danger'`, `size: 'sm'\|'md'\|'lg'`, `block`, `leftIcon`, + native button attrs |
| `Input`      | `invalid?`, forwards ref, + native input attrs |
| `Field`      | `label`, `hint?`, `error?` — wraps `Input`, wires `htmlFor`/`aria-describedby` (auto `useId`) |
| `Card`       | `title?`, `actions?`, `flush?` (removes body padding, e.g. to embed a `Table`) |
| `Table<T>`   | `columns: Column<T>[]`, `rows: T[]`, `rowKey`, `onRowClick?`, `empty?`. `Column<T> = { key, header, render(row), width?, align? }` |
| `Modal`      | `open`, `onClose`, `title?`, `footer?` — closes on Esc + overlay click |
| `StatTile`   | `label`, `value`, `hint?`, `icon?`, `loading?` (spinner in place of value) |
| `Spinner`    | `size?`, `thickness?`, `center?`, `label?` |
| `EmptyState` | `title`, `description?`, `icon?`, `action?` |
| `Badge`/`Pill` | `tone: 'neutral'\|'primary'\|'success'\|'warning'\|'danger'` |

### Pages / routing
- `src/pages/LoginPage.tsx` + `LoginPage.css` — two-step OTP (email → 6-digit code), Dragon
  wordmark, error handling, redirects to `/dashboard` on success (and if already signed in).
- `src/pages/DashboardPage.tsx` — greeting + 4 live `StatTile`s via `count:'exact', head:true`
  queries (resilient: each returns 0 on error):
  - Клиенти = `profiles` where `is_trainer=false`
  - Планови за исхрана = `meal_plan_assignments` (all rows)
  - Програми = `programs`
  - Непрочитани пораки = `messages` where `recipient_id = coach` and `read_at is null`
  Plus a placeholder "Активност" card (no charts yet).
- `src/pages/PagePlaceholder.tsx` — `{ title }` stub ("Се гради…") used by all not-yet-built nav
  areas.
- `src/App.tsx` — `/login` public; everything else under `TrainerGuard` → `AppShell`. `index`
  and `*` redirect to `/dashboard`. Every `NAV_ITEMS` path has a route (Dashboard real, the rest
  `PagePlaceholder`).
- `src/main.tsx` — unchanged (StrictMode + `import './index.css'`).
- `src/vite-env.d.ts` — added (`vite/client` reference + typed `ImportMetaEnv`).

### Removed (stale skeleton)
Old `Layout/Sidebar/Header` (+ css), `styles/*.css`, and the password-login pages
`Users/UserDetail/Exercises/Programs/WeeklyPlans/Chat/Notifications/Settings`.
`src/types/database.ts` was kept (shared types with mobile).

---

## How auth + guard + layout fit together
1. `AuthProvider` (in `App`) holds `session`/`profile`/`loading`, listens to Supabase auth.
2. `TrainerGuard` wraps all private routes: spinner while loading → `/login` if no session →
   "coaches only" screen if `is_trainer !== true` → renders `AppShell`.
3. `AppShell` renders sidebar + top bar and the page via `<Outlet/>`.

---

## For the next phase
- **Add a page:** create `src/pages/XxxPage.tsx`, then in `src/App.tsx` replace the matching
  `PagePlaceholder` route (paths already exist and are in the nav). To add a NEW nav entry, push
  to `NAV_ITEMS` in `AppShell.tsx` (label + a lucide icon) and add its `<Route>`.
- **Styling:** reference CSS variables from `index.css` (or import `tokens` from
  `src/theme/tokens.ts`). Convention = plain CSS classes + tokens (no CSS modules). Page shells
  use `.page` / `.page-head` / `.u-page-title` / `.stat-grid`.
- **Data:** import `supabase` from `src/services/supabase.ts`; coach id = `session.user.id` from
  `useAuth()`. Reuse mobile tables/RPCs (see spec §Architecture: `weekly_plans`, `workout_days`,
  `programs`, `workouts`, `workout_exercises`, `exercises`, `meal_plans`, `meal_plan_items`,
  `meal_plan_assignments`, `foods`, `conversations`/`messages`, `posts`/`groups`/`group_members`,
  `notifications`, `progress_entries`, `body_measurements`, `progress_photos`, `get_prs`,
  `get_exercise_history`, `get_gamification`, `nutrition_entries`).
- **Note:** the meal-plan tile counts ALL `meal_plan_assignments` rows — no `is_active` filter was
  assumed (column unverified; MCP read was permission-blocked). Refine once the schema is confirmed.
- **Recharts** is installed and ready for the Phase D dashboard charts.

## How to run
`cd web && npm run dev` (Vite). `.env` already points at `orvynqqtcanhefrimium`. Sign in with a
minted OTP for a `profiles` row where `is_trainer = true`.
