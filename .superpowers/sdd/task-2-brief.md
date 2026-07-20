### Task 2: Core shared components (Button, Card, Input)

**Files:**
- Modify: `mobile/src/components/common/Button.tsx`
- Modify: `mobile/src/components/common/Card.tsx`
- Modify: `mobile/src/components/common/Input.tsx`

**Interfaces:**
- Consumes: Task 1 `COLORS`/`FONTS`.
- Produces: `Button` props unchanged (`variant: 'primary' | 'secondary' | 'danger' | 'outline' | 'gradient'`) but restyled — later tasks use `primary` (gold pill) and `outline` (2px white border). `Card` and `Input` keep their existing prop signatures.

- [ ] **Step 1: Restyle Button**

Keep the component API identical. Style changes:
- base: `minHeight: 56`, `borderRadius: 12` (pass `style={{ borderRadius: 999 }}` at call sites that need pills), no shadow, `paddingVertical: SPACING.md`.
- `primary`: `backgroundColor: COLORS.primary`, text `color: COLORS.onPrimary`, `fontFamily: FONTS.heading`, `fontSize: 16`, no shadow.
- `secondary` and `outline`: transparent background, `borderWidth: 2, borderColor: COLORS.white`, white Montserrat text. (Map both variants to this so existing call sites converge on the Stitch secondary style.)
- `danger`: `backgroundColor: COLORS.error`, white text.
- `gradient`: remove the LinearGradient branch — render identically to `primary` (keeps call sites compiling, converges on flat gold).
- disabled: `backgroundColor: COLORS.surfaceHigh, opacity: 0.6`.
- `ActivityIndicator` color: `COLORS.onPrimary` for filled variants, `COLORS.white` for bordered.

- [ ] **Step 2: Restyle Card**

Read `Card.tsx` first, keep its API. Set: `backgroundColor: COLORS.surface`, `borderWidth: 1`, `borderColor: COLORS.border`, `borderRadius: 12`, remove drop shadows.

- [ ] **Step 3: Restyle Input**

Read `Input.tsx` first, keep its API. Set: `backgroundColor: COLORS.surface`, no side/top borders, `borderBottomWidth: 2`, `borderBottomColor: COLORS.border`, focused → `borderBottomColor: COLORS.primary` (track focus with local state via `onFocus`/`onBlur` if not already present), text `fontFamily: FONTS.body`, `color: COLORS.text`, placeholder `COLORS.textMuted`, `borderRadius: 12` on top corners is fine (`borderTopLeftRadius/RightRadius: 12`).

- [ ] **Step 4: Type check**

Run: `npx tsc --noEmit`
Expected: no errors.

---

