# Next Steps - Implementation Roadmap

**Created**: 2026-01-09
**Current Progress**: 60% Complete (18/30 tasks)
**Status**: Mobile Core Complete, UI Layer Pending

---

## 🎯 What's Been Built (18 files)

### ✅ Backend (3 files - 100% Complete)
1. `supabase/migrations/001_initial_schema.sql` - Complete database
2. `supabase/functions/revenuecat-webhook/index.ts` - Subscription sync
3. `supabase/functions/send-notification/index.ts` - Push notifications

### ✅ Mobile Core (15 files - 100% Complete)

**Project Setup (4 files)**
4. `mobile/package.json`
5. `mobile/app.json`
6. `mobile/tsconfig.json`
7. `mobile/App.tsx`

**Services (5 files)**
8. `mobile/src/services/supabase.ts`
9. `mobile/src/services/auth.ts`
10. `mobile/src/services/revenuecat.ts`
11. `mobile/src/services/offline.ts`
12. `mobile/src/services/notifications.ts`

**Contexts (3 files)**
13. `mobile/src/contexts/AuthContext.tsx`
14. `mobile/src/contexts/SubscriptionContext.tsx`
15. `mobile/src/contexts/OfflineContext.tsx`

**Types (2 files)**
16. `mobile/src/types/database.ts`
17. `mobile/src/types/models.ts`

**Utils (3 files)**
18. `mobile/src/utils/constants.ts`
19. `mobile/src/utils/formatters.ts`
20. `mobile/src/utils/validators.ts`

**Hooks (4 files)**
21. `mobile/src/hooks/useExercises.ts`
22. `mobile/src/hooks/useWeeklyPlan.ts`
23. `mobile/src/hooks/useProgress.ts`
24. `mobile/src/hooks/useChat.ts`

---

## 📋 What Needs to Be Built (12 remaining tasks)

### Priority 1: Mobile Navigation (3 files)
Create the navigation structure so screens can be connected:

```
mobile/src/navigation/
├── types.ts                    # Navigation param types
├── AuthNavigator.tsx           # Login → OTP → Onboarding
├── MainNavigator.tsx           # Bottom tabs (Home, Exercises, Program, Progress, Profile)
└── AppNavigator.tsx            # Root (checks auth state)
```

**Start with**: `navigation/types.ts`

### Priority 2: Mobile Common Components (5-10 components)
Reusable UI components:

```
mobile/src/components/common/
├── Button.tsx                  # Primary/Secondary buttons
├── Input.tsx                   # Text input with validation
├── Card.tsx                    # Content card wrapper
├── LoadingSpinner.tsx          # Activity indicator
├── ErrorMessage.tsx            # Error display
├── EmptyState.tsx              # "No data" message
└── PaywallBanner.tsx           # Inline upgrade prompt
```

**Start with**: `components/common/Button.tsx`

### Priority 3: Mobile Screens (11 screens)

#### Auth Screens (3 files)
```
mobile/src/screens/auth/
├── LoginScreen.tsx             # Email + username input
├── OTPScreen.tsx               # 6-digit code verification
└── OnboardingScreen.tsx        # First-time user setup
```

#### Main Screens (8 files)
```
mobile/src/screens/
├── home/
│   ├── HomeScreen.tsx          # Dashboard (free vs paid)
│   └── UpgradeScreen.tsx       # Paywall (RevenueCat)
├── exercises/
│   └── ExercisesScreen.tsx     # Exercise library + filters
├── program/
│   ├── ProgramScreen.tsx       # Weekly plan view
│   └── WorkoutExecutionScreen.tsx  # Log sets/reps
├── progress/
│   └── ProgressScreen.tsx      # Weight tracking + charts
├── chat/
│   └── ChatScreen.tsx          # 1-on-1 messages (premium)
└── profile/
    └── ProfileScreen.tsx       # Settings + subscription
```

**Start with**: `screens/auth/LoginScreen.tsx`

### Priority 4: Web Dashboard (1 complete project)

```
web/                            # Create from scratch
├── package.json                # Vite + React + TypeScript
├── vite.config.ts
├── index.html
├── src/
│   ├── main.tsx
│   ├── App.tsx
│   ├── services/
│   │   └── supabase.ts         # Same as mobile
│   ├── guards/
│   │   └── TrainerGuard.tsx    # is_trainer = true check
│   ├── components/
│   │   └── layout/
│   │       ├── Sidebar.tsx     # Navigation menu
│   │       └── Header.tsx      # Top bar
│   └── pages/
│       ├── LoginPage.tsx
│       ├── DashboardPage.tsx   # Analytics/KPIs
│       ├── UsersPage.tsx       # User list + filters
│       ├── ExercisesPage.tsx   # Exercise CRUD
│       ├── ProgramsPage.tsx    # Program builder
│       ├── PlansPage.tsx       # Assign weekly plans
│       ├── ChatPage.tsx        # Inbox
│       ├── NotificationsPage.tsx  # Send push
│       └── SettingsPage.tsx    # App config
```

**Start with**: Initialize Vite project

---

## 🚀 Quick Start Commands

### To Resume Mobile App Development:
```bash
cd mobile

# Check what exists
ls -la src/navigation/     # Should be empty
ls -la src/components/     # Should be empty
ls -la src/screens/        # Should be empty

# Install dependencies (if not done)
npm install

# Start Expo
npm start
```

### To Start Web Dashboard:
```bash
# From project root
npm create vite@latest web -- --template react-ts
cd web
npm install
npm install @supabase/supabase-js react-router-dom
npm run dev
```

---

## 📐 Implementation Order

### Phase 1: Mobile Navigation (Est: 1-2 hours)
1. Create `navigation/types.ts` with screen param types
2. Create `AuthNavigator.tsx` (stack: Login → OTP → Onboarding)
3. Create `MainNavigator.tsx` (bottom tabs: 5 screens)
4. Create `AppNavigator.tsx` (root: checks auth, shows Auth or Main)
5. Test: App should compile and show blank screens

### Phase 2: Mobile Components (Est: 2-3 hours)
1. Create `Button.tsx` with primary/secondary variants
2. Create `Input.tsx` with validation + error display
3. Create `Card.tsx` wrapper
4. Create `LoadingSpinner.tsx`
5. Create `PaywallBanner.tsx` (shows "Upgrade" for free users)
6. Test: Import in screens, verify rendering

### Phase 3: Auth Screens (Est: 2-3 hours)
1. Create `LoginScreen.tsx`:
   - Email + username inputs
   - "Send Code" button
   - Calls `sendOTP()` from AuthContext
2. Create `OTPScreen.tsx`:
   - 6-digit code input
   - "Verify" button
   - Calls `verifyOTP()` from AuthContext
3. Create `OnboardingScreen.tsx`:
   - Welcome message
   - "Get Started" button
4. Test: Complete auth flow

### Phase 4: Main Screens (Est: 5-8 hours)
1. **HomeScreen.tsx**:
   - Show today's workout (if premium)
   - Show starter program (if free)
   - Show progress summary
   - Upgrade banner (if free)

2. **ExercisesScreen.tsx**:
   - Use `useExercises()` hook
   - Filter by muscle group
   - Search bar
   - YouTube player modal

3. **ProgramScreen.tsx**:
   - Use `useWeeklyPlan()` hook
   - Show weekly calendar
   - Tap day → workout detail
   - Free tier: show starter program only

4. **ProgressScreen.tsx**:
   - Use `useProgress()` hook
   - Weight chart (react-native-chart-kit)
   - Add weight button
   - Measurements (premium only)

5. **ChatScreen.tsx**:
   - Use `useChat()` hook
   - Message list (FlatList)
   - Text input
   - Image upload
   - Free tier: show paywall

6. **ProfileScreen.tsx**:
   - User info
   - Subscription status
   - "Manage Subscription" (RevenueCat)
   - Logout button

7. **UpgradeScreen.tsx**:
   - Show pricing (9.99 EUR/month)
   - Features list (free vs paid)
   - "Subscribe" button (RevenueCat)

8. **WorkoutExecutionScreen.tsx**:
   - Exercise list from workout
   - Log sets/reps for each
   - Timer
   - Complete button

### Phase 5: Web Dashboard (Est: 8-12 hours)
1. **Setup** (1 hour):
   - `npm create vite`
   - Install dependencies
   - Configure Supabase

2. **Layout** (2 hours):
   - Sidebar navigation
   - Header with user info
   - TrainerGuard

3. **Pages** (5-9 hours):
   - Login (email/password, not OTP)
   - Dashboard (KPIs, charts)
   - Users list + detail
   - Exercise CRUD
   - Program builder
   - Weekly plan assigner
   - Chat inbox
   - Notifications sender
   - Settings

---

## 🎨 Design Notes

### Mobile App
- **Colors**: Primary orange (#FF6B35), white/gray backgrounds
- **Fonts**: System default (SF Pro on iOS, Roboto on Android)
- **Language**: Macedonian UI text
- **Free Tier UI**: Show 🔒 lock icons on premium features

### Web Dashboard
- **Style**: Clean, minimal, desktop-first
- **Library**: Use shadcn/ui or Tailwind CSS
- **Charts**: Recharts or Chart.js
- **Tables**: Pagination, sorting, filters

---

## ✅ Testing Checklist

### Mobile App
- [ ] Auth flow (email → OTP → login)
- [ ] Free tier restrictions (20 exercises, 1 weight entry/day)
- [ ] Premium tier features (chat, measurements, full library)
- [ ] Offline sync (log workout offline → syncs when online)
- [ ] RevenueCat purchase (upgrade to premium)
- [ ] Push notifications (new message, new plan)

### Web Dashboard
- [ ] Trainer login
- [ ] Create exercise with YouTube URL
- [ ] Create program with workouts
- [ ] Assign weekly plan to user
- [ ] View user progress charts
- [ ] Chat with client
- [ ] Send push notification

---

## 📦 Dependencies Still Needed

### Mobile (already in package.json)
All dependencies are already specified. Just run `npm install`.

### Web (to be installed)
```bash
cd web
npm install @supabase/supabase-js
npm install react-router-dom
npm install @tanstack/react-query  # For data fetching
npm install recharts                # For charts
npm install lucide-react            # Icons
npm install tailwindcss             # Styling (optional)
```

---

## 🔧 Environment Variables

### Mobile `.env`
```env
SUPABASE_URL=https://your-project.supabase.co
SUPABASE_ANON_KEY=your-anon-key
REVENUECAT_IOS_API_KEY=appl_xxx
REVENUECAT_ANDROID_API_KEY=goog_xxx
```

### Web `.env`
```env
VITE_SUPABASE_URL=https://your-project.supabase.co
VITE_SUPABASE_ANON_KEY=your-anon-key
```

---

## 🐛 Known Issues / TODOs

### Mobile
- [ ] Add error boundaries for crash handling
- [ ] Implement pull-to-refresh on screens
- [ ] Add skeleton loaders for better UX
- [ ] Optimize image loading/caching
- [ ] Add haptic feedback on actions

### Web
- [ ] Add responsive design (mobile web)
- [ ] Implement CSV export for data
- [ ] Add bulk actions (assign plan to multiple users)
- [ ] Add analytics dashboard with real charts
- [ ] Implement dark mode

---

## 📞 Support

If resuming development:
1. Read this file first
2. Check `PROGRESS.md` for detailed status
3. Run `cat mobile/src/navigation/types.ts` to see if navigation exists
4. If file doesn't exist, start with navigation
5. If navigation exists, check components/screens

---

**END OF NEXT STEPS DOCUMENT**
