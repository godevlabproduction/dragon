# Phase D — Inbox/Chat, Feed & Groups, Notifications, Settings, Dashboard charts

Adds the social + settings surface of the coach dashboard plus a standalone
charts component for the Dashboard. Macedonian copy, no emoji, light data-dense
design using the Phase A tokens + UI primitives. Same Supabase client, trainer RLS.

## Build status
- `npm run build`: my files compile with **0 type errors**.
- The one build error is pre-existing in a peer file — `src/pages/ProgramsPage.tsx(144,13)`
  (`Argument of type 'unknown'…`). Not mine; ignored per instructions.
- Verified: `npx tsc --noEmit | grep <my files>` → no matches.

## Files created (all new — no existing files edited)

### Data layer (`src/lib/`)
- **`src/lib/chat.ts`**
  - `useConversations()` → `{ conversations, loading, error, refetch }`. Lists
    `conversations` where `trainer_id = me`, newest first; enriches each with the
    client `profiles` row (full_name/username/avatar_url), last message preview,
    and `unread_count_trainer`. Realtime channel `coach-inbox:<id>` refreshes on
    new inbound messages.
  - `useThread(conversationId | null)` → `{ messages, loading, error, send, markRead }`.
    Loads a thread's `messages` (asc), subscribes to `thread:<id>` INSERTs
    (de-duped by id), `send(content)` inserts `{conversation_id, sender_id=me,
    recipient_id=client, content}`, `markRead()` clears `unread_count_trainer`
    and stamps `read_at` on messages addressed to the coach.
  - Exported types: `ShareCard`, `ChatMessage`, `ConversationSummary`.
- **`src/lib/feed.ts`**
  - `useCoachFeed()` → `{ posts, loading, error, refetch, createPost, deletePost }`.
    `posts` where `author_id = me` AND `group_id IS NULL`. `createPost(content, imageUrl?)`,
    `deletePost(id)`.
  - `useGroups()` → `{ groups, loading, error, refetch, createGroup, deleteGroup,
    fetchMembers, addMember, removeMember }`. `groups` list with member counts;
    membership via `group_members`.
  - `useClients()` → `{ clients, loading }` — `profiles` where `is_trainer = false`.
  - Exported types: `CoachPost`, `CoachGroup`, `ClientProfile`.
- **`src/lib/notifications.ts`**
  - `useNotifications()` → `{ notifications, unreadCount, loading, refetch, markAllRead }`.
    `notifications` where `user_id = me`, enriched with actor `profiles`. Realtime
    channel `coach-notifications:<id>`. `markAllRead()` sets `read = true`.
  - Exported types: `AppNotification`, `NotificationActor`, `NotificationType`.
- **`src/lib/analytics.ts`**
  - `useWorkoutTrend(days = 14)` → `{ trend, loading }` where `trend =
    { perDay: DayPoint[], perWeekday: WeekdayPoint[], total }`. Buckets
    `workout_logs` by **local** calendar day (uses completed_at ?? started_at ??
    created_at), seeds empty days so the series has no gaps, plus a Monday-first
    weekday distribution.
  - Exported helpers/types: `toLocalYMD`, `shortDayLabel`, `DayPoint`,
    `WeekdayPoint`, `WorkoutTrend`.

### Pages (`src/pages/`) — default exports
- **`InboxPage`** — `src/pages/InboxPage.tsx` (+ `InboxPage.css`). Two-pane:
  conversation list + selected thread with composer (Enter to send). Text +
  image messages; `card` JSONB attachments render via a compact `ShareCardSummary`
  (pr / workout_summary / weight / measurement / photo_compare / badge). Realtime
  append; opening a thread clears its unread badge.
- **`FeedPage`** — `src/pages/FeedPage.tsx` (+ `FeedPage.css`). Tabbed: **Феед**
  (compose post with content + optional image URL, list + delete coach posts) and
  **Групи** (list/create/delete groups; per-group member manager modal adds/removes
  from the client list with optimistic updates).
- **`NotificationsPage`** — `src/pages/NotificationsPage.tsx` (+ `NotificationsPage.css`).
  Activity list with per-type icon + copy, unread highlight, relative Macedonian
  timestamps, and a mark-all-read action.
- **`SettingsPage`** — `src/pages/SettingsPage.tsx`. Coach profile (avatar/name/
  username/email), Тренер badge, app version (`1.0.0`), sign out via `useAuth()`.

### Component (`src/components/`)
- **`DashboardCharts`** — `src/components/DashboardCharts.tsx`. Standalone recharts
  view: two StatTiles (14-day total, avg/day), a 14-day workouts/day **AreaChart**,
  and a per-weekday **BarChart**. **Not wired into DashboardPage** (avoided editing
  it per instructions).

## Wiring needed by route owner (App.tsx not touched)
The nav paths already exist (`/inbox`, `/feed`, `/notifications`, `/settings`).
To activate, replace the matching `PagePlaceholder` routes in `src/App.tsx`:
- `/inbox` → `InboxPage`
- `/feed` → `FeedPage`
- `/notifications` → `NotificationsPage`
- `/settings` → `SettingsPage`
And, to show charts, render `<DashboardCharts />` inside `DashboardPage`
(e.g. replacing the "Активност" placeholder card).

## Schema surprises / notes
- Web `src/types/database.ts` is a trimmed copy of mobile's: its `Profile` lacks
  `full_name` / `avatar_url` and its `Message` lacks `card`. To avoid editing that
  shared file, my libs declare their own row types and select explicit columns
  (`profiles`: id, full_name, username, avatar_url). `SettingsPage` reads the
  optional profile columns defensively.
- Actor/member/client info is read from `profiles` directly (trainer RLS allows
  it), not the mobile `public_profiles` view.
- `notifications` uses a boolean `read` column (not `read_at`).
- `conversations.unread_count_trainer` is the trainer-side counter cleared on open.
- `posts` broadcast = `author_id = coach AND group_id IS NULL`.
- Feed post images take a URL (no storage upload UI on web); mobile uploads to the
  `feed-images` bucket.
- `workout_logs` grouped by local YYYY-MM-DD (not UTC), per the date requirement.
- Realtime: every channel is removed via `supabase.removeChannel` on unmount.
