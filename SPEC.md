# StudySprint AI — Master Build Specification

**Document version:** 1.0  
**Created:** 18 December 2026  
**Release:** v1 — Hackathon build  
**Status:** Authoritative implementation contract for coding agents  
**Companion documents:** `StudySprint_AI_PRD_v1.0.md`, `StudySprint_AI_TRD_v1.0.md`, `StudySprint_AI_UI_UX_v1.0.md`

---

## 1. Instructions to the Coding Agent

Build **StudySprint AI** as a complete, responsive, browser-based study tracking and AI coaching product. This file defines the implementation order and acceptance contract. Read the companion PRD, TRD, and UI/UX document before making architectural decisions.

Do not build only a visual prototype. All visible controls must work, all displayed metrics must be derived from real state, and the primary tracker must function without AI services.

### 1.1 Document authority

Use the documents in this order:

1. **PRD:** Defines product intent, scope, user needs, and functional requirements.
2. **TRD:** Defines technical boundaries, data model, deterministic calculation rules, APIs, and security.
3. **UI/UX Constitution:** Defines design quality, interaction patterns, accessibility, and responsive behaviour.
4. **This SPEC:** Defines implementation sequencing, concrete deliverables, test gates, and agent behaviour.

If a requirement appears inconsistent, do not silently invent a resolution. Prefer the PRD's user-visible intent and the TRD's technical/security invariants, document the discrepancy, and choose the smallest safe implementation. Do not add deferred v2 features to v1.

### 1.2 Agent execution rules

- Inspect the existing repository before changing it. Preserve working code and conventions where practical.
- Build in phases and verify each phase before starting the next.
- Do not replace the entire project with a generated scaffold if a working project already exists.
- Do not use fake buttons, fake charts, fabricated user metrics, or hardcoded dashboard values.
- Do not expose API keys in client-side code or Git history.
- Keep domain calculations out of UI components.
- Validate all user input and all AI output at runtime.
- Use fictional sample data only.
- Keep the app usable when AI is unavailable.
- After every phase, report files changed, checks run, failures remaining, and exact next tasks.

---

## 2. Product Definition

StudySprint AI connects a student's recorded study behaviour to actionable study insights, adaptive planning, and contextual AI coaching.

**Core loop:** Track → Analyse → Plan → Learn → Verify → Adapt.

The v1 product consists of:

1. StudySprint Core — deterministic tracking, history, goals, and alerts.
2. Pro Analytics & Insights — local deterministic analytics and explanations.
3. Adaptive AI Study Coach — plan generation, diagnostic mini-quizzes, contextual chat, and weekly rebalancing.
4. Live Voice Coach — real-time spoken coaching and the 60-second Feynman Mastery Audit.
5. Utility features — Focus Timer and Exam Countdown.

### 2.1 Explicitly deferred

Do not implement these in v1 unless the product owner separately changes scope:

- Shared interactive AI whiteboard.
- Browser-tab control or computer-use automation.
- Error Autopsy / Mistake Vault.
- What-If Balance Simulator.
- User accounts, database, cloud sync, or multi-device profiles.
- Teacher, parent, classroom, or coaching-centre portals.
- Video hosting or a proprietary lecture library.

---

## 3. Hard Constraints

1. **No login:** Open directly into the application workspace.
2. **No blocking onboarding:** Exam profile configuration is optional.
3. **Local-first data:** Persist student records in versioned `localStorage`; no database in v1.
4. **Core works offline:** F1–F6 and deterministic analytics must not depend on AI APIs.
5. **Secret hygiene:** `GEMINI_API_KEY` exists only in server environment variables.
6. **No fake data:** Fictional sample records must be clearly identified as sample data.
7. **Correct local dates:** Rolling seven days means today plus the six preceding local calendar days.
8. **Responsive parity:** No horizontal overflow at 375px; full usable desktop layout at 1440px+.
9. **Human confirmation:** Do not silently apply a generated plan or Feynman confidence change.
10. **No silent data loss:** Preserve the old plan while generating a replacement; confirm destructive clearing.
11. **No AI dependency in the initial render:** Do not wait for model initialization before showing the tracker.
12. **No unverified product claims:** Do not label heuristic freshness as measured retention or a Feynman score as an official grade.

---

## 4. Implementation Baseline

Use the following recommended stack unless the existing repository has a sound equivalent:

- Next.js App Router.
- React + TypeScript.
- Tailwind CSS.
- Customized Radix UI/shadcn primitives.
- Lucide icons.
- Recharts.
- Zod.
- Official `@google/genai` SDK on the server only.
- Versioned browser localStorage.
- Vercel for deployment and serverless API routes.
- Vitest, React Testing Library, and Playwright for testing.

Pin tested dependency versions in the lockfile. Verify current Gemini model IDs, supported Live API transport, ephemeral-token flow, and SDK methods against current provider documentation before coding the integration. Keep model IDs in environment configuration, not scattered through components.

---

## 5. Required Product Modules

### 5.1 Dashboard / Study Workspace

Must provide:

- Add Study Entry action.
- Last-seven-calendar-days study time.
- Subject-level study distribution.
- Weekly goal progress and remaining time.
- Weakest subject when sufficient data exists.
- Smart inactivity and weekly-goal alerts.
- Optional exam countdown.
- Easy access to active adaptive plan, AI coach, and focus timer.
- Empty state and fictional sample-data action.

### 5.2 History

Must provide:

- Newest-first session list.
- Subject, date, duration, topic, and confidence.
- Edit and delete.
- Subject filter.
- From/To date filters.
- Search by subject or topic.
- Combined AND filter behaviour.
- Active filter count and Reset Filters.
- Matching count and no-results state.

### 5.3 Analytics & Insights

Must provide:

- Clear reporting window, defaulting to the last 30 local calendar days.
- Effort vs. Confidence Matrix.
- Estimated Revision Freshness by subject.
- Confidence Trajectory, with insufficient-data handling.
- Two or three deterministic insight cards when sufficient data exists.
- Deep links/actions to relevant subjects, history, or adaptive plan.

### 5.4 Adaptive Plan

Must provide:

- Optional editable exam profile.
- Plan generation using a compact context digest.
- Date/day, subject, topic, duration, learning method, and reason per task.
- Optional YouTube search link generated from a search query.
- Completion status per plan item.
- One-Tap Week Rebalancer.
- Preview and explicit Apply action for new plans.
- Deterministic local fallback if model calls fail.

### 5.5 AI Coach and Diagnostic Mini-Quiz

Must provide:

- Context-aware text conversation.
- Study questions, weakness triage, and strategy guidance.
- Three to five question diagnostic mini-quizzes.
- Feedback and explanations after answers are submitted.
- Save Weakness and Apply to Plan actions.
- Loading, error, retry, and fallback states.

### 5.6 Live Voice Coach and Feynman Audit

Must provide:

- Explicit Start action and microphone permission handling.
- One-to-one spoken tutoring with relevant study context.
- Live status and captions where supported.
- Mute and End Session controls.
- Feynman audit launched from a selected study record or coach drawer.
- Approximately 60-second teach-it-back experience.
- One or two probing questions where appropriate.
- Suggested verified confidence, rationale, and next step.
- Apply Calibration confirmation.
- Text fallback for unsupported devices, denied microphone, API failure, or rate limits.

### 5.7 Focus Timer and Exam Countdown

Timer:

- 25, 45, and 60-minute presets.
- Custom duration.
- Start, pause, resume, reset.
- Actual elapsed-time measurement.
- Log This Session action after completion or eligible early stop (at least one minute).
- Prefill the study-entry form; require review before saving.

Countdown:

- Only show when an exam date exists.
- Use local date arithmetic.
- Display Today or Passed states correctly.

---

## 6. Canonical Data and Domain Contract

Use the interfaces and invariants in `StudySprint_AI_TRD_v1.0.md` as the source of truth. At minimum, the root state must contain:

- `schemaVersion`.
- `weeklyGoalMinutes`.
- `sessions`.
- `examProfile`.
- `activePlan`.
- bounded `planHistory`.
- `focusTimer` preferences.
- application preferences/sample-data flag.

Each session must preserve:

- id, local date, subject, normalized subject key, optional topic, minutes.
- self-reported confidence.
- optional verified confidence and Feynman audit note/time.
- created and updated timestamps.

Do not merge self-reported confidence and verified confidence into a single field. Analytics should use the effective value `verifiedConfidence ?? selfReportedConfidence` while retaining the original self-rating.

### 6.1 Required domain files

Create or maintain the following separated modules:

- `lib/date.ts` — local date parsing, formatting, day arithmetic, rolling windows.
- `lib/schemas.ts` — Zod schemas for stored state, form inputs, plan outputs, quiz outputs, and API requests.
- `lib/storage.ts` — load, validate, migrate, persist, clear, and sample-data functions.
- `lib/store.ts` — canonical state and typed mutation actions.
- `lib/selectors.ts` — derived selectors and grouped records.
- `lib/analytics.ts` — pure numerical metrics.
- `lib/insights.ts` — deterministic insight card generation.
- `lib/context-digest.ts` — minimum context snapshot for AI calls.
- `lib/planner-fallback.ts` — local rule-based fallback plan.
- `lib/ai-client.ts` — typed browser API client; no API keys.

### 6.2 Required deterministic rules

- Dashboard time window: today plus previous six local calendar days.
- History order: date descending, then `createdAt` descending.
- Weekly goal stored in minutes, default 600, valid 1–10080.
- Inactivity alert: last session at least three local calendar days ago.
- Dashboard weakest subject: lowest average effective confidence in the rolling seven-day window; ties resolved by fewer minutes, then older latest session date.
- Matrix: low confidence <=2.5, high confidence >=3.5; effort split at the median subject minutes for the selected window; middle/insufficient subjects are neutral.
- Revision freshness: use the TRD's heuristic half-life formula and label it as an estimate.
- Confidence trajectory: latest three records versus previous three records for a subject; show a trend only with at least six relevant sessions; direction threshold +/-0.25.
- Do not infer causal learning effectiveness from correlation alone.

---

## 7. Required Validation Rules

Study entry:

- Date required, valid local `YYYY-MM-DD`, not future, and not earlier than 2020-01-01.
- Subject required, trimmed 1–60 characters.
- Topic optional, trimmed 0–100 characters.
- Minutes integer 1–1440.
- Confidence integer 1–5.

Weekly goal:

- Integer minutes >0 and <=10080 (equivalent to more than zero and at most 168 hours).

Exam profile:

- `examName` bounded text.
- `examDate` optional valid local date.
- `intensity` one of steady/moderate/intensive.
- `dailyAvailableMinutes` positive and within a sane daily maximum.
- Keep target score/percentile/grade as text with unit; do not interpret arbitrary units as numeric percentages.

All validation errors must be specific and inline. Invalid edits must not corrupt the existing record.

---

## 8. State Mutation Contract

All state changes must flow through one canonical mutation layer. Use immutable updates and persist the resulting versioned state.

Required actions:

```ts
type Action =
  | { type: "ADD_SESSION"; session: StudySession }
  | { type: "UPDATE_SESSION"; sessionId: string; patch: Partial<StudySession> }
  | { type: "DELETE_SESSION"; sessionId: string }
  | { type: "SET_WEEKLY_GOAL"; minutes: number }
  | { type: "SET_EXAM_PROFILE"; profile: ExamProfile }
  | { type: "SET_ACTIVE_PLAN"; plan: AdaptivePlan }
  | { type: "UPDATE_PLAN_ITEM_STATUS"; planId: string; itemId: string; status: "planned" | "completed" | "skipped" }
  | { type: "SAVE_WEAKNESS_NOTE"; note: WeaknessNote }
  | { type: "APPLY_FEYNMAN_CALIBRATION"; sessionId: string; confidence: Confidence; note: string; auditAt: number }
  | { type: "LOAD_SAMPLE_DATA" }
  | { type: "CLEAR_ALL_DATA" };
```

The implementation may add actions, but components must not write directly to localStorage or mutate arrays/objects in place.

---

## 9. AI API Contract

### 9.1 Text endpoint

Implement `POST /api/coach` with modes:

- `plan`
- `rebalance`
- `chat`
- `quiz`

Validate request bodies with Zod. Route plan/rebalance/quiz to the configured reasoning model; route quick chat to the configured fast text model. Model IDs are environment-configured and must be verified at integration time.

The route must:

1. Validate request size and context.
2. Apply quota/rate controls.
3. Build server-owned system instructions.
4. Request JSON/schema output for plan and quiz modes.
5. Validate model output.
6. Return a typed success envelope.
7. Use a fallback model where possible.
8. Return a deterministic local fallback for planning if model services fail.
9. Never persist the student's data server-side.

### 9.2 Live session endpoint

Implement `POST /api/live-session` with:

```ts
{
  mode: "coach" | "feynman",
  contextDigest: ContextDigest,
  targetSession?: {
    id: string,
    subject: string,
    topic: string,
    selfReportedConfidence: 1 | 2 | 3 | 4 | 5,
    verifiedConfidence?: 1 | 2 | 3 | 4 | 5
  }
}
```

The server creates a Live API interaction and mints a short-lived ephemeral token using the current official provider flow. Return `Cache-Control: no-store`. Do not log tokens. The browser connects with the provider's currently documented WebRTC handshake.

### 9.3 Calibration safety

The live model may suggest a tool call with:

```ts
{
  sessionId: string,
  suggestedConfidence: 1 | 2 | 3 | 4 | 5,
  verdictSummary: string,
  nextStep: string
}
```

Client requirements:

- Validate the tool payload.
- Confirm that the ID equals the currently selected audit session.
- Show original and suggested confidence.
- Require Apply Calibration confirmation.
- Preserve the original rating.
- Do not apply a score automatically because a model requested it.

---

## 10. AI Fallback and Failure Contract

| Condition | Expected result |
|---|---|
| Text model succeeds | Render validated answer/plan/quiz |
| Text model returns malformed JSON | Reject output; retry/fallback; do not save |
| Primary model quota exhausted | Use configured secondary model |
| All models unavailable for plan | Return local deterministic plan |
| Chat model unavailable | Show local study guidance and retry option |
| Live API unavailable | Offer text coaching |
| Microphone denied | Explain and offer text coaching |
| WebRTC disconnect | Show reconnect/end state and release tracks safely |
| Browser media unsupported | Disable voice action with explanation; keep rest usable |

Do not automatically retry indefinitely. Preserve the user's prompt and current active plan.

---

## 11. UI/UX Build Contract

Read `StudySprint_AI_UI_UX_v1.0.md`. Do not force a fixed wireframe or theme.

The implementation must satisfy:

- Workspace-first entry; no login or marketing hero wall.
- Professional typographic hierarchy and cohesive visual system.
- No neon or highly saturated gradients, glowing neon borders, heavy glassmorphism, emoji navigation, or nested card clutter. Soft ambient gradients, noise, layered surfaces and purposeful motion are allowed.
- Clear labels and units for all data.
- Mobile parity at 375px and desktop at 1440px+.
- Minimum 44×44px primary touch targets.
- Accessible keyboard navigation, focus, labels, contrast, and chart alternatives.
- Explicit empty, loading, populated, validation, error, offline, and success states.
- Same design language for the tracker, text coach, adaptive plan, and voice coach.
- No dead controls or fake metrics.

The design should be original and professionally executed. Do not copy a reference app screen pixel-for-pixel unless specifically asked.

---

## 12. Build Sequence and Phase Gates

Build in the following order. Do not begin later phases while a critical earlier phase is failing.

### Phase 0 — Repository and architecture check

Deliverables:

- Inspect existing project and report current state.
- Confirm Next.js/React/TypeScript baseline or document equivalent existing stack.
- Establish file structure and scripts.
- Add `.env.local` and secret files to `.gitignore` before adding any key.
- Add `.env.example` with empty variable values.
- Add initial README with product summary and intended stack.

Gate:

- App boots locally.
- Production build passes.
- No secrets exist in source or Git.

### Phase 1 — Domain foundation and persistence

Deliverables:

- TypeScript domain types and Zod schemas.
- Local date utilities.
- Versioned storage load/save/clear/migration handling.
- Canonical state reducer/store.
- Fictional sample data seeder.
- Unit tests for validation, dates, and storage.

Gate:

- Invalid persisted JSON does not crash the app.
- Data survives refresh.
- Local date tests pass around month/year boundaries.

### Phase 2 — StudySprint Core F1–F6

Deliverables:

- Add Study Entry form.
- Saved History, newest first.
- Edit/Delete with validation and feedback.
- Combined subject/date/search filtering.
- Weekly goal control.
- Dashboard KPIs and subject chart.
- Weakest-subject calculation.
- Inactivity and goal-gap alerts.
- Empty state and Load Sample Data control.

Gate:

- All F1–F6 tests pass.
- Every CRUD operation recalculates dependent metrics without reload.
- No fake dashboard data.

### Phase 3 — Pro Analytics & Insights

Deliverables:

- Analytics date window.
- Effort vs. Confidence Matrix.
- Estimated Revision Freshness.
- Confidence Trajectory with minimum-sample handling.
- Deterministic insight cards.
- Accessible/mobile chart alternatives.

Gate:

- Formulas match the TRD.
- Sparse-data states are correct.
- No causal or scientific claims are displayed for heuristic metrics.

### Phase 4 — Adaptive AI Planner and text coach

Deliverables:

- Optional exam profile.
- Context digest builder.
- `/api/coach` route.
- Plan generation and validated plan schema.
- Plan application and task-completion states.
- One-Tap Week Rebalancer with preview and Apply.
- Text chat and diagnostic mini-quiz.
- Secondary-model and deterministic fallback behaviour.

Gate:

- AI output is schema-validated.
- Existing plan is preserved until the replacement is applied.
- No provider secret reaches the browser.
- API failure never breaks tracking.

### Phase 5 — Voice Coach and Feynman Audit

Deliverables:

- `/api/live-session` route.
- Current provider-supported ephemeral token flow.
- WebRTC connection and audio lifecycle.
- Listening/speaking/muted/error states and captions.
- Text fallback.
- Feynman audit flow and calibration tool validation.
- Apply Calibration confirmation.

Gate:

- Mic starts only after user action.
- End Session releases tracks and connections.
- Model tool calls cannot modify arbitrary records.
- Suggested confidence is not applied until user confirmation.

### Phase 6 — Focus Timer and final polish

Deliverables:

- Timer presets and custom duration.
- Correct pause/resume/elapsed-time handling.
- Reviewable Log This Session handoff.
- Exam countdown.
- Mobile and accessibility polish.

Gate:

- Timer does not lose elapsed time when a tab is backgrounded.
- Timer does not silently add a record.
- Countdown uses local date arithmetic.

### Phase 7 — Release verification

Deliverables:

- Complete automated test run.
- Manual evaluator-path test at 375px and 1440px.
- AI failure/fallback test.
- Fictional-data screenshots.
- README with setup, features, limitations, model/tool/library disclosure.
- Final production deployment and smoke test.

Gate:

- No critical/major issue in F1–F6.
- No secret in repository or bundle.
- No broken visible controls.
- All v1 screens have deliberate empty/loading/error/mobile states.

---

## 13. Acceptance and QA Matrix

| ID | Test | Expected result |
|---|---|---|
| QA-01 | Open in clean incognito/private context | App opens with no login or blocking wizard |
| QA-02 | Add valid session | Session saves and appears newest first |
| QA-03 | Empty subject | Inline error; no save |
| QA-04 | Minutes 0 or -20 | Inline error; no save |
| QA-05 | Decimal minutes | Rejected if integer-only validation is enabled |
| QA-06 | Confidence 0 or 6 | Inline error; no save |
| QA-07 | Future date | Rejected |
| QA-08 | Impossible date | Rejected |
| QA-09 | Entry dated 6 days ago | Included in dashboard 7-day total |
| QA-10 | Entry dated 7 days ago | Excluded from dashboard 7-day total |
| QA-11 | Refresh application | Local data remains |
| QA-12 | Edit session | All derived metrics update immediately |
| QA-13 | Delete session | All derived metrics update immediately |
| QA-14 | Combined filters | AND filtering returns the correct entries |
| QA-15 | Reset filters | Full history returns |
| QA-16 | Goal changed | Progress and goal alert update immediately |
| QA-17 | Subject last studied 2 days ago | No inactivity alert |
| QA-18 | Subject last studied 3 days ago | Inactivity alert appears |
| QA-19 | Load sample data | Clearly fictional records populate charts/alerts |
| QA-20 | Clear all | Confirmation appears; state clears on approval |
| QA-21 | Sparse analytics data | No invented trajectory or false insights |
| QA-22 | AI plan response invalid | Response rejected; no invalid plan saved |
| QA-23 | AI quota/network failure | Fallback/retry shown; tracker remains functional |
| QA-24 | Rebalance plan | Preview shown; current plan remains until Apply |
| QA-25 | Feynman suggested score | Original self-rating remains unchanged until Apply |
| QA-26 | Mic permission denied | Text coach offered |
| QA-27 | End voice session | Media tracks released |
| QA-28 | Timer early stop under 1 min | No Log This Session action |
| QA-29 | Timer eligible completion/stop | Prefilled reviewable record offered |
| QA-30 | 375px viewport | No horizontal page overflow; controls usable |
| QA-31 | 1440px viewport | Layout uses space effectively without excessive stretch |
| QA-32 | AI key inspection | No provider key in client bundle or public repo |

---

## 14. Sample Data Requirements

Provide a one-click sample-data loader with fictional records that demonstrate:

- At least four subjects.
- Varied study durations.
- A range of confidence scores.
- Topic-level detail for some entries.
- At least one subject last studied four or more days ago to trigger inactivity.
- At least one low-confidence subject.
- Enough sessions to demonstrate trend and matrix states where possible.

Sample data must be labelled as sample data. Do not use real names, schools, email addresses, phone numbers, or the product owner's actual academic records. The user should be able to clear sample data and start fresh.

---

## 15. Definition of Done

The release is done only when:

- [ ] The application starts directly in the workspace without authentication.
- [ ] F1–F6 work and are tested.
- [ ] Data persists in localStorage and can be cleared.
- [ ] All calculations follow the TRD's local date and confidence rules.
- [ ] Analytics are data-backed and explain heuristic limitations.
- [ ] Adaptive plans use real student context and validated structured output.
- [ ] The Week Rebalancer previews changes and requires Apply.
- [ ] Text AI has fallback behaviour.
- [ ] Live voice has secure token creation, lifecycle handling, and text fallback.
- [ ] Feynman audit preserves the self-rating and requires confirmation.
- [ ] Focus Timer logs only after user review and confirmation.
- [ ] No visible control is inert.
- [ ] No fake metrics are shown as user data.
- [ ] No secret is committed or shipped to the browser.
- [ ] UI passes mobile, desktop, keyboard, and accessibility checks.
- [ ] README lists actual models, tools, and libraries used.

---

## 16. Final Guidance

Build the product as a coherent study system, not as separate feature demos. The differentiator is the connection between study activity, understanding, and the student's next action.

Protect the core tracker first. Add analytics second. Add adaptive AI third. Add live voice only after the first three layers are dependable. A smaller, complete, and trustworthy v1 is better than a visually impressive build with broken calculations or fragile AI integrations.
