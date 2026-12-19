---
inclusion: always
---

# StudySprint design rules (for every builder)

Full system: `docs/DESIGN_SYSTEM.md`. Tokens: `app/globals.css`. Quality bar: dark-first, Linear / Vercel / Raycast craft.

1. Tokens only. No raw hex, `rgb()`, `hsl()`, px font sizes, `duration-150` or `animationDuration={800}` outside `app/globals.css`. Run `npm run check:tokens`; it prints file:line for every hit.
2. Colour: canvas, then `surface`, `surface-2`, `surface-3`, `surface-4` (one step per nesting level). Hairline `border-line`; controls `border-line-strong`. Text `ink`, `ink-muted`, `ink-subtle`. One accent: `accent` for text and icons, `accent-solid` for the one primary button. Status colours (`success`, `warning`, `danger`, `info`) only for real states, always with text or an icon. Charts use `chart-1` to `chart-5` in order.
3. Type: Inter only (`font-sans`; do not add `font-serif`). Use the scale `text-xs` to `text-display`, weights 400 / 500 / 600. `tnum` on every number, time, date and percentage.
4. Shape: `rounded-md` controls, `rounded-lg` cards, `rounded-xl` dialogs, `rounded-full` badges. Use `Card` from `components/ui/card`. No card inside a card.
5. Every state is designed: empty, loading, error, success, hover, pressed, focus-visible, disabled. No dead or placeholder buttons.
6. Motion: `duration-fast` (120 ms), `duration-base` (200 ms), `duration-slow` (320 ms), one `ease-out` curve, `animate-*` utilities from globals.css. Motion shows a change; it never loops or decorates. It stops under `prefers-reduced-motion` (the CSS does this; Recharts needs `isAnimationActive={!reducedMotion}`).
7. Focus: never remove the global focus ring; never add `outline-none` to an interactive element.
8. Touch: every control is at least 44 x 44 px under `pointer: coarse`. Design 375 px for thumbs; no horizontal overflow at 320 px.
9. Copy: the main action is always named "Log a session". Plain, calm words; no shame, no jargon.
10. Never: neon or highly saturated gradients, rainbow or multi-hue blobs, glowing neon borders, heavy backdrop-blur glass, emoji chrome, a second accent, lavender as a solid fill. Allowed (owner rule, 19 Dec 2026): soft ambient gradients (low opacity, at most two hues from tokens), subtle noise, layered gradient-fill surfaces, soft accent tints, purposeful motion on transform and opacity only.
11. Do not change `lib/`. Keep every role, aria label and visible text that tests depend on.

`.kiro/steering/ui-ux-pro-max/` (third-party, local only) is a reference checklist. These rules win over it.
