### Task 1: Theme tokens + font loading

**Files:**
- Modify: `mobile/src/utils/constants.ts` (COLORS, FONTS, BORDER_RADIUS, SHADOWS)
- Modify: `mobile/App.tsx` (font loading)
- Modify: `mobile/package.json` (via npm install)

**Interfaces:**
- Produces: `COLORS` keys used by every later task: `background`, `surface`, `surfaceHigh`, `border`, `primary`, `onPrimary`, `text`, `textSecondary`, `textMuted`, `success`, `error`, plus legacy keys kept working. `FONTS.heading`, `FONTS.headingBold`, `FONTS.body`, `FONTS.bodyBold` font-family names.

- [ ] **Step 1: Install Archivo Narrow font package**

Run: `npm install @expo-google-fonts/archivo-narrow`
Expected: added to `package.json` dependencies.

- [ ] **Step 2: Update COLORS and FONTS in `constants.ts`**

Replace the `COLORS` and `FONTS` objects (keep every existing key so old references don't break; change values):

```ts
export const COLORS = {
  // Stitch FitCoach MK identity
  background: '#131313',      // deep black base
  surface: '#1C1B1B',         // cards / containers (Level 1)
  surfaceHigh: '#2A2A2A',     // elevated surface
  surfaceHighest: '#353534',
  border: '#2A2A2A',          // 1px card borders
  primary: '#FFD700',         // vibrant gold — primary actions ONLY
  onPrimary: '#090909',       // text on gold
  text: '#FFFFFF',
  textSecondary: '#E5E2E1',   // on-surface
  textMuted: '#D0C6AB',       // on-surface-variant, captions/labels
  success: '#27C96D',
  error: '#FF4B4B',
  warning: '#F59E0B',
  info: '#3B82F6',

  // Legacy aliases (keep old references compiling; map to new palette)
  primaryDark: '#E9C400',
  primaryLight: '#FFE16D',
  secondary: '#FFD700',
  secondaryLight: '#FFE16D',
  accent: '#FFD700',
  black: '#090909',
  darkGray: '#2A2A2A',
  gray: '#8A8782',
  lightGray: '#B5B2AD',
  white: '#FFFFFF',
  card: '#1C1B1B',
  textLight: '#E5E2E1',
  premium: '#FFD700',
  premiumDark: '#E9C400',
  free: '#8A8782',
  locked: '#2A2A2A',
};

export const FONTS = {
  heading: 'Montserrat_700Bold',
  headingBold: 'Montserrat_800ExtraBold',
  headingMedium: 'Montserrat_600SemiBold',
  body: 'ArchivoNarrow_400Regular',
  bodyMedium: 'ArchivoNarrow_500Medium',
  bodyBold: 'ArchivoNarrow_700Bold',
  // Legacy aliases
  regular: 'ArchivoNarrow_400Regular',
  medium: 'ArchivoNarrow_500Medium',
  bold: 'Montserrat_700Bold',
  light: 'ArchivoNarrow_400Regular',
  sizes: { xs: 12, sm: 14, md: 16, lg: 18, xl: 20, xxl: 24, xxxl: 32, hero: 40 },
  weights: { light: '300', regular: '400', medium: '500', semibold: '600', bold: '700' },
};
```

Also update `BORDER_RADIUS` to `{ sm: 4, md: 8, lg: 12, xl: 16, xxl: 24, full: 9999 }` and flatten `SHADOWS` per the design system's "tonal layering": set `card` and `small` to no-shadow (`shadowOpacity: 0, elevation: 0`) and keep only a soft floating shadow: `floating: { shadowColor: '#000', shadowOffset: { width: 0, height: 8 }, shadowOpacity: 0.5, shadowRadius: 24, elevation: 8 }`. Keep the `button` key but zero it out too (flat buttons).

- [ ] **Step 3: Load fonts in `App.tsx`**

```tsx
import { useFonts, Montserrat_600SemiBold, Montserrat_700Bold, Montserrat_800ExtraBold } from '@expo-google-fonts/montserrat';
import { ArchivoNarrow_400Regular, ArchivoNarrow_500Medium, ArchivoNarrow_700Bold } from '@expo-google-fonts/archivo-narrow';
```

Inside `App`, before the providers:

```tsx
const [fontsLoaded] = useFonts({
  Montserrat_600SemiBold, Montserrat_700Bold, Montserrat_800ExtraBold,
  ArchivoNarrow_400Regular, ArchivoNarrow_500Medium, ArchivoNarrow_700Bold,
});
if (!fontsLoaded) return null;
```

Also change `<StatusBar style="auto" />` to `<StatusBar style="light" />`.

- [ ] **Step 4: Type check**

Run: `npx tsc --noEmit`
Expected: no errors. (If old code referenced removed keys, add them back as aliases rather than editing consumers in this task.)

- [ ] **Step 5: Smoke test in Expo**

Run: `npx expo start` and confirm the app boots and fonts render (any screen). Stop the server.

---

