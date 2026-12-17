# StudySprint AI: Design System

Owner of this file: the UI foundation (`app/globals.css`, `components/ui`, `components/shell`).
Quality contract: `docs/UI_UX.md`. Where this file and UI_UX.md differ, UI_UX.md wins.

## 1. Direction

Calm, academic, quiet. A warm neutral paper-like foundation, one deep academic blue accent, serif headings, system sans body. No gradients, glow, glass, blurred shapes or emoji. Colour carries meaning only: the accent marks the active and primary thing, semantic colours mark real states, and both are always paired with text or an icon.

Light and dark follow `prefers-color-scheme`. There is no manual toggle in this phase.

## 2. Tokens

All tokens are CSS variables in `app/globals.css`, exposed to Tailwind through `@theme inline`. The default Tailwind colour palette is switched off (`--color-*: initial`), so a raw colour utility such as `bg-blue-500` produces nothing. Use only the names below. `tests/components/tokens.test.ts` reads this file and checks WCAG contrast for both schemes.

### Colour

| Token (utility suffix) | Light | Dark | Use |
|---|---|---|---|
| `canvas` | #f6f5f2 | #121311 | Page background |
| `surface` | #ffffff | #1b1c1a | Inputs, dialogs, toasts, nav bar |
| `surface-muted` | #eeece8 | #262724 | Hover fill, skeletons, progress track |
| `line` | #d8d5cf | #363733 | Decorative dividers and quiet borders |
| `line-strong` | #7f7c75 | #858279 | Control borders (3:1 or better) |
| `ink` | #1b1a18 | #ecebe6 | Body text |
| `ink-muted` | #55524b | #b5b2aa | Secondary text |
| `ink-subtle` | #66635b | #a09d94 | Placeholders, metadata (still 4.5:1) |
| `accent` | #1d4e89 | #8fb7ee | Links, focus ring, primary fill, active state |
| `accent-hover` | #163e6e | #a9c9f3 | Primary hover |
| `on-accent` | #ffffff | #0c1a2c | Text on `accent` |
| `accent-soft` / `accent-soft-ink` | #e3ecf7 / #153a68 | #1d2b40 / #bcd4f5 | Active nav, accent badge |
| `success` / `success-soft` | #1c6b3b / #e2f2e8 | #6fcf94 / #16291d | Saved, goal reached |
| `warning` / `warning-soft` | #7d5200 / #faefd2 | #e9b949 / #2e2512 | Needs a look |
| `danger` / `danger-soft` | #b0241c / #fae6e3 | #f2a09a / #331c1a | Errors, destructive |
| `danger-solid` / `on-danger` | #b0241c / #ffffff | #c43a30 / #ffffff | Danger button |
| `info` / `info-soft` | #3b4a5e / #e7ebf0 | #b0bccb / #21262c | Neutral notices (slate, so it never looks like the accent) |
| `chart-1` to `chart-5` | #0072b2 #d55e00 #00806a #b5517f #8a6a00 | #56b4e9 #e69f00 #3fc4a0 #e08fb8 #d4cc4a | Chart series |
| `overlay` | 50% ink-black | 65% black | Dialog backdrop |

Why this accent: a desaturated blue reads as "textbook and ink", is not purple or cyan, and gives 7.7:1 on the canvas in light mode and 9.0:1 in dark mode, so it works as text, as a button fill and as a focus ring.

Chart palette: Okabe-Ito based (blue, vermilion, bluish green, reddish purple, olive), which stays distinguishable under the common colour-vision differences. Each is at least 3:1 on `surface`. Charts must still add a second cue (direct labels, markers or dash patterns) and a text or table alternative: colour is never the only channel.

### Type

System fonts only, no network fonts.

- Sans (body, controls): `ui-sans-serif, system-ui, -apple-system, "Segoe UI", Roboto, "Helvetica Neue", Arial, sans-serif`
- Serif (page titles, section headings, brand): `ui-serif, Georgia, "Iowan Old Style", "Times New Roman", serif`
- Mono: `ui-monospace, SFMono-Regular, Menlo, Consolas, monospace`

| Utility | Size / line | Use |
|---|---|---|
| `text-xs` | 13 / 20 px | Metadata, hints, tab labels. Never for an important value |
| `text-sm` | 14 / 21 px | Controls, labels, table and card body |
| `text-base` | 16 / 24 px | Body copy, inputs (16px stops iOS zooming on focus) |
| `text-lg` | 18 / 26 px | Card and empty-state headings |
| `text-xl` | 22 / 28 px | Dialog titles, section headings |
| `text-2xl` | 28 / 34 px | Page title (h1) |
| `text-display` | 48 / 48 px | Timer digits only |

Use the `tnum` utility (`font-variant-numeric: tabular-nums`) on every time, date, percentage, goal, count and countdown so digits do not jump.

### Spacing, radius, border, shadow, motion

- Spacing: Tailwind's 4 px step. Use 1, 2, 3, 4, 6, 8, 12 and 16 (`gap-2`, `p-4`, `py-6` ...). Page gutter is `px-4` on phones and `lg:px-8` on desktop. Stack vertical groups with `gap-*`, not margins on children.
- Radius: `rounded-sm` 4 px (badges, list items), `rounded-md` 8 px (controls), `rounded-lg` 12 px (dialogs, cards, toasts), `rounded-full` (progress, pills). No other radii.
- Border: always 1 px, `border-line` for dividers, `border-line-strong` for controls. A selected or invalid control uses 2 px of accent or danger.
- Shadow: one, `shadow-overlay`, for floating things only (dialog, toast, select list). Cards are flat.
- Motion: colour and width transitions of 150 ms (`transition-colors duration-150`). Nothing loops. `prefers-reduced-motion: reduce` cuts every animation and transition to 0.01 ms globally.
- Focus: one rule in `globals.css` gives every `:focus-visible` element a 2 px accent outline with a 2 px offset. Do not remove it. Do not add `outline-none` to an interactive element.

## 3. Layout rules

- Fluid first: `min-w-0` on flex and grid children, `flex-wrap` on button rows, grid with `minmax(0, 1fr)`. Test at 320, 375, 768, 1280 and 1440 px.
- No horizontal overflow at 375 px. Tables become stacked rows on small screens.
- Touch targets are at least 44 by 44 px (`min-h-11 min-w-11`). `Button size="sm"` is 36 px for a mouse and 44 px on touch screens (`pointer-coarse`).
- One `h1` per view, set by the shell. Views start at `h2`.
- Avoid card-in-card. Group with spacing and a `border-t` divider first, a single surface second.

## 4. Components (`components/ui`)

Import each from its file, for example `import { Button } from "@/components/ui/button"`. Files that use state, context or Radix start with `"use client"`.

| Component | File | Props and notes |
|---|---|---|
| `cn(...)` | `cn.ts` | `clsx` plus `tailwind-merge`. |
| `Button` | `button.tsx` | `variant`: `primary` (default), `secondary`, `ghost`, `danger`. `size`: `sm`, `md` (default), `lg`. Native button props. `type` defaults to `"button"`. `buttonClasses()` styles a link as a button. |
| `IconButton` | `button.tsx` | `aria-label` (required by the type), `icon` (a decorative element), `variant`, `size`. Sets `title` from the label. |
| `Field` | `field.tsx` | `label`, `requirement` (`"required"` or `"optional"`, printed in the label), `hint`, `error`, wraps one control. Wires `id`, `aria-describedby` (hint then error), `aria-invalid`, `aria-required`. `useFieldControl()` gives a custom control the same props. |
| `TextInput` | `input.tsx` | Native input props. |
| `NumberInput` | `input.tsx` | Text input with a numeric keyboard (`inputMode`, default `"numeric"`, use `"decimal"` for hours). The value stays a string so the app owns the validation message. |
| `DateInput` | `input.tsx` | Native `type="date"`, value `YYYY-MM-DD`. |
| `Select` | `select.tsx` | Radix. `options: {value,label}[]` (no empty-string value), `value`, `defaultValue`, `onValueChange`, `placeholder`, `disabled`, `name`. Picks up the `Field` wiring. |
| `SegmentedRating` | `segmented-rating.tsx` | `value: number or null` (null means nothing chosen, there is no default), `onValueChange`, `label` (default "Confidence, 1 low to 5 high"), `error`, `hint`, `required`, `disabled`, `name`. Native radios: Tab enters, arrow keys choose. |
| `Dialog` | `dialog.tsx` | `open`, `onOpenChange`, `title`, `description` (required), `footer`, `showClose`, `onOpenAutoFocus`. Traps focus, closes on Escape, returns focus to whatever opened it, fits `100dvh - 2rem` and scrolls its body. |
| `ConfirmDialog` | `confirm-dialog.tsx` | `open`, `onOpenChange`, `title`, `description` (say exactly what will happen), `confirmLabel`, `cancelLabel`, `onConfirm`, `destructive` (default true). Focus starts on Cancel. |
| `ToastProvider`, `useToast()` | `toast.tsx` | Mount `ToastProvider` once near the root. `useToast().toast({ title, description, tone, duration, action })` returns an id, `dismiss(id)` closes it. `action: { label, onAction, altText }`. `duration` in ms, default 5000. The app uses 8000 for delete with Undo. |
| `Badge` | `badge.tsx` | `variant`: `neutral`, `accent`, `success`, `warning`, `danger`, `info`, `sample` (dashed outline). |
| `ProgressBar` | `progress-bar.tsx` | `value`, `max`, `label`, `valueText` (also `aria-valuetext`), `tone`. `role="progressbar"`. |
| `EmptyState` | `empty-state.tsx` | `icon`, `title`, `description`, `action` (nothing rendered if missing), `headingLevel`. |
| `Skeleton` | `skeleton.tsx` | Still block, `aria-hidden`. Wrap a group in `role="status"` with a `VisuallyHidden` "Loading ...". |
| `VisuallyHidden` | `visually-hidden.tsx` | Screen-reader-only text. |
| `AlertCard` | `alert-card.tsx` | `tone` (`info`, `success`, `warning`, `danger`), `title`, `children` (the reason), `actions` (a React node), `headingLevel`. The tone name is read by screen readers and shown with an icon. |

## 5. App shell (`components/shell`)

- `AppShell` (client): header with the brand and the primary action area, navigation, `main` with the page `h1`. Props: `onAddEntry?: () => void`. The "Add study entry" button exists only when `onAddEntry` is passed.
- Phones: a bottom tab bar with icon and text label, 56 px tall, safe-area aware. Desktop (1024 px and up): a left rail.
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
  actions={<>
    <Button size="sm" onClick={() => openEntryForm({ subject })}>Log a session</Button>
    {planReady ? <Button size="sm" variant="secondary" onClick={openPlan}>Fix in Adaptive Plan</Button> : null}
  </>}>
  Your last Chemistry session was 4 days ago.
</AlertCard>
```

A missing, `null`, `false` or empty `actions` renders no action area at all. Phase 3 adds "Fix in Adaptive Plan" and "Ask Coach" the same way.

## 6. Accessibility rules

- Every control has a visible label or an `aria-label`. Placeholders are never labels.
- Errors sit next to the field, are linked by `aria-describedby`, and set `aria-invalid`. Entered values are kept.
- Icon-only controls use `IconButton` (label required).
- Do not rely on colour: tone is also text or an icon, the selected rating is filled and shows "n of 5", the active nav item is bolder and carries `aria-current="page"`.
- Dialogs: focus trapped, Escape closes, focus returns to the opener, description present.
- Toasts: polite (`background`) unless danger. Always give a way to dismiss. Undo toasts last 8 seconds.
- Headings go in order. One `h1` per view.
- Respect reduced motion and keep text at 4.5:1 and non-text parts at 3:1 in both schemes.

## 7. Do not ship (UI_UX.md section 16)

- Neon purple or blue gradients, glowing borders, blurred colour orbs used as decoration.
- Dark glassmorphism on every surface without an information purpose.
- A big AI marketing hero that pushes the working dashboard below the fold.
- Emoji in navigation, KPI cards or headings.
- Nested cards, and too many borders, shadows and pills.
- Charts without labels, units, legend, tooltip or empty state.
- Fake metrics, or sample data shown as the student's own activity.
- An AI chat with unrelated styling.
- Buttons that do nothing, or controls that pretend to work (also no disabled placeholders).
- Auto-applying AI plans, confidence changes or destructive actions without confirmation.
- Loud success animations, distracting timers, unnecessary motion.
- Mobile layouts that just shrink the desktop ones.
