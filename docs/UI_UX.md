# StudySprint AI — UI/UX Design Constitution

**Document version:** 1.0  
**Created:** 18 December 2026  
**Product release:** v1 — Hackathon build  
**Status:** Design direction and quality standards  
**Companion documents:** `StudySprint_AI_PRD_v1.0.md`, `StudySprint_AI_TRD_v1.0.md`, `StudySprint_AI_SPEC_v1.0.md`

---

## 1. Purpose

This document defines how StudySprint AI should feel, behave, communicate, and adapt across desktop and mobile. It sets a professional quality bar without prescribing one exact layout, colour palette, font, or page wireframe.

The design system should be chosen by the product designer or coding agent. The non-negotiable requirement is that the result feels like a deliberately designed academic productivity product—not a generic AI-generated dashboard.

## 2. Product Experience Principles

### 2.1 Workspace before marketing

The app should open directly into a useful study workspace. Do not place a large hero section, onboarding carousel, or promotional pitch between the student and the first study action.

Within the first few seconds, a returning or first-time user should understand:

- How to log a study session.
- How much they have studied recently.
- Which subject or task deserves attention.
- Where to find the adaptive plan and coach.

Exam profile setup must remain optional and accessible without blocking the tracker.

### 2.2 Calm, focused, academically credible

The product should create a sense of clarity and control. Its visual language should support concentration, not compete for attention.

A restrained palette, strong typography, deliberate spacing, and a consistent icon system are preferred. The designer may choose a light, dark, or adaptive theme, but contrast and information hierarchy must remain excellent.

### 2.3 Make data understandable

Every metric should answer a question. Do not show numbers solely because they look impressive.

- Label units: minutes, hours, sessions, confidence out of five, days remaining.
- Make date windows explicit: “Last 7 days” or “Last 30 days”.
- Explain what a metric means when it could be misunderstood.
- Distinguish observed user inputs from estimates and AI recommendations.
- Provide a clear next action when an insight identifies a problem.

### 2.4 Recovery over guilt

The app should not shame students for missed days. Use language that helps them restart and make a realistic plan.

Prefer “Your plan needs adjusting” or “Build a recovery plan” over punitive language such as “You failed” or aggressive red overdue counters. Warnings should communicate urgency without making the product emotionally hostile.

### 2.5 AI is a native part of the product

The text coach, adaptive plan, and voice tutor should use the same typography, controls, spacing, and interaction patterns as the rest of StudySprint. Avoid embedding a generic third-party chatbot panel that feels disconnected from the product.

AI-generated content must be visibly identifiable as a recommendation. The interface should preserve user control over applying a new plan or changing a confidence record.

---

## 3. Visual Design Direction

The designer or coding agent has freedom to define the visual system. The following are quality requirements, not a prescribed theme.

### 3.1 Typography

- Establish a clear, limited type scale for page titles, section headings, body copy, labels, and metadata.
- Use readable body sizes on mobile; avoid tiny labels for important values.
- Use tabular numerals for time, dates, percentages, goals, and countdowns.
- Keep line lengths comfortable for explanations and insight cards.
- Use weight and spacing to create hierarchy rather than making everything bold.

### 3.2 Colour

- Choose a cohesive palette with a neutral foundation and one deliberate primary accent.
- Reserve semantic colours for actual states: success, warning, error, and informational status.
- Do not rely on colour alone to communicate meaning; pair colour with text, icons, or labels.
- Ensure charts remain distinguishable for users with colour-vision differences.
- Check contrast for text, controls, chart labels, disabled states, and focus indicators.

### 3.3 Surfaces and borders

- Use spacing, alignment, and restrained separators to organize information.
- Use elevation only when it improves grouping or hierarchy.
- Avoid nested card-inside-card patterns and excessive rounded containers.
- Use consistent radii and border weights.
- Do not make every data point or label look like a separate card.

### 3.4 Iconography and illustration

- Use one consistent vector icon family such as Lucide.
- Keep icon size and stroke weight consistent within a control group.
- Do not use emoji as navigation icons, KPI labels, or section headers.
- Use illustrations only when they help explain an empty state or concept; avoid decorative filler.

### 3.5 Motion

- Use motion to communicate state changes, not as decoration.
- Keep common transitions subtle and fast, usually around 150–200ms.
- Respect reduced-motion preferences.
- Avoid constant pulsing, looping decoration and distracting chart animations. Rich, purposeful motion is encouraged: enter and exit, ring and chart fills, hover and press feedback. Animate only transform and opacity. A slow ambient background drift is allowed if it uses transform or opacity only and stops under reduced motion.

---

## 4. Information Architecture

The app should make the following destinations easy to reach. The implementation may choose a sidebar, top navigation, tab bar, or another coherent pattern.

1. **Study Workspace / Dashboard** — weekly progress, alerts, primary log action, and quick access to the active plan.
2. **History** — saved sessions, filters, search, edit, and delete.
3. **Analytics & Insights** — effort/confidence matrix, revision freshness, confidence trajectory, and deterministic insights.
4. **Adaptive Plan** — exam profile, generated schedule, task completion, and weekly rebalancing.
5. **AI Coach** — contextual text conversation and diagnostic mini-quizzes.
6. **Live Voice Coach** — live spoken tutoring and Feynman Mastery Audit.
7. **Focus Timer** — presets/custom duration and study-log handoff.

Exam countdown and weekly goal controls may be integrated where they are most useful. Do not create extra navigation destinations merely to display one small metric.

### 4.1 Navigation quality

- Keep the core study workspace one action away from all major sections.
- Ensure active navigation state is obvious.
- On mobile, avoid cramped desktop navigation scaled down to phone size.
- Use labels for high-priority destinations; do not rely on unfamiliar icons alone.
- Preserve context when moving between a study record, audit, and coach.

---

## 5. Workspace and Dashboard UX

The dashboard should prioritize the student's immediate study decisions.

### 5.1 Visual hierarchy

Prioritize, in an order appropriate to the chosen layout:

- Primary action: add/log a study session.
- Weekly studied time and goal progress.
- Important smart alerts.
- Weakest or neglected subject.
- Current plan / next recommended task.
- Subject distribution and secondary metrics.

Avoid giving every metric equal visual weight. The student should be able to identify the most important next action quickly.

### 5.2 Study-entry form

- Keep required fields clearly labelled.
- Use sensible defaults: today's local date and a useful confidence selection behaviour that does not accidentally submit a value.
- Subject input should suggest existing subjects while allowing a new subject.
- Topic is optional and must not block ordinary logging.
- Present validation errors beside the relevant field.
- Preserve entered values when validation fails.
- Provide clear saved feedback after a successful entry.
- Ensure the form is usable with a keyboard and on a narrow screen.

### 5.3 Smart alerts

- Show only alerts that are currently supported by stored data.
- Explain the reason in direct language.
- Provide a meaningful next action (log a session, open a plan, review a subject).
- Do not leave stale alerts visible after an entry or goal change.
- Use warning styling sparingly; not every recommendation is an emergency.

### 5.4 Empty dashboard

An empty dashboard should feel intentional, not broken. Explain that the student can log their first session or load fictional sample data to explore the product. Do not display fabricated totals or blank chart axes as if records exist.

---

## 6. History UX

- Use newest-first ordering by session date, then creation time.
- Make subject, topic, date, duration, and confidence easy to scan.
- Provide visible edit and delete actions without accidental activation.
- Use a confirmation step for destructive deletion; where practical, offer undo.
- Filters should show their active state and the number of matching records.
- Keep the Reset Filters action discoverable.
- Make the no-results state distinct from the no-records-ever state.
- On mobile, use a readable stacked row/card or another suitable pattern instead of forcing a wide table that clips content.

---

## 7. Analytics & Insights UX

Analytics should feel like an analysis workspace, not a decorative chart gallery.

### 7.1 Analytics overview

- State the reporting window near the top of the page.
- Make the selected time window visible and understandable.
- Use a compact summary before detailed visualizations.
- Give each chart a clear title, units, legend, and concise explanation.
- Keep chart labels readable at 375px.
- Provide touch-friendly data tooltips or an equivalent accessible detail view.

### 7.2 Effort vs. Confidence Matrix

- Label both axes and the units/scale.
- Name the quadrants: Effort Trap, Neglected Risk, Stronghold, and High Efficiency.
- Explain how “high” and “low” are determined in the current data window.
- Provide a neutral state for subjects with insufficient data or middle-range confidence.
- Allow a student to select a subject and navigate to its history or plan.
- Avoid implying that time spent alone proves effort quality or mastery.

### 7.3 Revision Freshness

- Label the metric as an estimate.
- Show the last-studied date and confidence input used to calculate it.
- Provide a revision action.
- Do not call it a measured retention score or scientifically precise memory prediction.
- Use a consistent visual scale and explain what a lower value means.

### 7.4 Confidence trajectory

- Show trend direction and numeric delta only when there is enough historical data.
- Use “Building baseline” or “Not enough sessions yet” when the sample is too small.
- Distinguish self-reported confidence from verified confidence when relevant.
- Avoid dramatic red/green treatment for small changes.

### 7.5 Insight cards

Every insight card should communicate:

1. What the app noticed.
2. Which data supports the observation.
3. Why it could matter.
4. What the student can do next.

Do not present a generic motivational quote as an insight. Keep copy specific, concise, and traceable to the student's data.

---

## 8. Adaptive Plan UX

### 8.1 Exam profile

- Make it optional and easy to edit later.
- Avoid a long blocking onboarding form.
- Clearly label optional fields and explain why each is useful.
- Preserve the target outcome and its unit as entered by the student.
- If no exam date is known, allow plan generation using daily availability and study history without inventing a countdown.

### 8.2 Plan display

Each task should make the following clear:

- Date/day.
- Subject and topic.
- Recommended duration.
- Learning method.
- Why it was selected.
- Optional YouTube search resource.
- Completion state.

The student should be able to mark tasks complete, skipped, or still planned. Keep the plan editable and avoid presenting AI schedules as guaranteed optimal.

### 8.3 Plan generation and loading states

- Explain what context is being used when generating a plan.
- Show a calm progress state; do not freeze the whole app.
- Prevent duplicate requests from repeated clicks.
- Preserve the current plan while a replacement is being generated.
- Display a short summary of what changed after generation.
- Require the student to apply the new plan before it replaces the active plan.
- Make fallback/local plan generation visibly identifiable without alarming the user.

### 8.4 Week Rebalancer

Use a reassuring, action-oriented entry point such as **I Fell Behind** or **Rebalance My Week**.

The confirmation/preview should show:

- Remaining days.
- Remaining weekly goal gap.
- Available daily capacity.
- Subjects receiving additional attention.
- Any tasks moved, shortened, or removed.

Avoid guilt-inducing copy. Do not silently overload a day beyond the student's stated time capacity. If the target cannot realistically be met, say so and offer a smaller recovery plan rather than fabricating feasibility.

---

## 9. AI Coach UX

- Integrate the coach into the same design language as the tracker.
- Make clear what study context has been shared with the model.
- Show useful prompts or suggested actions without making them look like mandatory steps.
- Render explanations with clear text hierarchy, equations, and lists when helpful.
- For diagnostic quizzes, do not reveal the correct answer before the student responds.
- After submission, show correctness, an explanation, and a suggested next action.
- Provide controls to save a weakness or apply a plan change.
- Keep model-generated suggestions visibly distinct from user-authored notes.
- When the AI is unavailable, preserve the conversation input and show a retry or fallback action.

---

## 10. Live Voice Coach UX

Voice interaction requires clear status and control because microphone access and network state are less predictable than text.

### 10.1 Entry and permission

- Start the microphone only after an explicit user action.
- Briefly explain why microphone access is required.
- If permission is denied, explain how to continue with text coaching.
- Do not repeatedly re-prompt after denial.

### 10.2 Required states

- Ready to start.
- Requesting microphone permission.
- Connecting.
- Listening.
- AI speaking.
- Muted.
- Reconnecting or interrupted.
- Ended.
- Failed / text fallback.

### 10.3 Live controls

- Prominent mute/unmute control.
- Clear end-session control.
- Live captions/transcript text where available.
- Obvious indication of whether the student or tutor is speaking.
- No autoplay or microphone activation without user action.
- Release microphone tracks after ending or leaving the voice experience.

### 10.4 Feynman Mastery Audit

- Display the subject/topic being assessed and the approximate 60-second target.
- Explain that the audit produces an AI assessment, not an official exam grade.
- Keep the student in control of the final confidence update.
- Show self-reported and suggested verified confidence side by side.
- Explain the reason for the suggestion in specific language.
- Provide Apply and Cancel actions.
- Do not overwrite the original self-rating.
- If the topic is ambiguous, ask for clarification rather than assessing the wrong material.

---

## 11. Focus Timer and Exam Countdown UX

### 11.1 Focus Timer

- Keep the timer readable from a distance and at a glance.
- Support 25, 45, 60-minute presets and custom duration.
- Make start, pause, resume, and reset states unmistakable.
- Show elapsed time and remaining time clearly.
- On completion or eligible early stop, offer **Log This Session**.
- Prefill date, subject, topic, and elapsed minutes where known.
- Let the student review before saving; timer completion must not silently create a record.

### 11.2 Exam Countdown

- Show only when an exam date exists.
- Use local date semantics.
- Handle Today and Passed states clearly.
- Do not use an alarming countdown style that distracts from actual study actions.

---

## 12. Responsive and Touch Requirements

### 12.1 Supported layouts

- Mobile baseline: 375px viewport width.
- Desktop reference: 1440px and wider.
- Tablet widths should adapt fluidly between these ranges.

### 12.2 Mobile requirements

- No horizontal page overflow at 375px.
- Minimum 44×44px touch target for primary controls.
- Avoid side-by-side forms that compress labels and inputs.
- Stack content when charts or history rows become too dense.
- Use an appropriate mobile navigation pattern.
- Keep important actions reachable without precision tapping.
- Dialogs should fit within the viewport and allow scrolling when needed.

### 12.3 Desktop requirements

- Use available space to create hierarchy, not to stretch every component.
- Avoid excessively wide text lines.
- Keep dashboard and analytics density balanced.
- Preserve keyboard navigation and visible focus indication.

---

## 13. Accessibility Requirements

- Use semantic HTML landmarks and proper heading hierarchy.
- Label all form controls; placeholder text is not a label.
- Associate validation messages with their fields.
- Ensure keyboard access to navigation, dialogs, menus, filters, and charts' alternative views.
- Provide visible focus states.
- Use sufficient text and control contrast.
- Do not rely on colour alone for chart series, alerts, or confidence values.
- Respect `prefers-reduced-motion`.
- Make screen-reader labels meaningful for icon-only controls.
- Provide text summaries or accessible data tables for important charts.
- Announce important state changes politely without flooding screen readers.

---

## 14. Required UI States

Every major interactive module must explicitly design and implement the relevant states below.

| State | Expected treatment |
|---|---|
| Empty | Explain what belongs here and provide the next meaningful action; optional fictional sample data where appropriate |
| Loading | Calm skeleton or progress indicator; disable duplicate submission; keep unrelated app areas usable |
| Populated | Display actual user data with clear hierarchy and working actions |
| Validation error | Inline, specific, actionable field-level messages; preserve user input |
| Network/AI error | Explain the issue, preserve the current state, and offer fallback/retry |
| Offline | Core tracker remains available; AI/voice shows unavailable status without breaking the workspace |
| Success | Subtle confirmation that explains what changed |
| Destructive confirmation | State exactly what will be deleted or cleared before proceeding |

Do not use fake numbers to make empty modules look populated.

---

## 15. Microcopy and Content Tone

Use language that is:

- Direct and encouraging without being childish.
- Specific rather than motivationally generic.
- Non-judgmental when students fall behind.
- Honest about estimates and AI uncertainty.
- Concise in alerts and controls, more explanatory in coaching feedback.

Examples:

| Prefer | Avoid |
|---|---|
| “You haven't studied Chemistry in 4 days.” | “You are failing Chemistry.” |
| “Build a realistic recovery plan.” | “Fix your laziness now.” |
| “Estimated revision freshness: 62%.” | “Your memory is 62%.” |
| “AI suggests reviewing this topic.” | “You must study this now.” |
| “The audit suggests 3/5 confidence. Apply?” | “Your actual intelligence is 3/5.” |

---

## 16. Anti-Patterns — Do Not Ship

- NO neon or highly saturated gradients. NO rainbow or multi-hue blobs. NO glowing neon borders. NO heavy backdrop-blur glassmorphism.
- Allowed and encouraged (owner rule, 19 Dec 2026): soft ambient background gradients (low opacity, at most two hues from the theme tokens), a subtle noise texture, layered card surfaces with gradient fills, soft accent tints on charts and rings, and rich, purposeful motion.
- Giant AI marketing hero that pushes the working dashboard below the fold.
- Emoji-heavy navigation, KPI cards, or section headings.
- Excessive nested cards, borders, shadows, and pills.
- Charts without labels, units, legends, tooltips, or empty states.
- Fake metrics or sample data presented as the student's actual activity.
- AI chat bolted on with unrelated styling.
- Buttons that do nothing or controls that simulate functionality without a real action.
- Auto-applying AI plans, confidence changes, or destructive actions without confirmation.
- Loud success animations, distracting timers, or unnecessary motion.
- Mobile layouts that simply shrink desktop components until they become unusable.

---

## 17. UI/UX Quality Review Checklist

Before a release candidate is accepted, verify:

### First-use experience
- [ ] The application opens directly into the working workspace.
- [ ] No login or blocking onboarding is required.
- [ ] The first study entry action is easy to locate.
- [ ] Empty states explain what to do next.

### Core tracker
- [ ] Form labels, validation, and save feedback are clear.
- [ ] History is easy to scan and edit.
- [ ] Filters show active state and reset clearly.
- [ ] Alerts explain their cause and next action.

### Analytics
- [ ] All charts have titles, units, and legible labels.
- [ ] The selected date window is obvious.
- [ ] Estimates are labelled as estimates.
- [ ] Insights cite the underlying activity in plain language.
- [ ] Insufficient-data states are honest and useful.

### Adaptive AI
- [ ] Exam setup is optional.
- [ ] Plan tasks explain why they were recommended.
- [ ] The rebalancer previews changes and respects daily capacity.
- [ ] The student controls when a new plan is applied.

### Voice and Feynman
- [ ] Microphone starts only after user action.
- [ ] Listening/speaking/muted/error states are obvious.
- [ ] Captions are readable.
- [ ] End Session reliably releases microphone resources.
- [ ] Suggested confidence does not overwrite the original rating.
- [ ] Apply Calibration requires confirmation.

### Responsive and accessible
- [ ] No horizontal overflow at 375px.
- [ ] Touch targets meet the 44×44px target.
- [ ] Keyboard navigation and visible focus work.
- [ ] Contrast and chart alternatives are checked.
- [ ] Reduced motion is respected.

A screen is not considered finished because it looks polished in one screenshot. It must also behave correctly in empty, loading, populated, error, and mobile states.
