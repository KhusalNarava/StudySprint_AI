# Design notes (design pass 2)

Why the design system looks and moves the way it does. The rules themselves are in `docs/DESIGN_SYSTEM.md`; this file records decisions, the token and motion tables, the glossary and what changed. Source: the owner's redesign brief of 19 Dec 2026, sections 1 and 2.

## Decisions

| # | Decision | Why |
|---|---|---|
| D1 | Cobalt `#4C7DFF` (hover `#6890FF`) is the fill (`accent-solid`); text and icons use a lighter cobalt `#8AA8FF` (`accent`). | `#4C7DFF` as text is 4.0:1 on `surface-4`, under AA. The fill itself is kept exactly as the owner gave it. |
| D2 | The label on a cobalt fill is the canvas colour `#0B0D10`, not white. | White on `#4C7DFF` is 3.7:1 (fails AA for 14 px text); `#0B0D10` is 5.3:1. Same rule for the success, warning and danger solids on dark. Light theme keeps white labels on a deeper cobalt `#2F5FE0` (5.5:1). |
| D3 | Pressed cobalt is `#4677F8` (a touch darker), not a deep navy. | It must keep 4.5:1 with the dark label. Press feedback also comes from the 0.97 scale. |
| D4 | The owner's "muted" `#8F98A3` is `ink-subtle`; a brighter `ink-muted` `#B4BBC4` sits between it and `ink`. | Screens already use three text steps; keeping the names means no screen breaks. All three pass 4.5:1 on every ground. |
| D5 | Kept every old token name, changed only values. New names added: `raised`, `subject-1..8`, `chart-grid`, surface and atmosphere tokens. | Screens are restyled by other builders; nothing they use disappears. Aliases are listed below. |
| D6 | Light theme subject colours are darker versions of the same hues. | The bright dark-theme colours fall under 3:1 on white. |
| D7 | No 40 s background drift. | It is optional in the brief, and `tests/e2e/responsive-a11y.spec.ts` asserts no infinite animation runs on any screen. A still atmosphere keeps that rule. |
| D8 | Entrances (fade-up, stagger, page transition) are CSS keyframes; framer-motion only for values (count-up, rings), shared-layout pills and the tick. | CSS entrances never leave content stuck at opacity 0 without JavaScript, render on the server, and stop under the one reduced-motion rule. framer `initial={{ opacity: 0 }}` would hide server HTML until hydration. |
| D9 | Page transition is enter-only (cross-fade in + 8 px rise). | An exit would keep two views, two `h1`s and two sets of controls in the page for a moment, which breaks focus handling and tests. |
| D10 | Dialog "scale + fade" runs on the panel's backdrop layer (`panel-surface::before`); the content only fades and rises. | Controls must measure 44 px from the first frame (the e2e target probe runs right after the dialog opens). |
| D11 | The focus ring settles in by animating `outline-offset` and `outline-color` (150 ms). | It is the one non-transform animation besides SVG strokes. Outline is paint-only (no layout), and inputs cannot hold a pseudo-element to scale instead. |
| D12 | Card hover moves the border towards the accent and shows the spotlight with two pseudo-elements whose opacity fades. | Keeps "transform and opacity only" even for the border colour change. |
| D13 | One `pointermove` listener on the document drives every card spotlight (frame-throttled, fine pointer only). | `Card` stays a server-safe component, and touch devices run no handler. |
| D14 | Toast spring is a CSS `linear()` easing sampled from the same spring as framer's `SPRING`. | Radix owns toast mounting; a CSS spring needs no wrapper. |
| D15 | Surfaces live in `@layer components`. | A screen's own `bg-*` or `p-*` always overrides the card defaults, whatever Tailwind's utility order is. |
| D16 | Header keeps the visible label "Log a session" with a plus icon. | Tests and the rubric use that name; the dialog title matches. |
| D17 | The speaker toggle is one `IconButton` named "Sound effects" with `aria-pressed`, persisted in `studysprint_sound_v1` (`on` / `off`, default on). | A stable name for tests and screen readers; the state is in `aria-pressed`. A separate key so old study data loads unchanged. |
| D18 | Type scale 12 / 14 / 16 / 20 / 28 / 40. `text-xl` became an alias of `text-lg` (20) and `text-display` is 40 px with a 1.0 line. | The owner's six steps; old class names keep working. |
| D19 | Fonts come from the `@fontsource-variable` 5.3.1 packages (Latin, normal, wght axis), copied into `app/fonts/` with their OFL licence files. The packages are not dependencies. | No runtime or build-time network fetch; one file per family. |

## Token table (dark / light)

| Group | Tokens |
|---|---|
| Canvas and surfaces | canvas #0B0D10 / #F5F6F8, surface #11141A / #FFFFFF, raised (surface-2) #171B22 / #F2F4F7, surface-3 #1C212A / #EBEEF2, surface-4 #222833 / #E3E7EC, overlay #171B22 / #FFFFFF |
| Lines | line white 8% / ink 9%, line-hover white 14% / ink 16%, line-strong #66707D / #7D8592 |
| Text | ink #E6E8EB / #0E1116, ink-muted #B4BBC4 / #3A414B, ink-subtle #8F98A3 / #565E6A, ink-faint #5B636E / #9AA1AB |
| Accent | accent #8AA8FF / #2752CC, accent-solid #4C7DFF / #2F5FE0, hover #6890FF / #3767E8, pressed #4677F8 / #2752CC, on-accent #0B0D10 / #FFFFFF, accent-soft #16203A / #E8EEFD |
| Semantic | success #34D399 / #0F7A4F, warning #F5B93D / #8A5A00, danger #F26B6B / #C23B3B (each with soft, solid, on-solid) |
| Subjects | #5EA1FF #2DD4BF #F5B93D #F28DA6 #A3E635 #C79BFF #FF9F5A #8FA3B8 (light: #2F74D0 #0F8A7E #A86F00 #C2456A #4D7C0F #8A5CD1 #C25A12 #5A6B7E) |
| Radius | 4, 6, 8 (controls), 14 (cards), 16 (dialogs), 24, full |
| Elevation | shadow-card (1), shadow-raised (2), shadow-overlay (3) |
| Spacing | 4 px step, 8 px layout rhythm, p-card 20 / 24, gap-section 32 / 40, max-w-content 1200 px |
| Type | 12/16, 14/20, 16/24, 20/28, 28/36, 40/48 (display 40/40) |
| Atmosphere | glow-cool cobalt 14% top left, glow-warm amber 6% bottom right, noise 2.5% (light: 12%, 7%, 2%) |

### Backward-compatible aliases (screen builders can drop these later)

| Alias | Same as | Note |
|---|---|---|
| `surface-muted` | `surface-3` | Already legacy before this pass |
| `chart-1` to `chart-5` | `subject-1` to `subject-5` | Prefer `subjectColor(name)` so a subject keeps its colour |
| `font-serif` | `font-sans` | One family |
| `text-xl` | `text-lg` (20 px) | The owner's scale has no 22 px step |
| `text-display` | 40 px, line 1 | Was 56 px; the scale caps at 40 |
| `animate-dialog-in` | `animate-rise-in` at 200 ms | `Dialog` now uses `panel-surface` |

## Motion table

| Animation | Where | Duration token | Curve | Purpose |
|---|---|---|---|---|
| Fade-up, stagger | `FadeUp`, `Stagger`, `animate-rise-in` | slow 400 ms, step 50 ms | ease-out | Content arriving reads top to bottom |
| Page transition | `PageTransition` in the shell | slow 400 ms | ease-out | Says "you moved"; 8 px rise + fade |
| Count-up | `CountUp` | count 800 ms | ease-out | A number that changed after a save |
| Ring fill / donut sweep | `AnimatedRing` | count 800 ms | ease-out | Progress arriving |
| Bar grow | `GrowBar`, `ProgressBar`, `animate-grow-x` | slow 400 ms | ease-out | Size comparison arriving (scaleX) |
| Nav pill, segmented thumb | shell, `SegmentedControl` | spring | SPRING | Shows where the selection went |
| Button hover / press | `Button` | fast 150 ms | ease-out | Press feedback (scale 0.97) |
| Focus ring settle | global `:focus-visible` | fast 150 ms | ease-out | Draws the eye to the focused control |
| Checkbox tick | `Checkbox` | base 200 ms | ease-out | Confirms the tick |
| Draw check | `DrawCheck` | slow 400 ms | ease-out | "Goal complete" moment |
| Dialog | `Dialog` (`panel-surface`) | base 200 ms | ease-out | Scale 0.96 to 1 + fade, content rises |
| Popover / select | `InfoPopover`, `Select` (`animate-scale-in`) | base 200 ms | ease-out | Fade + 4 px rise from its trigger |
| Toast | `ToastProvider` | slow 400 ms | spring (linear()) | A result arriving, without alarm |
| Card hover | `card-surface` | base 200 ms | ease-out | Lift 2 px, accent border, spotlight: "this is a unit" |
| Skeleton shimmer | `Skeleton`, `ShimmerBlock` | 1400 ms loop, while loading only | ease-out | Shows that something is loading |

Under `prefers-reduced-motion: reduce` every row above is cut to its end state (CSS rule) and framer skips transform and layout animation.

## Glossary (plain-language terms, section 2d)

| Old term | Use now |
|---|---|
| Developing / not enough data | Not enough data yet |
| Effort Trap | High effort, low confidence |
| Neglected Risk | Low effort, low confidence |
| Stronghold | Strong |
| High Efficiency | Efficient |
| Confidence trajectory | Confidence trend |
| Group and how it was decided | Why |
| Entries | Sessions |
| How this works (accordion) | the ? popover (`InfoPopover`): "How this is calculated" |

Kept as they are (rubric or official wording): Weekly goal, Last 7 days, Weakest subject, the Log-a-session field labels, the official alert wording, "Log a session".

The screens apply this glossary; design pass 2 only provides the components that carry the words.

### Applied in Analytics (S-A)

The group ids stay in `lib/analytics`; the words live in `components/analytics/labels.ts`.

| Where | Old | New |
|---|---|---|
| Group names (chart, legend, table) | Developing / not enough data | Not enough data yet |
| | Effort Trap | High effort, low confidence |
| | Neglected Risk | Low effort, low confidence |
| | Stronghold | Strong |
| | High Efficiency | Efficient |
| Section title | Confidence trajectory | Confidence trend |
| Table column | Group and how it was decided | Why |
| Table column and History links | Entries, "Show entries for X in History" | History (column), "Show sessions for X in History" |
| Phone list disclosure | Why this group | Why |
| Empty state | No study entries to analyse yet | No sessions to analyse yet |
| Sparse banner | big "Not enough data" box | one small inline hint under the chart |
| Window picker | "Last N days" dropdown | 7D, 14D, 30D, 90D pills (the sentence "Last 30 days: Nov 19, 2026 to Dec 18, 2026" stays under the title) |
| Explanations | "How this works" accordions | the ? popover on every card |

A saved window that is not 7, 14, 30 or 90 (for example 60) gets its own extra pill so the choice is kept.

## What changed in design pass 2 (DP2)

- Fonts: Plus Jakarta Sans and JetBrains Mono bundled locally with licences; Inter removed.
- Tokens: the owner's palette, cobalt accent, semantic colours, eight subject colours, radius scale, three elevations, 4 / 8 spacing with named card and section steps, the 12 to 40 type scale, motion tokens mirrored in TypeScript.
- Atmosphere: fixed background layer (two radials, noise) and a top light on the content column.
- Surfaces: `Card` is the gradient card with a hover lift, accent border and cursor spotlight.
- Motion kit: framer-motion 15.0.3 (with motion-dom 15.0.3 and motion-utils 15.0.0) and `components/system/motion.tsx`.
- Anatomy: `PageHeader`, `SectionCard` + `InfoPopover`, `ChartFrame`, `EmptyState`, `subjectColor`, `ICON_STROKE`.
- Shell: speaker toggle, sliding nav pills, page header with a purpose line, 1200 px content column.
- Primitives: every one in `components/ui` restyled with five states; new `SegmentedControl` and `Checkbox`.

## Phase 3 verification (AI coach backend, 19 Dec 2026)

Checked against Google's current Gemini API documentation on 19 Dec 2026. `ai.google.dev/gemini-api/docs/*` redirects to `aistudio.google.com/docs/*`.

| Id (owner-supplied) | Result | Evidence |
| --- | --- | --- |
| `gemini-4-hydrogen` | Valid, stable. Structured output supported. Thinking levels low, medium, high, xhigh. | https://aistudio.google.com/docs/models/gemini-4-hydrogen and https://aistudio.google.com/docs/thinking |
| `gemini-3.5-flash-lite` | Valid. Thinking levels minimal, low, medium, high. | https://aistudio.google.com/docs/thinking (levels table); https://docs.cloud.google.com/gemini/platform/models/guides/gemini-3-5-flash-lite |
| `gemini-live-1` | Valid (Live Interactions API and `BidiGenerateContent`). Not used by `/api/coach`. | https://aistudio.google.com/docs/models |

No id needed replacing. Model ids are read from `GEMINI_PLAN_MODEL` (default `gemini-4-hydrogen`, `thinking_level: "low"`), `GEMINI_COACH_MODEL` (default `gemini-3.5-flash-lite`, `thinking_level: "minimal"`) and `GEMINI_LIVE_MODEL`. The older names `GEMINI_TEXT_FAST_MODEL` and `GEMINI_TEXT_REASONING_MODEL` (TRD 12) are no longer read.

Request shape used by `lib/ai/gemini.ts` (https://aistudio.google.com/api-reference/interactions-api/create-interaction):
`POST https://generativelanguage.googleapis.com/v1beta/interactions`, header `x-goog-api-key`, body `{ model, input, system_instruction, store: false, generation_config: { thinking_level } }`. The answer text is read from `steps[]` entries of type `model_output`, `content[]` entries of type `text`. The Interactions API is the documented path for Gemini 4; `generateContent` was not used.

Not verified: a live call with a real key (none exists in this repo or on this machine). The `response_format` JSON-schema field exists in the docs but its exact shape was not confirmed, so the route asks for JSON in the prompt and validates every answer with Zod; anything invalid becomes the local fallback. Re-check the model ids and the response shape when the first real key is added.

## Clear all data keys

Clear all data runs `clearAllAppKeys()` (`components/providers/clear-app-keys.ts`), called from the store provider. It removes every key the app owns:

| Key | Storage | What it holds |
| --- | --- | --- |
| `studysprint_state_v1` and `studysprint_state_v1_recovery` | localStorage | Sessions, goals, exam profile, syllabus, and the kept copy of unreadable data |
| `studysprint_timer_v1` | sessionStorage | The running focus timer |
| `studysprint_plan_v1` | localStorage | The saved Coach plan. The Coach screen listens, so the plan disappears at once |
| `studysprint_daily_goal_v1` | localStorage | The daily goal number |
| `studysprint_celebrated_v1` | localStorage | Which days and weeks already had a celebration |
| `studysprint_chart_mode_v1` | localStorage | The chosen chart view |

`studysprint_sound_v1` (speaker on or off) is kept on purpose: it is a device setting, not study data. A new key the app starts to keep must be added to `clearAllAppKeys()` and to this table; `tests/components/clear-all-keys.test.tsx` lists the keys. Clear all data offers no Undo.
