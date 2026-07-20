### Task 15: Premium Paywall (`premium`)

**Files:**
- Modify: `mobile/src/screens/home/UpgradeScreen.tsx`
- Modify: `mobile/src/navigation/AppNavigator.tsx` (Upgrade: `headerShown: false`, screen renders own close button)
- Reference: `premium/screen.png` + `code.html`

- [ ] **Step 1: Read design + current screen** (RevenueCat wiring is stubbed for Expo Go — preserve as-is)

- [ ] **Step 2: Restyle**

X close top-right; hero: headline per design ("Стани најдобрата верзија од себе" — take exact copy from `code.html`) Montserrat ExtraBold, supporting image/backdrop if the design uses one; feature comparison list (rows: feature name + check gold for Premium / muted dash for Free, matching `PRICING` and existing feature copy); plan selector: two selectable cards (Месечно / Годишно), selected = gold 2px border + gold radio, yearly shows "-30%" gold badge (use existing `PRICING` values for amounts); gold pill "Надгради на Premium" (existing purchase handler); "Откажи во секое време" muted caption. Keep purchase/restore logic untouched.

- [ ] **Step 3: Verify** — `npx tsc --noEmit`; compare against `premium/screen.png`.

---

