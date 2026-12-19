# StudySprint AI: Design System (version 2)

Owner of this file: the UI foundation (`app/globals.css`, `app/layout.tsx`, `components/ui`, `components/system`, `components/shell`).
Quality contract: `docs/UI_UX.md`. Where this file and UI_UX.md differ, UI_UX.md wins.
Builder rules in short: `.kiro/steering/studysprint-design.md`. Decisions, token and motion tables, glossary: `docs/design-notes.md`.
Source of the requirements: the owner's redesign brief of 19 Dec 2026, section 1 (design system, atmosphere, motion) and section 2 (coherence).

## 1. Direction

Dark-first, calm, deep. A near-black canvas with soft light in it, layered card surfaces, one cobalt accent, one type family and short, meaningful motion. It should read like one mature product, not a set of cards.

- Dark is the default and the hero look. A polished light theme follows `prefers-color-scheme: light` with the same structure. There is no manual toggle.
- One accent: cobalt. As a soft tint (rings, bars, active pills, selected states) far more often than as a flat fill. The only big flat fill is the one primary button per screen.
- Semantic colours (success, warning, danger) carry meaning only, always with text or an icon.
- Depth is expected: the atmosphere layer (two soft radials and faint noise), gradient-fill cards with a brighter top edge, three elevation levels, a soft top light on the content column. Gradient text only on hero numbers.
- Banned: neon or highly saturated gradients, rainbow blobs, glowing neon borders, heavy backdrop-blur glass, emoji chrome, a second accent, stock heroes, fake data. A flat, depthless screen is also a miss.

## 2. Tokens

All tokens are CSS variables in `app/globals.css`, exposed to Tailwind through `@theme`. The default Tailwind palette is switched off (`--color-*: initial`), so `bg-blue-500` produces nothing. `app/globals.css` is the only file allowed to hold raw colours, durations and font sizes; `npm run check:tokens` fails on any other. JavaScript motion reads `components/system/motion-tokens.ts`, which mirrors the CSS numbers; `tests/components/tokens.test.ts` checks the mirror, the owner's palette and WCAG AA for both themes.

### 2.1 Colour

Utility names are the token name after `bg-`, `text-`, `border-`, `fill-`, `stroke-`, `outline-` or `ring-`.

| Token | Dark | Light | Use |
|---|---|---|---|
| `canvas` | #0B0D10 | #F5F6F8 | Page background, header (90%) |
| `surface` | #11141A | #FFFFFF | Level 1: cards, phone tab bar |
| `surface-2` (`raised`) | #171B22 | #F2F4F7 | Raised card, input fill, secondary button, segmented track |
| `surface-3` | #1C212A | #EBEEF2 | Active nav pill, hovered control, skeleton |
| `surface-4` | #222833 | #E3E7EC | Pressed control, segmented thumb, progress track |
| `surface-overlay` | #171B22 | #FFFFFF | Dialogs, menus, toasts, popovers |
| `surface-muted` | = surface-3 | = surface-3 | Legacy alias. Prefer `surface-3` |
| `line` | white 8% | ink 9% | The hairline: card borders, dividers |
| `line-hover` | white 14% | ink 16% | Overlay borders, secondary button, segmented thumb |
| `line-strong` | #66707D | #7D8592 | Control borders. 3:1 or better |
| `ink` | #E6E8EB | #0E1116 | Headings, body, values |
| `ink-muted` | #B4BBC4 | #3A414B | Secondary text, headlines under titles |
| `ink-subtle` | #8F98A3 | #565E6A | Labels, metadata, placeholders (4.5:1 on every ground) |
| `ink-faint` | #5B636E | #9AA1AB | Disabled parts only |
| `accent` | #8AA8FF | #2752CC | Accent as text and icons: links, active icon, focus ring |
| `accent-solid` / `-hover` / `-pressed` | #4C7DFF / #6890FF / #4677F8 | #2F5FE0 / #3767E8 / #2752CC | Primary button, ring and bar fills |
| `on-accent` | #0B0D10 | #FFFFFF | Label on `accent-solid` (white on #4C7DFF is 3.7:1, under AA) |
| `accent-soft` / `accent-soft-ink` | #16203A / #A9C0FF | #E8EEFD / #1F45B0 | Tints: selected rating, phone nav pill, icon tiles, accent badge |
| `focus-ring` | #8AA8FF | #2752CC | The focus outline (3:1 on every ground) |
| `selection` | #233661 | #D5E0FB | Selected text |
| `overlay` | 72% near-black | 40% ink | Dialog backdrop |

Semantic tones, each as text / soft fill / solid fill / label on solid:

| Tone | Dark | Light | Use |
|---|---|---|---|
| `success` | #34D399 / #0D2019 / #34D399 / #0B0D10 | #0F7A4F / #E4F5EC / #0F7A4F / #FFFFFF | Saved, goal reached |
| `warning` | #F5B93D / #241C0B / #F5B93D / #0B0D10 | #8A5A00 / #FBF1DC / #F5B93D / #1A1405 | Needs a look |
| `danger` | #F26B6B / #2A1315 / #F26B6B / #0B0D10 | #C23B3B / #FBE9E8 / #C23B3B / #FFFFFF | Errors, destructive |
| `info` | #8FB4E6 / #111A27 / #8FB4E6 / #0B0D10 | #3F5F87 / #E8EEF6 / #3F5F87 / #FFFFFF | Neutral notices |

Subject colours, for charts, badges and legends:

| Token | Dark | Light |
|---|---|---|
| `subject-1` | #5EA1FF | #2F74D0 |
| `subject-2` | #2DD4BF | #0F8A7E |
| `subject-3` | #F5B93D | #A86F00 |
| `subject-4` | #F28DA6 | #C2456A |
| `subject-5` | #A3E635 | #4D7C0F |
| `subject-6` | #C79BFF | #8A5CD1 |
| `subject-7` | #FF9F5A | #C25A12 |
| `subject-8` | #8FA3B8 | #5A6B7E |

A subject's colour comes from a stable hash of its normalised name: `subjectColor(name)` in `components/system/subject-color.ts` returns `var(--subject-N)`. Use it for every chart mark, badge dot and legend of that subject so it never changes colour between screens. `chart-1` to `chart-5` are legacy aliases of the first five subject colours; `chart-grid` is the grid and axis line. Every subject colour is 3:1 or better on `canvas`, `surface` and `surface-2`. Colour is never the only channel: label marks directly or give a legend and a text or table alternative.

Surface tokens (used by the utilities below): `card-fill-from` / `card-fill-to` (white 4.5% to 1.5% on dark), `card-spotlight`, `card-hover-border`, `edge-highlight`, `top-light`, `glow-cool` (cobalt 14%), `glow-warm` (amber / rose-gold 6%), `noise-opacity` (2.5%).

### 2.2 Type

Two families, both variable, Latin, SIL OFL, loaded by `next/font/local` from `app/fonts/` (no network):

- **Plus Jakarta Sans** (`font-sans`): all UI and headings. `font-serif` is a legacy alias of the same stack.
- **JetBrains Mono** (`font-mono`, or the `num` utility = mono + tabular): numbers that matter, timers, percentages, totals.

| Utility | Size / line | Use |
|---|---|---|
| `text-xs` | 12 / 16 px | Metadata, hints, captions, tab labels, badges, axis ticks |
| `text-sm` | 14 / 20 px | Controls, labels, card body, table rows, chart headlines |
| `text-base` | 16 / 24 px | Body copy, inputs (16 px stops iOS zoom), section titles |
| `text-lg` | 20 / 28 px | Dialog titles, empty-state titles. `text-xl` is an alias |
| `text-2xl` | 28 / 36 px | Page title (h1), KPI values |
| `text-3xl` | 40 / 48 px | Hero numbers |
| `text-display` | 40 / 40 px, -0.03em | Hero numerals with a tight line (timer digits, today's ring) |

- Headings track -0.02em (set globally on h1 to h4). Weights: 400 body, 500 labels, 600 headings, buttons and values. No 700+.
- `tnum` on every time, date, percentage, goal and count. `hero-number` (gradient ink to accent) only on a page's one hero number.
- `eyebrow`: 12 px, 600, slight positive tracking, `ink-subtle`.

### 2.3 Space, radius, border, elevation, layers

- Spacing: a 4 / 8 scale (Tailwind's 4 px step; layout gaps in multiples of 8). Named steps: `p-card` (20 px phone, 24 px from 640 px) and `gap-section` (32 / 40 px). Content max width `max-w-content` (1200 px).
- Radius: `rounded-xs` 4 (checkbox, chips), `rounded-sm` 6 (menu rows, segmented thumb), `rounded-md` 8 (buttons, inputs), `rounded-lg` 14 (cards, toasts, popovers), `rounded-xl` 16 (dialogs), `rounded-full` (badges, pills, rings). No other radii.
- Border: always 1 px. `border-line` on cards and dividers, `border-line-hover` on overlays, `border-line-strong` on inputs.
- Elevation, three levels, each with the brighter top edge: `shadow-card` (1: cards, buttons), `shadow-raised` (2: raised card, segmented thumb), `shadow-overlay` (3: dialogs, menus, popovers, toasts).
- Layers (use `z-(--z-name)`): atmosphere 0, header 20, nav 30, confetti 40 (below modals), overlay 50, popover 60, toast 70, skip link 80.

### 2.4 Surfaces and atmosphere (utilities in `app/globals.css`, components layer)

- `card-surface` (what `Card` renders): surface plus the white gradient fill, 1 px hairline, `shadow-card`, 14 px corners. On a fine pointer, hover lifts it 2 px, fades in an accent border and a low-opacity spotlight that follows the cursor (`--spot-x` / `--spot-y`, set by one passive, frame-throttled `pointermove` handler in `components/system/atmosphere.tsx`). Add `card-static` (or `Card lift={false}`) for big charts that should not move. Only transform and opacity animate; there is no animated blur.
- `atmosphere`: the fixed, `pointer-events: none` layer rendered once in `app/layout.tsx`: cobalt radial top left, warm radial bottom right, SVG noise as a data URI. It does not drift: the app has a no-infinite-animation rule.
- `top-light`: a soft radial along the top of the content column (and behind empty states).
- `panel-surface`: the dialog panel. Its backdrop layer scales 0.96 to 1 and fades; the content fades and rises 8 px. Controls never scale, so their size measures true.
- `skeleton-shimmer`: still block with a soft band passing over it while loading.
- Surfaces sit in `@layer components`, so a utility a screen passes (`bg-*`, `p-*`) always wins.

### 2.5 Motion

Short, one curve, meaningful, and off under reduced motion. Transform and opacity only; SVG strokes (ring fill, tick, line draw) animate their dash, which is paint-only.

| Token | CSS | JS (`motion-tokens.ts`) | Use |
|---|---|---|---|
| `--duration-fast` / `duration-fast` | 150 ms | `DURATION_FAST` | Hover, press, focus, toggles. Default for every `transition-*` |
| `--duration-base` / `duration-base` | 200 ms | `DURATION_BASE` | Fades, popovers, dialog enter, tick draw |
| `--duration-slow` / `duration-slow` | 400 ms | `DURATION_SLOW` | Entrances: views, rows, bars, toasts |
| `--duration-count` | 800 ms | `DURATION_COUNT` | Count-up numbers, ring and donut sweeps |
| `--stagger` | 50 ms | `STAGGER` | Delay step in a staggered entrance |
| `--ease-out-quint` / `ease-out` | cubic-bezier(0.22, 1, 0.36, 1) | `EASE_OUT` | The one curve |
| `--ease-spring` | linear() sample of a 380 / 30 spring | `SPRING` | Toasts, the sliding nav pill and segmented thumb |

Animation utilities: `animate-fade-in`, `animate-fade-out`, `animate-rise-in` (8 px up plus fade), `animate-dialog-in`, `animate-scale-in` (popovers and menus: fade plus 4 px rise), `animate-toast-in` (spring), `animate-grow-x` (bars, add `origin-left`).

`components/system/motion.tsx`: `MotionProvider` (framer-motion `MotionConfig reducedMotion="user"`, mounted by the shell), `FadeUp` / `Stagger` (CSS, delay = index x `--stagger`), `PageTransition` (CSS, enter only), `CountUp` (true value in the DOM from the first render, counts in place), `AnimatedRing`, `GrowBar`, `ShimmerBlock`, `DrawCheck`, `usePrefersReducedMotion()`.

Recharts animates in JavaScript: pass `isAnimationActive={!usePrefersReducedMotion()}` and an `animationDuration` from `motion-tokens.ts` (`DURATION_SLOW * 1000`), never a typed number.

`prefers-reduced-motion: reduce` cuts every CSS animation and transition to 0.01 ms globally, and framer skips transform and layout animation. Do not opt out of either.

### 2.6 Focus, selection, scrollbars

- Every `:focus-visible` element gets a 2 px `focus-ring` outline with a 2 px offset that settles in (`focus-in`, 150 ms: offset 5 to 2 px, transparent to ring). Never remove it; never add `outline-none` to an interactive element. Controls whose focus lands on an inner part use `focus-within:` or `peer-focus-visible:` with `outline-focus-ring`.
- Selected text uses `selection` with `ink`. Scrollbars are thin, `line-hover` on a transparent track.

## 3. Layout rules

- Content column `max-w-content` (1200 px) beside a 240 px nav rail on desktop. Card padding `p-card`, gaps between sections `gap-section`.
- Fluid first: `min-w-0` on flex and grid children, `flex-wrap` on button rows. Test at 320, 375, 768, 1280 and 1440 px. No horizontal overflow at 375 px.
- Touch targets at least 44 x 44 px under `pointer: coarse`. Buttons are 32 / 36 / 44 px for a mouse and 44 px on touch.
- One `h1` per view, printed by the shell's `PageHeader`. Views start at `h2`.
- No card inside a card. Group inside a card with spacing and a `border-t border-line` divider.

## 4. Anatomy (`components/system`)

| Component | File | Use |
|---|---|---|
| `PageHeader` | `page-header.tsx` | `title` (h1), `purpose` (one line), `action` (the one primary action), `headingRef`. The shell renders it for every view from `views.tsx`. |
| `SectionCard` | `section-card.tsx` | `title`, `headline` (the "so what" line), `info` (text for the ? popover), `infoLabel`, `controls` (right of the title, for example a `SegmentedControl`), `footer` (one action), `headingLevel`, `lift`. A labelled `section` on `Card`. |
| `InfoPopover` | `info-popover.tsx` | The "?" button with how-it-is-calculated text. Disclosure: Escape or a click outside closes it, focus returns to the button. Replaces every "How this works" accordion. |
| `ChartFrame`, `ChartLegend`, `CHART_AXIS`, `CHART_GRID`, `CHART_TOOLTIP` | `chart-frame.tsx` | One chart style: headline above, plot, legend below. Spread the constants on Recharts `XAxis`/`YAxis`, `CartesianGrid` and `Tooltip`. |
| `EmptyState` | `empty-state.tsx` (re-exports `components/ui/empty-state`) | `icon`, `title`, `description`, `action`. Accent-tinted icon tile, no box of its own. |
| Motion kit | `motion.tsx`, `motion-tokens.ts` | See 2.5. |
| `useSoundEnabled()`, `isSoundEnabled()`, `setSoundEnabled()` | `sound-pref.ts` | The mute preference in localStorage key `studysprint_sound_v1` (`"on"` / `"off"`, default on). |
| `subjectColor()`, `subjectColorIndex()` | `subject-color.ts` | Stable subject colour from the normalised name. |
| `ICON_STROKE` (1.75), `ICON_STROKE_ACTIVE` (2.25) | `icons.ts` | Lucide stroke width. One width in every shared part; the active nav icon uses the heavier one. |
| `Atmosphere` | `atmosphere.tsx` | Rendered once by `app/layout.tsx`. |

## 5. Primitives (`components/ui`)

Every primitive designs five states: rest, hover, pressed or selected, focus-visible, disabled (plus invalid for fields).

| Component | File | Props and notes |
|---|---|---|
| `cn(...)` | `cn.ts` | `clsx` plus `tailwind-merge`. |
| `Button` | `button.tsx` | `variant`: `primary` (cobalt fill, one per screen), `secondary`, `ghost`, `danger`. `size`: `sm`, `md`, `lg`. Press scales to 0.97; only transform and opacity transition. `buttonClasses()` styles a link as a button. |
| `IconButton` | `button.tsx` | `aria-label` (required), `icon`, `variant` (no primary), `size`. Sets `title` from the label. |
| `Card` | `card.tsx` | `tone` (`default`, `raised`), `padding` (`none`, `sm`, `md` = `p-card`), `lift` (default true), `as` (`div`, `section`, `article`). Renders `card-surface`. |
| `Field` | `field.tsx` | `label`, `requirement`, `hint`, `error`; wires `id`, `aria-describedby`, `aria-invalid`, `aria-required`. |
| `TextInput`, `NumberInput`, `DateInput` | `input.tsx` | Surface-2 fill, `line-strong` border, accent border and the settling focus ring, one danger ring when invalid. |
| `Select` | `select.tsx` | Radix. Menu fades in with a 4 px rise; the chevron turns on open. |
| `SegmentedControl` | `segmented-control.tsx` | `options`, `value`, `onValueChange`, `aria-label`, `size`. Native radios; the thumb slides (layoutId, spring). For Bars / Donut / Trend and 7D / 14D / 30D / 90D. |
| `SegmentedRating` | `segmented-rating.tsx` | The 1 to 5 confidence rating. Selected step is a soft cobalt tint with an accent edge. |
| `Checkbox` | `checkbox.tsx` | `label`, `checked`, native input props. The tick draws in. |
| `Dialog`, `ConfirmDialog` | `dialog.tsx`, `confirm-dialog.tsx` | Scale + fade on the panel layer, content rises. Focus trap, Escape, focus returns to the opener. |
| `ToastProvider`, `useToast()` | `toast.tsx` | Spring entrance, fade out, swipe right. API unchanged. |
| `Badge`, `ProgressBar`, `AlertCard`, `Skeleton`, `VisuallyHidden` | | `ProgressBar` fills on `scaleX`; `Skeleton` shimmers. |

## 6. App shell (`components/shell`)

- Header (56 px, canvas at 90%): brand mark on an accent-soft tile, the speaker toggle (`IconButton` "Sound effects", `aria-pressed`, persisted), and the one primary button "Log a session" with a plus icon (icon only on phones, the name stays its `aria-label`).
- Phones: a bottom tab bar on `surface`; the active tab has a soft cobalt pill behind its icon that slides between tabs, bolder text and `aria-current="page"`.
- Desktop: a 240 px rail; the active item sits on a `surface-3` pill that slides (layoutId, spring).
- `main` carries the top light, a `PageHeader` (title and purpose from `views.tsx`) and the view inside `PageTransition` (cross-fade + 8 px rise, keyed on the view).
- Hash routing, focus to the new `h1` after a navigation and the skip link are unchanged.

To add a destination: add its id to `ViewId` and a row (`id`, `label`, `title`, `purpose`, `icon`, `component`) to `views`.

## 7. Accessibility rules

- Every control has a visible label or an `aria-label`. Errors sit next to the field, linked by `aria-describedby`.
- Do not rely on colour: tone is also text or an icon; the selected nav item is bolder and has `aria-current`.
- Dialogs trap focus, close on Escape and return focus. Toasts are polite unless danger.
- Text 4.5:1, non-text parts 3:1, both themes. The token test proves the tokens; text on a tinted fill uses a pair the test covers.
- Reduced motion: CSS and framer both stop; content shows at its end state. Sound stays (it is not motion); confetti is skipped.

## 8. Do and do not

Do: tokens only; one primary action per screen; a headline that states the conclusion on every section and chart; the ? popover for "how it is calculated"; subject colours from `subjectColor()`; `num` on numbers that matter.

Do not: raw hex, `rgb()`, `duration-150`, `text-[11px]` or `fontSize={12}` outside `globals.css`; nested cards; a second accent; cobalt as a big section fill; gradient text anywhere but a hero number; looping motion; animated blur or backdrop-filter; motion that ignores reduced motion; emoji chrome; fake metrics.

## 9. Third-party design reference (UI UX Pro Max)

`.kiro/steering/ui-ux-pro-max/` (gitignored, manual) is a second-opinion checklist only. This file and the owner's brief win.
