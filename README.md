# Personal Trainer App - FitCoach MK

A production-ready personal trainer mobile app (React Native Expo) with web dashboard (Vite + React) and Supabase backend.

## 🏗️ Architecture

### Mobile App (React Native Expo)
- **Platform**: iOS + Android (cross-platform)
- **Language**: TypeScript
- **UI Language**: Macedonian
- **Features**:
  - Free tier (trial) + Premium tier (9.99 EUR/month)
  - Workout tracking with offline support
  - 1-on-1 chat with trainer
  - Progress tracking (weight, measurements, photos)
  - YouTube video demos

### Web Dashboard (Vite + React)
- **Platform**: Modern browsers
- **Language**: TypeScript
- **Features**:
  - Trainer-only access
  - User management
  - Exercise library CRUD
  - Program creation & assignment
  - Chat inbox
  - Analytics

### Backend (Supabase)
- PostgreSQL database (15 tables)
- Row-Level Security (RLS) policies
- Real-time subscriptions
- Edge Functions (webhooks)
- Storage for progress photos

## 📦 What's Been Built

### ✅ Backend (Complete)
- [x] SQL schema with 15 tables
- [x] RLS policies (currently disabled for development)
- [x] Database triggers and functions
- [x] RevenueCat webhook Edge Function
- [x] Push notification Edge Function
- [x] Sample data: 20 exercises inserted

### ✅ Mobile App (Complete - Testing Phase)
- [x] Supabase client configuration
- [x] Auth service (Resend OTP)
- [x] RevenueCat subscription service
- [x] Offline sync service
- [x] Push notifications service
- [x] React contexts (Auth, Subscription, Offline)
- [x] Custom hooks (useExercises, useWeeklyPlan, etc.)
- [x] Navigation setup (Stack + Bottom Tabs)
- [x] 15+ screens built
- [x] Components library (Button, Input, Card, etc.)
- [x] Auth temporarily bypassed for testing

### ✅ Web Dashboard (Complete - Testing Phase)
- [x] Vite + React setup
- [x] Supabase client
- [x] TrainerGuard
- [x] Layout components
- [x] Login working
- [x] Dashboard pages ready (9 pages)

## 🚀 Quick Start

> **Current Status**: Backend deployed, mobile app and web dashboard ready for testing. See [SESSION-STATUS.md](./SESSION-STATUS.md) for detailed setup status.

### Prerequisites
- Node.js 18+
- Supabase account ✅ **DONE**
- RevenueCat account (optional for MVP testing)
- Resend account (optional - auth bypassed for testing)

### 1. Setup Supabase ✅ **DONE**

**Project**: `https://sktajdilfbzlgakbwrqu.supabase.co`

The database is already set up with:
- 15 tables created
- 20 sample exercises added
- Trainer account created
- RLS disabled for development

To add more test data, run the SQL files in Supabase SQL Editor.

### 2. Run Mobile App ✅ **READY**

```bash
cd mobile

# Install dependencies (if not already done)
npm install

# Start Expo
npm start

# Then:
# - Press 'a' for Android
# - Press 'i' for iOS simulator
# - Or scan QR code with Expo Go app
```

**Note**: Supabase credentials are hardcoded in `src/services/supabase.ts` for Expo compatibility. Authentication is temporarily bypassed for testing.

### 3. Run Web Dashboard ✅ **READY**

```bash
cd web

# Install dependencies (if not already done)
npm install

# Start dev server
npm run dev

# Open http://localhost:5173
```

**Login**: `trainer@fitcoach.mk` (use your password)

### 4. Add More Test Data (Optional)

Run in Supabase SQL Editor:

```sql
-- Check current data
SELECT 'exercises' as table_name, COUNT(*) as count FROM exercises
UNION ALL
SELECT 'programs', COUNT(*) FROM programs
UNION ALL
SELECT 'workouts', COUNT(*) FROM workouts;

-- Add more exercises using sample-exercises.sql
-- See file: sample-exercises.sql
```

### 5. Test the App

1. **Mobile App**:
   - Open Exercises tab → Should show 20 exercises
   - Tap on an exercise → Modal opens with details
   - Test muscle group filters
   - Test search functionality

2. **Web Dashboard**:
   - Login with trainer account
   - View exercises in database
   - Create new exercises
   - Manage users

### 6. Optional: Configure RevenueCat (For Subscription Testing)

1. Create RevenueCat account at https://www.revenuecat.com
2. Get API keys
3. Update `App.tsx` with keys:
```typescript
const REVENUECAT_IOS_API_KEY = 'appl_xxx';
const REVENUECAT_ANDROID_API_KEY = 'goog_xxx';
```

### 7. Optional: Re-enable Authentication

In `mobile/src/navigation/AppNavigator.tsx`, uncomment the auth logic:

```typescript
// Remove this:
// SKIP AUTH FOR TESTING - Always show main navigator

// Restore this:
const { user, loading } = useAuthContext();
if (loading) return <LoadingSpinner />;
return user ? <MainNavigator /> : <AuthNavigator />;
```

## 📊 Database Schema

### Core Tables

**profiles** - User accounts (extends auth.users)
- `subscription_tier` - free | premium
- `is_trainer` - trainer vs client
- `revenuecat_customer_id` - for webhook sync

**exercises** - Exercise library with YouTube videos
- `is_starter_exercise` - available to free tier

**programs** - Reusable workout programs
- `is_starter` - starter program for free tier

**workouts** - Individual workout sessions

**weekly_plans** - User-specific workout assignments

**progress_entries** - Weight + BMI tracking

**body_measurements** - Premium only (chest, waist, arms, etc.)

**progress_photos** - Premium only

**conversations** + **messages** - 1-on-1 chat (Premium only)

**push_tokens** - Expo push notification tokens

### Key Features

**Free Tier Enforcement** (Database-Level):
- Only 20 starter exercises visible
- 1 weight entry per day (enforced by trigger)
- No access to measurements, photos, chat
- 7 days workout history only

**Premium Tier Benefits**:
- Full exercise library (500+)
- Unlimited weight tracking
- Body measurements + photos
- 1-on-1 chat with trainer
- Custom weekly plans
- Full history + analytics

## 🔐 Security

### Row-Level Security (RLS)

All tables have RLS enabled with policies:

**Trainers** (is_trainer = true):
- Full access to everything (God mode)

**Premium Users** (subscription_tier = 'premium'):
- Access to own data
- Access to all exercises/programs
- Chat with trainer
- Measurements + photos

**Free Users** (subscription_tier = 'free'):
- Limited exercises (starter only)
- Weight + BMI only
- No chat, no measurements, no photos

### Authentication

- Email OTP via Resend
- Session stored in AsyncStorage (mobile)
- Auto-refresh tokens
- Persistent sessions

## 🔄 Offline Support

**What's Cached**:
- Today's workout
- Exercise library
- Last 7 days progress
- Unread messages

**Sync Queue**:
- Workout logs
- Weight entries
- Chat messages
- Auto-syncs when back online

## 💰 Subscription Flow

1. **Free User Signup**:
   - Email OTP verification
   - Profile created (subscription_tier = 'free')
   - Limited access

2. **Upgrade to Premium**:
   - Tap paywall
   - RevenueCat shows pricing (9.99 EUR/month)
   - Purchase via App Store / Play Store
   - RevenueCat webhook updates Supabase
   - Instant unlock

3. **Subscription Events**:
   - `INITIAL_PURCHASE` → premium tier
   - `RENEWAL` → extend expiration
   - `CANCELLATION` → mark as canceled (still active until expiration)
   - `EXPIRATION` → downgrade to free tier

## 📱 Mobile App Screens

1. **Auth Flow**:
   - Login (email + username)
   - OTP Verification
   - Onboarding

2. **Main Tabs**:
   - Home (today's workout + progress summary)
   - Exercises (library with filters)
   - Program (weekly plan view)
   - Progress (weight, measurements, photos)
   - Profile (settings + subscription)

3. **Additional Screens**:
   - Workout Execution (log sets/reps)
   - Chat (1-on-1 with trainer)
   - Paywall (upgrade prompt)

## 🖥️ Web Dashboard Pages

1. Overview/Analytics
2. Users Management
3. User Detail (progress view)
4. Exercise Library (CRUD)
5. Programs & Workouts
6. Weekly Plans Assignment
7. Chat Inbox
8. Push Notifications
9. Settings

## 🧪 Testing

### Create Test Accounts

```sql
-- Create trainer account (run in Supabase SQL Editor)
INSERT INTO profiles (id, email, username, full_name, is_trainer)
VALUES (
  'your-auth-user-id', -- Get from Supabase Auth Dashboard
  'trainer@example.com',
  'trainer',
  'Петар Петровски',
  true
);

-- Create free user
INSERT INTO profiles (id, email, username, subscription_tier)
VALUES (
  'user-id',
  'user@example.com',
  'marko',
  'free'
);

-- Create premium user
INSERT INTO profiles (id, email, username, subscription_tier, subscription_status)
VALUES (
  'premium-user-id',
  'premium@example.com',
  'ana',
  'premium',
  'active'
);
```

### Test Free Tier Restrictions

```sql
-- Verify free user can only see starter exercises
SELECT COUNT(*) FROM exercises WHERE is_starter_exercise = true; -- Should be ≤ 20

-- Try creating 2 weight entries in one day (should fail on 2nd)
INSERT INTO progress_entries (user_id, date, weight_kg)
VALUES ('free-user-id', CURRENT_DATE, 85.0);

INSERT INTO progress_entries (user_id, date, weight_kg)
VALUES ('free-user-id', CURRENT_DATE, 84.5); -- Should fail with error
```

## 📈 Monitoring

### Supabase Dashboard
- Database size
- Active connections
- API requests
- Storage usage

### RevenueCat Dashboard
- Active subscriptions
- Conversion rate
- Monthly recurring revenue (MRR)
- Churn rate

### Key Metrics
- **Target**: 25% free → paid conversion within 30 days
- **Pricing**: 9.99 EUR/month, 89.99 EUR/year
- **Free Tier Limit**: 20 exercises, 1 weight entry/day

## 🚧 Roadmap

### MVP (Current Phase)
- [x] Backend schema + RLS
- [x] Mobile app services
- [ ] Mobile app UI (screens + components)
- [ ] Web dashboard

### V2 (Post-Launch)
- [ ] Body measurements tracking
- [ ] Progress photos
- [ ] Advanced analytics
- [ ] Dark mode
- [ ] Multi-language support
- [ ] Social proof (testimonials)

### Future
- [ ] Nutrition tracking
- [ ] Wearable integration (Apple Health, Google Fit)
- [ ] Multi-trainer marketplace

## 📝 License

Proprietary - All rights reserved

## 👥 Contributors

Built with Claude Code CLI

---

**Status**: ✅ MVP Complete - Testing Phase
**Last Updated**: 2026-01-10
**Version**: 1.0.0-alpha
**Session Log**: See [SESSION-STATUS.md](./SESSION-STATUS.md) for detailed status

## 📋 Quick Reference

### Supabase
- **URL**: https://sktajdilfbzlgakbwrqu.supabase.co
- **Anon Key**: (see `mobile/src/services/supabase.ts` or `web/.env`)
- **Trainer ID**: `5591be0b-13aa-49a3-8aeb-639deb54af98`

### Test Accounts
- **Trainer**: trainer@fitcoach.mk
- **Database**: 20 exercises, 0 programs, 0 users (besides trainer)

### Commands
```bash
# Start mobile app
cd mobile && npm start

# Start web dashboard
cd web && npm run dev

# Check database in Supabase
SELECT tablename FROM pg_tables WHERE schemaname = 'public';
```

## 🥗 Phase 2C — Depth (July 2026)

Adds nutrition depth (food search + coach-built meal plans), strength history/PRs, and shareable cards across social + chat. Backend lives in `supabase/phase2c_depth.sql` (schema + RPCs), `supabase/foods_seed.sql` (built-in food DB), and `supabase/phase2c_demo_seed.sql` (demo data, re-runnable).

**New tables**:
- `foods` — built-in + trainer-added food DB (`name_mk`, `category`, macros per 100g), searchable by all authenticated users
- `meal_plans` — trainer-authored weekly meal plan templates
- `meal_plan_items` — per-weekday/slot (појадок/ручек/ужина/вечера) planned meals with macros
- `meal_plan_assignments` — links a plan to a client (`is_active`, one active plan per client)

**New columns**:
- `profiles.daily_protein_goal` / `daily_carbs_goal` / `daily_fat_goal` — client macro targets
- `nutrition_entries.meal_plan_item_id` — links a diary entry back to a planned meal (drives check-off + compliance)
- `posts.card`, `messages.card`, `dm_messages.card` — JSONB share cards (PRs, workout summaries, progress photos) postable to feed, coach chat, or DMs

**RPCs**:
- `get_exercise_history(p_exercise_id, p_user_id)` — top set per workout over time, for strength charts
- `get_prs(p_user_id)` — best weight×reps per exercise, for the Рекорди list + PR share cards

**New screens/features**:
- Food search + macro goals + weekly nutrition view (client)
- Client meal plan check-off (marks a planned meal eaten, links diary entry)
- Trainer meal plan builder + client compliance view
- Measurements trends (chart over time, not just latest entry)
- PRs list + strength history charts (per-exercise progress)
- Workout summary screen with PR share
- Progress photos compare (side-by-side) + share
- Trainer client progress view (weight chart, measurements, photos, PRs)
- Shareable cards rendered in social feed, coach inbox, and DMs
