### Task 16: Profile (`_9`) + final sweep

**Files:**
- Modify: `mobile/src/screens/profile/ProfileScreen.tsx`
- Reference: `_9/screen.png` + `code.html`

- [ ] **Step 1: Read design + current screen**

- [ ] **Step 2: Restyle**

Centered avatar (gold ring) + verified/premium badge; name Montserrat bold + email muted; quick stats row (2 cards: дневна цел %, вкупно тренинзи); menu list card (`COLORS.surface`, dividers): Претплата, Лични податоци, Приватност, Врати купувања — each row icon + label + chevron, wiring to existing handlers where they exist (subscription → Upgrade, restore purchases → existing RevenueCat restore stub); red "Одјави се" row → existing logout; app version caption bottom (`expo-constants`).

- [ ] **Step 3: Final sweep**

- Grep the app for leftover hardcoded colors: `grep -rnE "#[0-9a-fA-F]{6}" mobile/src --include='*.tsx' | grep -v constants.ts | grep -v rgba` — fix any stragglers in screens/components touched by this redesign (leave auth screens Login/SignUp/OTP/Onboarding untouched unless they visibly clash; they're out of the 10 designs but should at least not crash — verify they render).
- `npx tsc --noEmit` passes.
- Full Expo walkthrough: Welcome → login → all 5 tabs → nutrition → exercise detail → workout execution → chat → paywall, each compared against its `screen.png`.

---

## Task Order & Dependencies

1 → 2 → 3 (foundation, serial) → 4 → 5 (backend, serial) → 6..16 screens (mostly independent; 7 depends on 5 and pairs with 8; 9 before 10).
