---
inclusion: always
---

# StudySprint design rules (for every builder)

Full system: `docs/DESIGN_SYSTEM.md`. Decisions and glossary: `docs/design-notes.md`. Tokens: `app/globals.css`. Quality bar: dark-first, cohesive, deep, Linear / Vercel / Raycast craft.

1. Tokens only. No raw hex, `rgb()`, `hsl()`, px font sizes, `duration-150` or `animationDuration={800}` outside `app/globals.css`. JavaScript motion uses `components/system/motion-tokens.ts`. Run `npm run check:tokens`.
2. Colour: `canvas`, then `surface`, `surface-2` (raised), `surface-3`, `surface-4`. Hairline `border-line`; controls `border-line-strong`. Text `ink`, `ink-muted`, `ink-subtle`. One accent, cobalt: `accent` for text and icons, `accent-solid` for the one primary button and for ring and bar fills, `accent-soft` for tints. Semantic `success`, `warning`, `danger` only for meaning, with text or an icon. Subjects use `subjectColor(name)` (tokens `subject-1` to `subject-8`) everywhere.
3. Type: Plus Jakarta Sans (`font-sans`) for UI and headings; JetBrains Mono via `num` for numbers that matter. Scale 12 / 14 / 16 / 20 / 28 / 40 (`text-xs` to `text-3xl`). Headings track -0.02em. `tnum` on every number. Gradient text (`hero-number`) only on a hero number.
4. Depth: use `Card` (gradient fill, brighter top edge, 14 px corners, hover lift + spotlight on desktop). Three elevations: `shadow-card`, `shadow-raised`, `shadow-overlay`. No card inside a card. Content max width `max-w-content`, card padding `p-card`, section gaps `gap-section`.
5. Anatomy: `PageHeader` (title, one-line purpose, one primary action), `SectionCard` (title, ? `InfoPopover`, headline, content, footer action), `EmptyState`, `ChartFrame` with `CHART_AXIS` / `CHART_GRID` / `CHART_TOOLTIP`. Lucide icons at `ICON_STROKE`.
6. Every state is designed: empty, loading (shimmer), error, success, hover, pressed, focus-visible, disabled. No dead buttons.
7. Motion: transform and opacity only (SVG stroke draws excepted). `duration-fast` 150 ms, `duration-base` 200 ms, `duration-slow` 400 ms, stagger 50 ms, one `ease-out` curve plus the spring for toasts and pills. Kit in `components/system/motion.tsx`. No looping motion, no animated blur. Off under `prefers-reduced-motion` (CSS rule + `MotionConfig reducedMotion="user"`; Recharts needs `isAnimationActive={!reduced}`).
8. Focus: never remove the global focus ring; never add `outline-none` to an interactive element.
9. Touch: 44 x 44 px under `pointer: coarse`. Design 375 px for thumbs; no horizontal overflow.
10. Copy: the main action is "Log a session". Plain, calm, sentence case, no jargon (glossary in `docs/design-notes.md`).
11. Never: neon or highly saturated gradients, rainbow blobs, glowing neon borders, heavy backdrop-blur glass, emoji chrome, a second accent. Allowed and expected: the atmosphere layer, subtle noise, layered gradient surfaces, soft accent tints, purposeful motion.
12. Do not change `lib/` math or validation. Keep every role, aria label and visible text that tests depend on.
