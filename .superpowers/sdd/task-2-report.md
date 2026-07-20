# Task 2 Report: Core Shared Components (Button, Card, Input)

## Status
COMPLETE — all three components restyled to Stitch design system.

## TSC Gate
- Baseline: 28 errors
- After task: 23 errors (5 eliminated, 0 new)
- Eliminated errors:
  - `Button.tsx(15,3)` — unused `View` import removed
  - `Card.tsx(49,25)` — style-array overload fixed via `StyleProp<ViewStyle>`
  - `Card.tsx(55,16)` — style-array overload fixed via `StyleProp<ViewStyle>`
  - `Input.tsx(71,11)` — style-array overload fixed via extracted `StyleProp<ViewStyle>` variable
  - `Input.tsx(75,10)` — style-array overload fixed via extracted `StyleProp<ViewStyle>` variable

## Files Changed
- `mobile/src/components/common/Button.tsx`
- `mobile/src/components/common/Card.tsx`
- `mobile/src/components/common/Input.tsx`

## Button Changes
- Removed `LinearGradient`, `View`, `GRADIENTS`, `GRADIENT_POSITIONS` imports
- `gradient` variant now renders identical to `primary` (flat gold)
- base: `minHeight: 56`, `borderRadius: 12`, no shadow
- `primary`/`gradient`: `backgroundColor: COLORS.primary`, text `color: COLORS.onPrimary`, `fontFamily: FONTS.heading`
- `secondary`/`outline`: transparent bg, `borderWidth: 2, borderColor: COLORS.white`, white text
- `danger`: `backgroundColor: COLORS.error`, white text
- disabled: `backgroundColor: COLORS.surfaceHigh, opacity: 0.6`
- ActivityIndicator: `COLORS.onPrimary` for filled, `COLORS.white` for bordered

## Card Changes
- `backgroundColor: COLORS.surface`, `borderWidth: 1`, `borderColor: COLORS.border`, `borderRadius: 12`
- Removed all drop shadows (SHADOWS were already zeroed in Task 1)
- Style array properly typed as `StyleProp<ViewStyle>` (fixes pre-existing overload errors)

## Input Changes
- `backgroundColor: COLORS.surface` on container
- Removed all-side border; replaced with `borderBottomWidth: 2, borderBottomColor: COLORS.border`
- Focused state: `borderBottomColor: COLORS.primary`
- `borderTopLeftRadius: 12`, `borderTopRightRadius: 12`
- Text: `fontFamily: FONTS.body`, `color: COLORS.text`
- Placeholder: `COLORS.textMuted` (was `COLORS.white`)
- Label: `fontFamily: FONTS.bodyMedium` (was `fontWeight`)
- Style arrays typed as `StyleProp<ViewStyle>` (fixes pre-existing overload errors)

## Self-Review
- APIs unchanged: all prop signatures identical to originals
- All variants render: primary, secondary, danger, outline, gradient (=primary), default/surface/accent card variants
- No hardcoded hex values — all colors from COLORS tokens
- No new TSC errors introduced

## Concerns
None — clean result.
