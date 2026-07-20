### Task 6: Welcome screen (`_2`)

**Files:**
- Modify: `mobile/src/screens/auth/WelcomeScreen.tsx`
- Reference: `~/Downloads/stitch_fitcoach_mk_management_suite/_2/screen.png` + `code.html`

- [ ] **Step 1: Read the design + current screen**

Read `_2/screen.png` (visual truth), skim `_2/code.html` for exact copy strings, read current `WelcomeScreen.tsx`.

- [ ] **Step 2: Restyle**

Layout per the design: full-bleed background image (use existing asset in `mobile/assets` or the auth background in the screen; dark gradient overlay via `expo-linear-gradient`, rgba(0,0,0,…) stops so bottom is near-black), Dragon logo/brand mark top or center, headline in Montserrat ExtraBold uppercase, value-proposition rows (icon + text: персонализирани тренинзи, план за исхрана, следење напредок — match the exact copy in `code.html`), gold primary `Button` "Најави се" → `navigation.navigate('Login')`, outline `Button` "Регистрирај се" → `navigate('SignUp')`. Keep existing navigation wiring untouched.

- [ ] **Step 3: Verify**

`npx tsc --noEmit` passes; compare in Expo against `_2/screen.png`.

---

