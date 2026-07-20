### Task 14: Chat (`_8`)

**Files:**
- Modify: `mobile/src/screens/chat/ChatScreen.tsx`
- Reference: `_8/screen.png` + `code.html`

- [ ] **Step 1: Read design + current screen** (`useChat`, `SubscriptionContext` gating)

- [ ] **Step 2: Restyle**

Own header: back chevron, Dragan's avatar with green live dot (`COLORS.success`), name Montserrat bold + "Онлајн" muted caption, decorative Video and Info icons (no onPress action). Messages: user bubbles gold bg + black text, radius 16 with tail corner 4; trainer bubbles `COLORS.surfaceHigh` + white text; timestamps muted 11px. Input bar: dark surface pill input + gold circular send button. **Paywall overlay for free users:** full-screen 70% black backdrop over the chat, centered card: lock icon, "Разговорот е достапен со Premium" heading, gold "Надгради на Premium" → `navigate('Upgrade')`, ghost "Затвори" → `navigation.goBack()`. Keep message send/receive logic untouched.

- [ ] **Step 3: Verify** — `npx tsc --noEmit`; open via Home header chat icon; test both free (overlay) and premium (chat) states if possible; compare against `_8/screen.png`.

---

