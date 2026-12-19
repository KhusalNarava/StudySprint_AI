# StudySprint AI: Design System

Owner of this file: the UI foundation (`app/globals.css`, `components/ui`, `components/shell`).
Quality contract: `docs/UI_UX.md`. Where this file and UI_UX.md differ, UI_UX.md wins.
Builder rules in short: `.kiro/steering/studysprint-design.md`.
Reference look: the owner's DESIGN.md (a near-black product canvas with one lavender accent). StudySprint follows its system, not its brand: no other product's name, logo, copy or assets.

## 1. Direction

Dark-first, product-first, quiet. A near-black canvas, a four-step surface ladder for depth, 1 px hairlines, one lavender accent and tight type. The interface is dense where it holds data and calm everywhere else. Depth comes from the surface ladder and hairlines; shadows are faint and only lift floating things.

- Dark is the default and the hero look. A polished light theme follows `prefers-color-scheme: light` (projectors, bright rooms, accessibility). There is no manual toggle.
- The accent marks the primary action, the active place, links, focus and the first chart series. Nothing else. Never as a section background or card fill.
- Status colours mark real states only, and always come with text or an icon.
- Depth is allowed: soft ambient background gradients (low opacity, at most two hues from the theme tokens), a subtle noise texture, layered surfaces with gradient fills, soft accent tints on charts and rings, and rich, purposeful motion. No neon or highly saturated gradients, rainbow blobs, glowing neon borders, heavy backdrop-blur glass or emoji. No second accent.

## 2. Tokens

All tokens are CSS variables in `app/globals.css`, exposed to Tailwind through `@theme`. The default Tailwind colour palette is switched off (`--color-*: initial`), so `bg-blue-500` produces nothing. `app/globals.css` is the only file allowed to hold raw colours, durations and font sizes; `npm run check:tokens` fails on any other. `tests/components/tokens.test.ts` reads the file and checks WCAG AA contrast for both themes.

### 2.1 Colour

Utility names are the token name after `bg-`, `text-`, `border-`, `fill-`, `stroke-`, `outline-` or `ring-`.

| Token | Dark | Light | Use |
|---|---|---|---|
| `canvas` | #010102 | #f7f7f8 | Page background, header, desktop nav rail |
| `surface` | #0f1011 | #ffffff | Level 1: cards, panels, phone tab bar |
| `surface-2` | #141516 | #f3f3f5 | Level 2: featured card, input fill, secondary button, hovered row |
| `surface-3` | #18191a | #ececef | Level 3: active nav item, hovered control, skeleton |
| `surface-4` | #1e1f21 | #e5e5e9 | Level 4: pressed control, highlighted menu item, progress track |
| `surface-overlay` | #18191a | #ffffff | Dialogs, menus, toasts |
| `surface-muted` | = surface-3 | = surface-3 | Legacy name. Prefer `surface-3` in new code |
| `line` | #23252a | #e4e4e8 | Hairline: card borders, dividers |
| `line-hover` | #34343a | #d4d4da | Lifted or hovered card, overlay border, secondary button |
| `line-strong` | #6b6f78 | #80848d | Control borders (inputs, rating). 3:1 or better |
| `ink` | #f7f8f8 | #0f1011 | Headings, body, values |
| `ink-muted` | #d0d6e0 | #3c4149 | Secondary text |
| `ink-subtle` | #8a8f98 | #5c6068 | Labels, metadata, placeholders (still 4.5:1 on every ground) |
| `ink-faint` | #62666d | #9a9ea6 | Disabled parts only. Never text a student must read |
| `accent` | #9ba3ff | #4f59c4 | Accent as text: links, active icon, select check |
| `accent-solid` / `-hover` / `-pressed` | #5763d0 / #5e6ad2 / #4f59c4 | #5763d0 / #4f59c4 / #4650b5 | Primary button, brand mark, progress fill |
| `on-accent` | #ffffff | #ffffff | Text on `accent-solid` |
| `accent-soft` / `accent-soft-ink` | #1b1d36 / #c4c9ff | #ecedfb / #3a43a8 | Accent badge |
| `focus-ring` | #9ba3ff | #4f59c4 | The focus outline (3:1 on every ground) |
| `selection` | #2b2f5c | #d9dcfa | Selected text background |
| `overlay` | 72% black | 40% ink | Dialog backdrop |

Status, each as text / soft fill / solid fill / text on solid:

| Tone | Dark | Light | Use |
|---|---|---|---|
| `success` | #4ec27a / #0c1c12 / #1a7f3c / #ffffff | #177337 / #e6f4ea / #177337 / #ffffff | Saved, goal reached |
| `warning` | #e5b453 / #1d1910 / #e5b453 / #1a1405 | #8a5a00 / #fbf1dc / #e5b453 / #1a1405 | Needs a look |
| `danger` | #f0817c / #221213 / #c0362c / #ffffff | #c0362c / #fbe9e7 / #c0362c / #ffffff | Errors, destructive |
| `info` | #8fb4e6 / #0f1622 / #3f5f87 / #ffffff | #3f5f87 / #e8eef6 / #3f5f87 / #ffffff | Neutral notices |

Utilities: `text-danger`, `bg-danger-soft`, `bg-danger-solid text-on-danger`, and so on.

Chart series, always in this order:

| Token | Dark | Light | Hue |
|---|---|---|---|
| `chart-1` | #8b93ff | #5e6ad2 | Lavender (the accent family) |
| `chart-2` | #3fb8a9 | #0f7d72 | Teal |
| `chart-3` | #e0a13a | #9a6200 | Amber |
| `chart-4` | #e57b8f | #b8425a | Rose |
| `chart-5` | #5aa9e6 | #1f6fae | Sky |

Each is at least 3:1 on `surface` and `surface-2`. Charts still add a second cue (direct labels, markers or dash patterns) and a text or table alternative: colour is never the only channel. In SVG use `fill="var(--chart-1)"`, `stroke="var(--line)"`, `fill="var(--ink-subtle)"`.

### 2.2 Type

One family: **Inter** (variable, Latin, SIL OFL), loaded by `next/font/local` from `app/fonts/` in `app/layout.tsx`. Nothing is fetched from a font service. `font-sans` is Inter; `font-serif` is a legacy alias of the same stack (remove it as screens are restyled). Mono is the system monospace. Inter's `cv05` and `cv08` (straight-sided l and 1) are on globally.

| Utility | Size / line / tracking | Use |
|---|---|---|
| `text-xs` | 13 / 20 px / 0 | Metadata, hints, captions, tab labels, badges. Never an important value |
| `text-sm` | 14 / 21 px / -0.003em | Controls, labels, card body, table rows |
| `text-base` | 16 / 24 px / -0.006em | Body copy, inputs (16 px stops iOS zoom on focus) |
| `text-lg` | 18 / 26 px / -0.011em | Card and section titles, dialog titles |
| `text-xl` | 22 / 28 px / -0.018em | Large card titles, key numbers |
| `text-2xl` | 28 / 34 px / -0.021em | Page title (h1), KPI values |
| `text-3xl` | 40 / 46 px / -0.025em | Hero numbers (goal percentage) |
| `text-display` | 56 / 56 px / -0.032em | Timer digits only |

- Weights: 400 body, 500 labels and buttons, 600 headings and values. No 700+.
- `eyebrow` utility: 13 px, 500, slight positive tracking, `ink-subtle`. For a small label above a section or value.
- `tnum` utility (`font-variant-numeric: tabular-nums`) on every time, date, percentage, goal, count and countdown. `Badge` and `SegmentedRating` already apply it.

### 2.3 Space, radius, border, shadow, layers

- Spacing: Tailwind's 4 px step. The owner's scale maps to steps: xxs `1` (4), xs `2` (8), sm `3` (12), md `4` (16), lg `6` (24), xl `8` (32), xxl `12` (48), section `24` (96). Card padding is `p-4` on phones and `sm:p-6` above. Stack groups with `gap-*`, not margins on children.
- Radius: `rounded-xs` 4 (chips), `rounded-sm` 6 (tags, menu rows), `rounded-md` 8 (buttons, inputs), `rounded-lg` 12 (cards, toasts, alerts), `rounded-xl` 16 (dialogs, large panels), `rounded-full` (badges, progress, avatars). No other radii. Buttons are never pills.
- Border: always 1 px. `border-line` on cards and dividers, `border-line-hover` on lifted or overlay things, `border-line-strong` on inputs. Invalid fields add a 1 px `ring-danger`.
- Shadow: `shadow-card` (faint top edge highlight plus a 1 px drop) on cards and buttons, `shadow-raised` on a hovered card, `shadow-overlay` on dialogs, menus and toasts. On dark the edge highlight does the work; on light the drop does.
- Layers (use `z-(--z-name)`): `--z-header` 20, `--z-nav` 30, `--z-overlay` 50 (dialog and backdrop), `--z-popover` 60 (select menus), `--z-toast` 70, `--z-skip` 80.

### 2.4 Motion

Motion explains a change of state. It never loops and never decorates.

| Token | Value | Use |
|---|---|---|
| `--duration-fast` / `duration-fast` | 120 ms | Hover, press, colour, border. The default for every `transition-*` utility |
| `--duration-base` / `duration-base` | 200 ms | Enter of dialogs and menus, fades, the active tab bar. Dialogs and menus have no exit animation, so focus returns at once |
| `--duration-slow` / `duration-slow` | 320 ms | Content that arrives: a view, a toast, a chart drawing in, a progress or goal ring filling |
| `ease-out` | cubic-bezier(0.22, 1, 0.36, 1) | The one curve. Every transition and animation uses it |

Animation utilities (all use the tokens above): `animate-fade-in`, `animate-fade-out`, `animate-rise-in` (6 px up plus fade, for views, cards and alerts), `animate-dialog-in` (6 px up plus fade at 200 ms, dialogs), `animate-scale-in` (97% to 100%, select menus), `animate-toast-in` (12 px up plus fade), `animate-grow-x` (bars filling from the left; add `origin-left`).

Recharts animates in JavaScript, so the reduced-motion CSS rule below does NOT stop it. Every chart passes `isAnimationActive={!reducedMotion}` (read `matchMedia("(prefers-reduced-motion: reduce)")`), and its duration comes from the token, read once from CSS (`getComputedStyle(document.documentElement).getPropertyValue("--duration-slow")`). Never type `animationDuration={800}`.

`prefers-reduced-motion: reduce` cuts every animation and transition to 0.01 ms and removes delays, globally, so content shows at its end state at once. Do not opt out of it.

### 2.5 Focus, selection, scrollbars

- One rule in `globals.css` gives every `:focus-visible` element a 2 px `focus-ring` outline with a 2 px offset. Do not remove it, and do not add `outline-none` to an interactive element. Controls whose focus lands on an inner part (date fields, radios) use `focus-within:outline-focus-ring` or `peer-focus-visible:outline-focus-ring`.
- Selected text uses `selection` with `ink`.
- Scrollbars are thin, `line-hover` on a transparent track, `line-strong` on hover.

## 3. Layout rules

- Fluid first: `min-w-0` on flex and grid children, `flex-wrap` on button rows, grid with `minmax(0, 1fr)`. Test at 320, 375, 768, 1280 and 1440 px.
- The content column is `max-w-6xl` (1152 px) beside a 240 px nav rail on desktop. Use the width: two- and three-column card grids from `lg:`, one column on phones. Do not center a single narrow column on a wide screen.
- No horizontal overflow at 375 px. Tables become stacked rows on small screens.
- Touch targets are at least 44 by 44 px on touch screens. Buttons are 32 (sm), 36 (md) and 44 (lg) px for a mouse and always 44 px under `pointer: coarse`. Inputs are 40 px for a mouse and 44 px on touch.
- One `h1` per view, set by the shell. Views start at `h2`.
- Avoid card-in-card. Group with spacing and a `border-t border-line` divider first, a single surface second.

## 4. Components (`components/ui`)

Import each from its file, for example `import { Button } from "@/components/ui/button"`. Files that use state, context or Radix start with `"use client"`.

| Component | File | Props and notes |
|---|---|---|
| `cn(...)` | `cn.ts` | `clsx` plus `tailwind-merge`. |
| `Button` | `button.tsx` | `variant`: `primary` (accent-solid, one per view), `secondary` (surface-2 with hairline), `ghost` (text only, hover fill), `danger` (danger-solid). `size`: `sm`, `md` (default), `lg`. Hover lifts one surface step, press darkens and scales to 98%. `type` defaults to `"button"`. `buttonClasses()` styles a link as a button. |
| `IconButton` | `button.tsx` | `aria-label` (required by the type), `icon` (a decorative element), `variant` (no primary), `size`. Sets `title` from the label. |
| `Card` | `card.tsx` | `tone`: `default` (surface, hairline) or `raised` (surface-2, line-hover). `padding`: `none`, `sm`, `md` (default). Native div props. |
| `Field` | `field.tsx` | `label`, `requirement` (`"required"` or `"optional"`, printed in the label), `hint`, `error`, wraps one control. Wires `id`, `aria-describedby` (hint then error), `aria-invalid`, `aria-required`. `useFieldControl()` gives a custom control the same props. |
| `TextInput` | `input.tsx` | Native input props. Surface-2 fill, `line-strong` border, accent border on focus, danger border and ring when invalid. |
| `NumberInput` | `input.tsx` | Text input with a numeric keyboard (`inputMode`, default `"numeric"`, use `"decimal"` for hours). The value stays a string so the app owns the validation message. |
| `DateInput` | `input.tsx` | Native `type="date"`, value `YYYY-MM-DD`. |
| `Select` | `select.tsx` | Radix. `options: {value,label}[]` (no empty-string value), `value`, `defaultValue`, `onValueChange`, `placeholder`, `disabled`, `name`. Menu on `surface-overlay`, scales in. Picks up the `Field` wiring. |
| `SegmentedRating` | `segmented-rating.tsx` | `value: number or null` (null means nothing chosen, there is no default), `onValueChange`, `label` (default "Confidence, 1 low to 5 high"), `error`, `hint`, `required`, `disabled`, `name`. Native radios: Tab enters, arrow keys choose. The chosen step fills with `accent-solid`. |
| `Dialog` | `dialog.tsx` | `open`, `onOpenChange`, `title`, `description` (required), `footer`, `showClose`, `onOpenAutoFocus`, `role`. Rises in on `surface-overlay`; closes at once. Traps focus, closes on Escape, returns focus to whatever opened it, fits `100dvh - 2rem` and scrolls its body. |
| `ConfirmDialog` | `confirm-dialog.tsx` | `open`, `onOpenChange`, `title`, `description` (say exactly what will happen), `confirmLabel`, `cancelLabel`, `onConfirm`, `destructive` (default true). Role `alertdialog`. Focus starts on Cancel. |
| `ToastProvider`, `useToast()` | `toast.tsx` | Mount `ToastProvider` once near the root. `useToast().toast({ title, description, tone, duration, action })` returns an id, `dismiss(id)` closes it, `dismissAll()` closes all. `action: { label, onAction, altText }`. `duration` in ms, default 5000; the app uses 8000 for delete with Undo. Rises in, fades out, swipe right to dismiss. |
| `Badge` | `badge.tsx` | `variant`: `neutral`, `accent`, `success`, `warning`, `danger`, `info`, `sample` (dashed outline). Pill, 13 px, tabular numbers. |
| `ProgressBar` | `progress-bar.tsx` | `value`, `max`, `label`, `valueText` (also `aria-valuetext`), `tone` (`accent` or `success`). 6 px track on `surface-4`, fills from the left. `role="progressbar"`. |
| `EmptyState` | `empty-state.tsx` | `icon`, `title`, `description`, `action` (nothing rendered if missing), `headingLevel`. Dashed hairline box, icon in a small raised tile. |
| `Skeleton` | `skeleton.tsx` | Still block on `surface-3`, `aria-hidden`. Wrap a group in `role="status"` with a `VisuallyHidden` "Loading ...". |
| `VisuallyHidden` | `visually-hidden.tsx` | Screen-reader-only text. |
| `AlertCard` | `alert-card.tsx` | `tone` (`info`, `success`, `warning`, `danger`), `title`, `children` (the reason), `actions` (a React node), `headingLevel`. Soft tone fill, tone icon, rises in. The tone name is read by screen readers. |

Not built (no screen needs them yet): tabs, tooltip. Icon buttons show their label as a native tooltip through `title`. If a screen needs a segmented switch, build it from native radios the way `SegmentedRating` does, selected = `bg-surface-3 text-ink`.

## 5. App shell (`components/shell`)

- `AppShell` (client): a 56 px header on `canvas` with the brand mark (accent-solid tile) and the primary action, navigation, and `main` with the page `h1`. Props: `onAddEntry?: () => void`. The "Log a session" button exists only when `onAddEntry` is passed; on phones it shows its icon and keeps the name as its `aria-label`.
- Phones: a bottom tab bar on `surface` with icon and text label, 56 px tall, safe-area aware. The active tab has `ink` text, semibold, an accent icon and a short accent bar on its top edge, plus `aria-current="page"`.
- Desktop (1024 px and up): a 240 px rail on `canvas` with a hairline on its right. Items are 36 px rows; the active one sits on `surface-3` with an accent icon.
- Each view eases in with `animate-rise-in` when it opens.
- The active view lives in the URL hash (`#workspace`, `#history`, `#analytics`, `#timer`). A refresh, the back button and a pasted link all restore it. An unknown or odd hash (`#nope`, `#__proto__`) shows the workspace. The skip link focuses `main` without touching the hash.
- After a view change the new `h1` receives focus.
- Destinations in this phase: Workspace, History, Analytics, Focus Timer. Plan, Coach and Voice are not in the navigation until those screens exist.

### Adding a view (later items)

1. If it is a new destination, add its id to `ViewId` in `components/shell/views.tsx` and a row to the `views` array (`id`, `label`, `title`, `icon`, `component`). The nav, hash handling and heading come from that row.
2. To fill an existing destination, replace its `component` with your screen. The component receives `ViewProps` (`onAddEntry`). Keep the `h1` out of it: the shell prints it. Start your sections at `h2`.
3. Do not add a nav item for a screen that does not render real content yet.

### Adding an alert action

`AlertCard` takes `actions` as a node. Render it only with real, working controls:

```tsx
<AlertCard tone="warning" title="Chemistry: no sessions in 4 days"
  actions={<Button size="sm" onClick={() => openEntryForm({ subject })}>Log a session</Button>}>
  Your last Chemistry session was 4 days ago.
</AlertCard>
```

A missing, `null`, `false` or empty `actions` renders no action area at all.

## 6. Every state is designed

Each screen and component shows, on purpose: empty (`EmptyState` with the next step), loading (`Skeleton` group with a status text), error (field errors under the field, `danger` toast for a failed save), success (a `success` toast or badge, no confetti), hover, pressed, focus-visible and disabled (`opacity-50`, `cursor-not-allowed`, never a dead placeholder button).

## 7. Accessibility rules

- Every control has a visible label or an `aria-label`. Placeholders are never labels.
- Errors sit next to the field, are linked by `aria-describedby`, and set `aria-invalid`. Entered values are kept.
- Icon-only controls use `IconButton` (label required).
- Do not rely on colour: tone is also text or an icon, the selected rating is filled and shows "n of 5", the active nav item is bolder, carries an accent bar or fill and `aria-current="page"`.
- Dialogs: focus trapped, Escape closes, focus returns to the opener, description present.
- Toasts: polite (`background`) unless danger. Always give a way to dismiss. Undo toasts last 8 seconds.
- Headings go in order. One `h1` per view.
- Text 4.5:1, non-text parts (control borders, focus ring, chart marks) 3:1, in both themes. The token test proves it for the tokens; text on a tinted fill must use a pair the test covers.

## 8. Do and do not

Do:
- Use tokens only. Lift with the surface ladder; one step per level of nesting.
- Keep one primary button per view. Everything else is secondary or ghost.
- Use the width on desktop: cards in a grid, the key number large (`text-2xl` or `text-3xl`, `tnum`), its label small (`eyebrow`).
- Call the main action "Log a session" everywhere (button, dialog, empty states).
- Animate a change the student caused or a result arriving, with the tokens.

Do not ship (UI_UX.md section 16):
- Neon or highly saturated gradients, rainbow or multi-hue blobs, glowing neon borders, heavy backdrop-blur glassmorphism. (Soft ambient gradients, noise, layered surfaces and purposeful motion are allowed: owner rule, 19 Dec 2026.)
- A big marketing hero that pushes the working dashboard below the fold.
- Emoji in navigation, KPI cards, headings or buttons.
- Lavender as a solid card or section fill, or a second accent colour. A soft accent tint is allowed.
- Nested cards, and too many borders, shadows and pills.
- Raw hex, `rgb()`, `duration-150`, `text-[11px]` or `fontSize={12}` outside `globals.css`.
- Charts without labels, units, legend, tooltip or empty state.
- Fake metrics, or sample data shown as the student's own activity.
- Buttons that do nothing, or disabled placeholders.
- Auto-applying AI plans, confidence changes or destructive actions without confirmation.
- Loud success animations, looping motion, or motion that ignores reduced motion.
- Mobile layouts that just shrink the desktop ones.

## 9. Third-party design reference (UI UX Pro Max)

`uipro-cli` 2.2.3 is installed globally on the build PC, and `uipro init --ai kiro --offline` put its reference skill in `.kiro/steering/ui-ux-pro-max/` (gitignored, `inclusion: manual`, never bundled, not a dependency of the app). Its search script needs Python 3. Use its checklists as a second opinion only. Its palette and font picks (for example Plus Jakarta Sans from Google Fonts, green CTAs, glow effects) do not apply: this file and the owner's DESIGN.md win.
