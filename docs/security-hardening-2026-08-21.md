# Dragon pre-launch security hardening — Aug 21-22, 2026

Full punch list (interactive HTML, 46 findings from a live-DB + 3-agent audit) is at
`docs/dragon-punch-list.html`. This doc is the plain-text record of what was actually
done against it, for anyone who wasn't in the session.

**Two calls made without asking, both still worth confirming:**
- **Single-coach product.** `coach2` (micevskifilip08@gmail.com, created 2026-08-03)
  was treated as the owner's own test login, not a second business. Trainer promotion
  is now locked to service-role only either way — if Dragon ever goes multi-coach,
  H1's real fix (a `coach_clients` ownership table + rewriting every `trainers_*`
  policy) still needs to happen for real.
- **Fixed the two premium/subscription bugs (D1, D2) now** instead of leaving them
  for v2, since the marginal cost was near-zero while already touching those files.

## Migrations applied to production (orvynqqtcanhefrimium)

- `017_security_hardening.sql` — C1, D1, H1, H2, H8, M8–M14, L8, L9, L11, L14
- `018_deletion_indexes_integrity.sql` — H9, M15, L12 (partial), L13
- `019_review_login_rate_limit.sql` — L4 (persistent counter half)

All three are idempotent and match what's live — verified with direct queries, not
just "should have worked."

## Edge functions redeployed

`link-preview`, `r2-sign-upload`, `revenuecat-webhook`, `send-notification`,
`review-login` — all live, all smoke-tested post-deploy (see below). New shared file:
`supabase/functions/_shared/cors.ts` (origin allowlist used by all 5).

## What's closed, by finding

**Critical**
- **C1** — self-promote-to-trainer (`is_trainer` writable via a bare PATCH to your
  own profile, no `WITH CHECK`). Fixed with a `WITH CHECK` + a `BEFORE INSERT/UPDATE`
  trigger. Caught and fixed a real bug in the trigger itself mid-session: it was
  `SECURITY DEFINER`, which makes `current_user` resolve to the function *owner*
  (`postgres`) for every caller, silently disabling the whole guard. Proven closed
  end-to-end against the live REST API with a real user JWT for the demo client:
  self-promote → `403 42501`, normal own-field edit → `200`.
- **C2** — 4 of 5 storage buckets (chat-media, feed-images, meal-images, avatars)
  were public-read with no auth. Re-privatised with participant/membership-scoped
  policies.

**High** — all 10 closed: H1 (single-coach lock), H2 (chat ownership), H3 (trainer
screens gated at the navigator level — `AppNavigator.tsx`'s `requireTrainer()`
wrapper; `ProgramDetail` deliberately left unguarded, it's genuinely shared with the
client's own MyPrograms flow), H4 (Sentry SDK wired, inert until you add a DSN), H5
(security headers, already done before this session started), H6 (IPv6 SSRF, already
fixed with a much deeper pinned-IP approach than the original bug even described), H7
(`send-notification` neutered to a 410 stub, no live caller), H8 (spoofed-sender push
vector), H9 (account deletion FK chain → `SET NULL`, `delete_own_account()` RPC), H10
(no code change — it's a documentation/process finding about migration history; this
doc plus the numbered migrations going forward are the mitigation).

**Medium** — 14 of 15 closed. M1 (console stripping via babel, prod-only, +3 worst
call sites de-sensitized directly), M2 (AES-256-CTR encrypted session storage via
SecureStore — **caught and fixed a real crypto bug mid-session**: the first version
reused a fixed `Counter(0)` for every encryption, a real CTR keystream-reuse flaw;
now a fresh random IV per write, prepended to the ciphertext), M3 (OTP resend
cooldown + attempt cap), M4 (mobile `toUserMessage()` helper mirroring web's, applied
across `auth.ts` and ~50 screens/hooks — verified zero raw `error.message` reaching
any UI surface app-wide), M6 (already done), M7 (R2 upload content-type/size pinned
into the signature), M8–M14 (dead functions dropped, health-data RPCs revoked from
`anon`/**and `PUBLIC`** — caught that a plain `REVOKE ... FROM anon` is a no-op
against the default `PUBLIC` grant, DM/friendship tamper fixes, post moderation now
DB-enforced). M5 open: code-signing keypair generated and wired (`app.json`, gitignored
private key in `mobile/keys/`) — actually publishing a signed update, and 2FA on the
EAS account, are yours to do.

**Low** — 13 of 15 closed: L1 (guest heartbeat), L2 (already done), L3 (dead
`mobile/.env` deleted — nothing read it, confirmed), L4 (both halves — failures-only
counter + persistent table), L7 (already clean, zero `select('*')` in web), L8, L9,
L10 (CORS allowlist across all 5 functions, verified live both directions), L11, L13,
L14, L15 (already done). L12 left partial on purpose — the `auth.users` vs
`profiles(id)` FK-target inconsistency is cosmetic, not a live bug, and said in
018's own comment that it deserves a dedicated reviewed migration, not a ride-along.

**Deferred (v2)** — D1, D2 both closed alongside the Critical/High work above.

## A second bug class caught by an automated background review, not by me

Two of my own "fixes" had a real flaw, found by a security-review hook mid-session,
both corrected and redeployed same session:

1. **Message-tamper guard trigger self-defeat.** `guard_messages_recipient_columns`
   / `guard_dm_messages_recipient_columns` checked `new.sender_id = auth.uid()` to
   decide "is this the sender editing their own message." `new.sender_id` is
   attacker-controlled — a recipient could UPDATE a message and set `sender_id` to
   themselves in the same statement, which also passed RLS's `WITH CHECK`. Fixed by
   keying the check on `old.sender_id` and requiring sender/recipient/conversation to
   stay unchanged.
2. **AES-CTR nonce reuse**, described above under M2.

Worth remembering: a live-DB "it applied without error" is not the same as "it works
correctly." Both bugs passed their migration cleanly and only surfaced under an
actual exploit-shaped test.

## Still open, and why (all need you, not more code)

| Item | What's needed |
|---|---|
| H4 / Sentry | Create a sentry.io project, drop the DSN into `mobile/app.json`'s `extra.sentryDsn` |
| D2 / RevenueCat | Paste the generated `REVENUECAT_WEBHOOK_SECRET` value into RevenueCat's dashboard webhook config when billing goes live |
| M5 / EAS 2FA | Turn on 2FA on the EAS/Expo account yourself |
| M5 / explicit update check | Product decision (silent-apply vs. visible check UX) — didn't want to change behavior unasked |
| L3 / dev Supabase project | Real infra + cost decision |
| L12 / FK-target cleanup | Cosmetic, its own migration, not urgent |
| H1 real multi-coach model | Only if Dragon stops being single-coach |

## Verification notes for anyone re-checking this later

- Both mobile and web typecheck clean (`npx tsc --noEmit`) as of this session.
- Live REST-API test used a genuine minted session for the demo client
  (gogevgelija@gmail.com) via the GoTrue admin `generate_link` + `verify` flow — not
  a simulated `SET ROLE`. That distinction mattered: an earlier simulated test via
  the Supabase Management API's SQL channel was structurally incapable of proving
  the fix, because that channel always authenticates as `postgres`, which the fix
  correctly carves out for legitimate dashboard access.
- Edge function smoke tests (all passing as of deploy): `send-notification` → 410,
  `revenuecat-webhook`/`r2-sign-upload`/`link-preview` → 401 unauthenticated,
  `review-login` → 401 wrong credentials + persisted to `review_login_attempts`,
  CORS confirmed both directions (attacker origin gets no ACAO header, real dashboard
  origin does).
