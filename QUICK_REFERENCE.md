# Quick Reference Guide

**One-page reference for developers**

---

## 📁 Project Structure

```
personaltrainer/
├── supabase/                   ✅ Complete
│   ├── migrations/
│   │   └── 001_initial_schema.sql
│   └── functions/
│       ├── revenuecat-webhook/
│       └── send-notification/
├── mobile/                     ⚠️  Core complete, UI pending
│   ├── src/
│   │   ├── services/          ✅ 5 files
│   │   ├── contexts/          ✅ 3 files
│   │   ├── types/             ✅ 2 files
│   │   ├── utils/             ✅ 3 files
│   │   ├── hooks/             ✅ 4 files
│   │   ├── navigation/        ✅ 4 files
│   │   ├── components/        ❌ Empty (needs 10+ files)
│   │   └── screens/           ❌ Placeholders (needs 11 screens)
│   ├── package.json
│   ├── app.json
│   └── App.tsx
└── web/                        ❌ Not started
```

---

## 🚀 Commands

### Setup
```bash
# Install mobile dependencies
cd mobile && npm install

# Start Expo dev server
npm start

# Deploy Supabase migrations
cd supabase && supabase db push

# Deploy edge functions
supabase functions deploy revenuecat-webhook
supabase functions deploy send-notification
```

### Development
```bash
# Run iOS simulator
npm run ios

# Run Android emulator
npm run android

# Check TypeScript
npx tsc --noEmit

# View Supabase logs
supabase functions logs revenuecat-webhook
```

---

## 🔑 Environment Variables

### Mobile (`.env`)
```env
SUPABASE_URL=https://xxx.supabase.co
SUPABASE_ANON_KEY=eyJxxx
REVENUECAT_IOS_API_KEY=appl_xxx
REVENUECAT_ANDROID_API_KEY=goog_xxx
```

### Web (`.env`)
```env
VITE_SUPABASE_URL=https://xxx.supabase.co
VITE_SUPABASE_ANON_KEY=eyJxxx
```

---

## 💾 Database

### Tables (15 total)
- `profiles` - User accounts
- `exercises` - Exercise library
- `programs` - Workout programs
- `workouts` - Individual workouts
- `workout_exercises` - Exercises in workouts
- `weekly_plans` - User assignments
- `workout_days` - Days in weekly plan
- `workout_logs` - Completed workouts
- `workout_log_exercises` - Set/rep tracking
- `progress_entries` - Weight/BMI
- `body_measurements` - Chest/waist/etc (premium)
- `progress_photos` - Before/after (premium)
- `conversations` - Chat conversations
- `messages` - Chat messages
- `push_tokens` - Notification tokens

### Key Queries
```sql
-- Create trainer account
INSERT INTO profiles (id, email, username, is_trainer)
VALUES ('user-id', 'trainer@example.com', 'trainer', true);

-- Create free user
INSERT INTO profiles (id, email, username, subscription_tier)
VALUES ('user-id', 'user@example.com', 'marko', 'free');

-- Create starter exercise
INSERT INTO exercises (name_en, name_mk, muscle_groups, difficulty, youtube_url, is_starter_exercise, created_by)
VALUES ('Push Up', 'Склек', ARRAY['Chest', 'Arms'], 'beginner', 'https://youtube.com/watch?v=xxx', true, 'trainer-id');

-- Check RLS policies
SELECT tablename, policyname FROM pg_policies WHERE schemaname = 'public';
```

---

## 🎨 Key Constants

### Colors
```typescript
COLORS.primary = '#FF6B35'
COLORS.background = '#F9FAFB'
COLORS.premium = '#FFD700'
COLORS.locked = '#EF4444'
```

### Pricing
```typescript
MONTHLY_EUR = 9.99
YEARLY_EUR = 89.99
YEARLY_DISCOUNT = 25%
```

### Free Tier Limits
```typescript
MAX_EXERCISES = 20
MAX_WEIGHT_ENTRIES_PER_DAY = 1
WORKOUT_HISTORY_DAYS = 7
```

---

## 🔗 Key Hooks

```typescript
// Authentication
const { user, signIn, verifyOTP, signOut } = useAuthContext();

// Subscription
const { isPremium, purchaseSubscription } = useSubscriptionContext();

// Exercises
const { exercises, loading } = useExercises('Гради');

// Weekly Plan
const { weeklyPlan } = useWeeklyPlan();

// Progress
const { entries, addEntry } = useProgress();

// Chat
const { messages, sendMessage, canUseChat } = useChat();

// Offline
const { isOnline, queueAction, syncNow } = useOfflineContext();
```

---

## 📱 Navigation

```typescript
// Navigate to screen
navigation.navigate('Home');

// Navigate with params
navigation.navigate('OTP', { email: 'user@example.com', username: 'marko' });

// Go back
navigation.goBack();

// Reset to screen
navigation.reset({
  index: 0,
  routes: [{ name: 'Home' }],
});
```

---

## 🎯 Common Tasks

### Add New Screen
1. Create file in `mobile/src/screens/`
2. Import in Navigator
3. Add to types in `navigation/types.ts`
4. Add route in Navigator component

### Add New Hook
1. Create file in `mobile/src/hooks/`
2. Use `useAuthContext()` for user ID
3. Use `supabase` from services
4. Return `{ data, loading, error, refetch }`

### Add New Component
1. Create file in `mobile/src/components/`
2. Use `COLORS`, `SPACING` from constants
3. Accept typed props
4. Export default

### Test RLS Policy
```sql
-- Set current user (simulates auth)
SET request.jwt.claims.sub = 'user-id';

-- Try query (should respect RLS)
SELECT * FROM exercises;
```

---

## 🐛 Troubleshooting

### Metro bundler issues
```bash
npx expo start -c  # Clear cache
```

### TypeScript errors
```bash
rm -rf node_modules
npm install
```

### Supabase connection
```bash
# Check .env file exists
cat mobile/.env

# Test connection
curl $SUPABASE_URL/rest/v1/profiles
```

### RevenueCat not working
```bash
# Check API keys
echo $REVENUECAT_IOS_API_KEY

# Check console logs
npx react-native log-ios  # iOS
npx react-native log-android  # Android
```

---

## 📊 Files Created (24 total)

### Backend (3)
- `001_initial_schema.sql`
- `revenuecat-webhook/index.ts`
- `send-notification/index.ts`

### Mobile Core (18)
- 4 project files
- 5 services
- 3 contexts
- 2 types
- 3 utils
- 4 hooks
- 4 navigation

### Docs (3)
- `README.md`
- `PROGRESS.md`
- `NEXT_STEPS.md`

---

## ✅ Completion Status

**Backend**: ✅ 100%
**Mobile Core**: ✅ 100%
**Mobile UI**: ❌ 0%
**Web Dashboard**: ❌ 0%

**Overall**: 60% complete

---

## 🎓 Learning Resources

- [Expo Docs](https://docs.expo.dev/)
- [React Navigation](https://reactnavigation.org/)
- [Supabase Docs](https://supabase.com/docs)
- [RevenueCat Docs](https://www.revenuecat.com/docs)
- [React Native](https://reactnative.dev/)

---

**Last Updated**: 2026-01-09
