# Next Session - Quick Start Guide

**Date**: When you resume working
**Previous Session**: January 10, 2026

---

## 🚀 How to Resume Work

### Step 1: Start Mobile App
```bash
cd /Users/filipmicevski/Desktop/Filip/personaltrainer/mobile
npm start
```

Then press:
- `a` for Android
- `i` for iOS simulator
- Or scan QR code with Expo Go app on your phone

### Step 2: Test Exercises Screen

The app should now show **20 exercises** in the Exercises tab because we added them to the database.

**If exercises are still not showing:**
1. Press `r` in the terminal to reload
2. Check console logs for: `📊 Exercises fetched: {"count": 20}`
3. If count is still 0, verify in Supabase:
   ```sql
   SELECT COUNT(*) FROM exercises;
   ```

---

## 🎯 Immediate Next Steps (Priority Order)

### 1. Verify Exercises Display ✅
- [ ] Open Exercises tab
- [ ] Should see 20 exercises listed
- [ ] Test muscle group filters (Гради, Раце, etc.)
- [ ] Test search functionality
- [ ] Tap on an exercise → modal should open
- [ ] Tap YouTube link → video should open

### 2. Test Other Screens
- [ ] **Home Screen**: Should show empty state or upgrade prompt
- [ ] **Program Screen**: Should show empty state (no plans yet)
- [ ] **Progress Screen**: Should show empty state (no data)
- [ ] **Profile Screen**: Should load with settings

### 3. Add More Test Data

Run in Supabase SQL Editor:

```sql
-- Create a sample program
INSERT INTO programs (name, duration_weeks, days_per_week, difficulty, is_starter)
VALUES ('Starter Program', 4, 3, 'beginner', true);

-- Get the program ID
SELECT id, name FROM programs;

-- Create workouts for that program
-- (You'll need the program_id from above)
INSERT INTO workouts (program_id, name, estimated_duration_minutes)
VALUES
  ('program-id-here', 'Workout A - Upper Body', 45),
  ('program-id-here', 'Workout B - Lower Body', 45),
  ('program-id-here', 'Workout C - Full Body', 60);
```

### 4. Test Web Dashboard

```bash
cd /Users/filipmicevski/Desktop/Filip/personaltrainer/web
npm run dev
```

- [ ] Login with trainer@fitcoach.mk
- [ ] View exercises list
- [ ] Try creating a new exercise
- [ ] View users list
- [ ] Explore other pages

---

## 📝 What Was Completed Last Session

✅ Supabase backend fully deployed (15 tables)
✅ Mobile app built (15+ screens, navigation working)
✅ Web dashboard built (9 pages)
✅ 20 sample exercises added to database
✅ Trainer account created
✅ Both apps connecting to Supabase successfully
✅ Authentication temporarily bypassed for testing
✅ RLS policies disabled for development

---

## 🐛 Known Issues to Fix

### 1. Exercises Not Displaying (CURRENT)
**Status**: Likely fixed after inserting exercises, needs reload
**Action**: Press `r` to reload app

### 2. setState Warning
**Error**: "Cannot update a component while rendering a different component"
**Location**: ExercisesScreen / useExercises hook
**Impact**: Non-blocking, app works
**Priority**: Low

### 3. Push Notifications Error
**Error**: Invalid projectId UUID
**Impact**: Non-blocking, app works
**Fix**: Configure Expo project ID in app.json
**Priority**: Medium

### 4. Missing App Icons
**Warning**: Unable to resolve "./assets/icon.png"
**Impact**: Cosmetic only
**Fix**: Add icon.png files to assets folder
**Priority**: Low

---

## 📚 Important Files to Reference

1. **SESSION-STATUS.md** - Complete session summary with all details
2. **README.md** - Updated project overview and setup instructions
3. **ARCHITECTURE.md** - Full system architecture documentation
4. **sample-exercises.sql** - SQL script for test data

---

## 🔗 Quick Links

### Supabase Dashboard
https://supabase.com/dashboard/project/sktajdilfbzlgakbwrqu

**Most Used Pages**:
- SQL Editor: Run queries and add data
- Table Editor: View/edit data visually
- Authentication: Manage user accounts

### Useful SQL Queries

```sql
-- View all exercises
SELECT name_mk, difficulty, muscle_groups
FROM exercises
ORDER BY name_mk;

-- Count data in each table
SELECT
  (SELECT COUNT(*) FROM exercises) as exercises,
  (SELECT COUNT(*) FROM programs) as programs,
  (SELECT COUNT(*) FROM workouts) as workouts,
  (SELECT COUNT(*) FROM profiles) as users;

-- Check trainer account
SELECT id, email, username, is_trainer
FROM profiles
WHERE is_trainer = true;
```

---

## 💡 Tips for Next Session

### Testing Mobile App Screens
1. Navigate to each tab and check for errors
2. Look for console logs showing data fetching
3. Test buttons and interactions
4. Check that free tier restrictions work

### Adding More Features
1. Start with web dashboard (easier to test database operations)
2. Create programs and workouts from dashboard
3. Then test viewing them in mobile app
4. Progress tracking next (weight entries, measurements)

### If Something Breaks
1. Check console logs in terminal
2. Check Supabase logs in dashboard
3. Verify credentials in config files
4. Try clearing cache: `npm start -- --clear`

---

## 🎯 Suggested Workflow for Next Session

**Session Goal**: Get full exercise viewing working in mobile app + Create first program in web dashboard

1. **[5 min]** Start both apps (mobile + web)
2. **[10 min]** Verify exercises display correctly in mobile app
3. **[15 min]** Test all mobile app tabs and screens
4. **[30 min]** Use web dashboard to create a complete program with workouts
5. **[15 min]** Create a weekly plan and assign to a test user
6. **[15 min]** View assigned plan in mobile app
7. **[10 min]** Document any bugs or issues found

Total: ~90 minutes for a productive session

---

## 📞 Emergency Commands

### App Won't Start
```bash
# Clear cache and reinstall
cd mobile
rm -rf node_modules
npm install
npm start -- --clear
```

### Database Connection Issues
```bash
# Check credentials in:
# mobile/src/services/supabase.ts
# web/.env

# Test connection in Supabase dashboard
```

### Need to Reset Database
```bash
# CAREFUL: This deletes all data!
# Run in Supabase SQL Editor:
TRUNCATE exercises, programs, workouts CASCADE;

# Then re-run sample-exercises.sql
```

---

**Good luck with your next session!** 🚀

If you run into issues, refer to SESSION-STATUS.md for detailed troubleshooting.
