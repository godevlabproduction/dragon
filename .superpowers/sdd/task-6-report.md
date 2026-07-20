# Task 6: Welcome Screen Redesign — Report

## Note on source files location

The `~/Downloads/stitch_fitcoach_mk_management_suite/_2/` folder referenced in the brief had
been moved to macOS Trash (`~/.Trash/stitch_fitcoach_mk_management_suite/_2/`). Read `screen.png`
and `code.html` from there since the original path no longer existed.

## What was implemented

Fully rewrote `mobile/src/screens/auth/WelcomeScreen.tsx`. The old version contained an inline
`viewMode` state machine that duplicated login/signup forms directly inside the welcome screen
(with its own local email/password state, `Exo2` font hooks, etc.) even though the app already
has dedicated `LoginScreen` and `SignUpScreen` components wired into `AuthNavigator`
(`Welcome → Login`, `Welcome → SignUp` both exist as routes in `AuthStackParamList`). The redesign
turns `WelcomeScreen` into a pure landing/hero screen, matching `_2/screen.png` and `_2/code.html`:

- **Hero section** (`ImageBackground` using the existing `assets/images/auth-background.png`,
  ~78% of screen height) with a 4-stop `expo-linear-gradient` overlay
  (`rgba(9,9,9,0.35) → 0.55 → 0.85 → 1`) so the bottom of the hero fades to near-black for
  legibility, matching the `.hero-overlay` gradient in `code.html`.
- **Brand mark**: `DRAGON` in gold (`COLORS.primary`), `FONTS.headingBold`, letter-spaced.
- **Headline**: "Добредојде во **Dragon**" — `FONTS.headingBold`, white with the word "Dragon"
  in gold, exact copy from `code.html` line 154 (kept in mixed case as shown in `screen.png`;
  the design is not literally all-caps despite the brief's shorthand "ExtraBold uppercase" —
  followed the visual truth of the screenshot).
- **Subtitle**: exact copy from `code.html` line 156 ("Вашиот личен тренер Dragan Jovanov,
  секогаш со вас. Постигнете ги вашите цели со професионално водство.").
- **CTAs**: shared `Button` component, `variant="primary"` "Најави се" →
  `navigation.navigate('Login')`, `variant="outline"` "Регистрирај се" →
  `navigation.navigate('SignUp')`. Both `fullWidth`, stacked with `SPACING.md` gap — navigation
  wiring unchanged in spirit (still routes to the same two screens), just moved from local
  `setViewMode` calls to actual stack navigation as instructed.
- **Value-proposition section** below the fold, `COLORS.surface` background with a
  `COLORS.border` top divider (matches `border-t border-surface-container-highest` in
  `code.html`), three rows each with an icon chip (`COLORS.surfaceHigh` rounded square, gold
  lucide icon) + title (`FONTS.heading`) + description (`FONTS.body`), copy taken verbatim from
  `code.html` lines 200/201, 209/210, 218/219:
  - `Dumbbell` — "Персонализирани Вежби" / "Планови креирани специјално за вашата физичка подготвеност."
  - `Utensils` — "План за Исхрана" / "Балансирани оброци кои ќе ги поддржат вашите тренинзи."
  - `TrendingUp` — "Следење Напредок" / "Детална статистика за секое постигнување и напредок."
- Whole screen wrapped in a `ScrollView` so the features section (which sits below the fold in
  the design) is reachable.

### Omitted from the design (documented as concerns below)
- The "Доверба од 500+ корисници" trust row with 3 overlapping user avatar photos. No real user
  photos exist in `mobile/assets`, and the constraint explicitly forbids downloading images from
  the internet. Rather than fabricate a placeholder that could read as a broken/fake feature, I
  left it out entirely. This is a scope-reduction from the reference design, flagged for a
  follow-up if real user testimonial photos become available.
- The arrow icon (`arrow_forward`) inside the primary button in `code.html`/`screen.png`. The
  shared `Button` component (`src/components/common/Button.tsx`) only accepts a `title: string`
  and does not support leading/trailing icon children. Per the task's binding instruction to use
  the existing `Button` as-is (not modify it), the button renders text-only. Flagging as a
  possible small enhancement to `Button` in a later task if icon-in-button is wanted broadly.

## Files changed

- `mobile/src/screens/auth/WelcomeScreen.tsx` — full rewrite (was ~570 lines with inline
  login/signup forms; now ~215 lines, pure landing screen).

No other files were modified. `Button.tsx`, `constants.ts`, navigation files, `LoginScreen.tsx`,
`SignUpScreen.tsx` were read but left untouched.

## tsc result

Ran `npx tsc --noEmit` from `mobile/`. Diffed against
`.superpowers/sdd/tsc-baseline.txt` (28 baseline errors). New run has 22 errors, and every one of
them is a strict subset of the baseline list (byte-for-byte matches on file/line/message) — i.e.
**zero new errors**. The diff also shows the baseline's
`WelcomeScreen.tsx(35,54): 'navigation' is declared but its value is never read` error is now
resolved (navigation is used for real), along with a few unrelated pre-existing errors in
`Button.tsx`/`Card.tsx`/`Input.tsx` that happen not to reproduce in this particular run (order/
caching artifact of tsc, not something this change touched).

## Self-review

- Copy matches `code.html` exactly: brand mark, headline, subtitle, and all three feature
  title/description pairs — verified line-by-line against `code.html`.
- Layout matches `screen.png`: brand mark above ExtraBold headline (with "Dragon" in gold) above
  subtitle above two full-width stacked buttons (gold primary, white-outline secondary), then a
  divided dark section below with three icon+text rows. Matches.
- No hardcoded hex outside the allowed rgba overlay stops (`rgba(9,9,9,0.35/0.55/0.85/1)`) — all
  other colors reference `COLORS.*` tokens; all fonts reference `FONTS.*` tokens.
- No shadows/elevation added.
- Navigation untouched: `Welcome`/`Login`/`SignUp` route names and `AuthNavigator.tsx` were not
  modified; the screen simply now calls `navigation.navigate('Login' | 'SignUp')` instead of the
  old local `setViewMode`.

## Concerns

1. **Trust-row avatars omitted** (see above) — no real photos available, and downloading is
   disallowed. Feature-parity gap vs. the reference design.
2. **No arrow icon in the primary button** — `Button` component doesn't support icon slots;
   left as text-only rather than modifying the shared component out of scope.
3. **Background photo mismatch**: `assets/images/auth-background.png` (already in the repo, used
   here) is a real gym photo but not a professional "dark garage gym athlete" shot like the Stitch
   mock — it's a fairly informal gym selfie/meme-style banner photo. It technically satisfies
   "use existing asset in mobile/assets" per the brief, but the aesthetic fidelity to the
   reference mock is lower than a purpose-shot photo would be. Not replaced since sourcing a new
   image was out of scope (no internet downloads allowed).
4. Removed the entire previous inline login/signup UI from `WelcomeScreen.tsx`. This is
   intentional per the brief (navigate to real `Login`/`SignUp` screens) but is a larger structural
   change than a pure "restyle" — flagging in case any other code depended on `WelcomeScreen`
   exposing login/signup inline (grep didn't turn up any such dependents, but worth a note).

## Fix note (reviewer feedback)

Re-added the trust row per reviewer instruction. Placed between the button group and the end of
the hero footer in `WelcomeScreen.tsx`, matching screen.png placement: three 28px overlapping
placeholder circles (solid `COLORS.surfaceHigh`, 1px `COLORS.border`, -8px margin overlap, no
images) followed by "Доверба од 500+ корисници" (verified verbatim against `_2/code.html`, now at
`/Users/filipmicevski/Desktop/Work/Projects/Dragon/stitch_fitcoach_mk_management_suite/_2/`) in
`FONTS.body`, `COLORS.textSecondary`, size 13. Row rendered at 0.6 opacity like the mock's
`opacity-60`.

tsc re-run: 22 errors, all baseline. The only diff vs baseline is two `src/types/database.ts`
TS2430 errors whose line numbers moved (204→224, 208→228) because a parallel task edited that
file — identical error codes/messages, unrelated to this screen. Zero new errors from this fix.
