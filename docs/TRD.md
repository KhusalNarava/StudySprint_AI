# StudySprint AI — Technical Requirements Document (TRD)

**Document version:** 1.0  
**Created:** 18 December 2026  
**Product release:** v1 — Hackathon build  
**Status:** Implementation blueprint  
**Companion documents:** `StudySprint_AI_PRD_v1.0.md`, `StudySprint_AI_SPEC_v1.0.md`, `StudySprint_AI_UI_UX_v1.0.md`

---

## 1. Purpose and Technical Principles

This document translates the StudySprint AI PRD into a practical technical architecture. It defines the application boundaries, recommended stack, data model, deterministic calculation layer, browser persistence, AI orchestration, API contracts, security rules, and testing approach.

### 1.1 Core technical principle

**Deterministic browser core, stateless AI edge.**

- Study logging, validation, persistence, history, calculations, charts, and alerts execute in the browser and do not require an AI provider.
- AI text coaching and plan generation are accessed through small server-side API routes that protect provider credentials.
- Live audio uses a short-lived, interaction-scoped credential. The browser streams audio directly to the provider using the provider-supported real-time transport.
- No student database, login, or account system is part of v1. Student records remain in browser storage.

### 1.2 Non-negotiable constraints

1. No login or blocking onboarding wizard.
2. No database or cloud sync in v1.
3. No provider API key in browser code, client bundles, source control, screenshots, or demo recordings.
4. Core tracker and analytics remain usable when AI endpoints fail or the device is offline.
5. All sample/demo records must be fictional.
6. Use local-calendar date semantics consistently.
7. Never silently overwrite user data or apply AI-generated changes without user confirmation where specified.
8. The live whiteboard, browser control, Mistake Vault, and What-If Simulator are out of scope for v1.

---

## 2. Recommended Technology Stack

| Area | Recommended technology | Responsibility |
|---|---|---|
| Application | Next.js App Router + React + TypeScript | Responsive web app and server API routes in one repository |
| Styling | Tailwind CSS | Design tokens, responsive layout, state styling |
| Accessible primitives | Radix UI or shadcn/ui, customized | Dialogs, dropdowns, tabs, tooltips, accessible controls |
| Icons | Lucide | One consistent icon family |
| Charts | Recharts | Responsive subject charts and analytics visualizations |
| Validation | Zod | Runtime validation of forms, persisted state, API inputs, and AI outputs |
| AI SDK | Official `@google/genai` SDK, server-side only | Gemini text and Live API integration |
| Browser persistence | `localStorage` | Versioned student data and preferences |
| Hosting | Vercel | Frontend hosting and stateless serverless API routes |
| Unit tests | Vitest | Pure date, analytics, validation, and transformation logic |
| Component tests | React Testing Library | Forms, dialogs, filters, state transitions |
| End-to-end tests | Playwright | Evaluator flows at mobile and desktop widths |

**Versioning note:** Use current stable package versions at implementation time and commit the lockfile. The Gemini model identifiers and Live API handshake in this document are integration targets from the product planning export, not a substitute for checking current Google AI Studio availability, quotas, SDK types, and official API documentation before coding. Isolate model identifiers in server configuration so they can be changed without rewriting the UI.

### 2.1 Repository layout

```text
studysprint-ai/
├── app/
│   ├── layout.tsx
│   ├── page.tsx
│   ├── globals.css
│   └── api/
│       ├── coach/route.ts
│       └── live-session/route.ts
├── components/
│   ├── dashboard/
│   ├── history/
│   ├── analytics/
│   ├── planner/
│   ├── coach/
│   ├── voice/
│   ├── timer/
│   └── ui/
├── lib/
│   ├── date.ts
│   ├── schemas.ts
│   ├── storage.ts
│   ├── store.ts
│   ├── selectors.ts
│   ├── analytics.ts
│   ├── insights.ts
│   ├── context-digest.ts
│   ├── planner-fallback.ts
│   ├── ai-client.ts
│   └── utils.ts
├── tests/
│   ├── date.test.ts
│   ├── analytics.test.ts
│   ├── storage.test.ts
│   ├── schemas.test.ts
│   └── e2e/
├── public/
├── .env.example
├── .gitignore
├── package.json
├── README.md
└── ...
```

The exact component/file split can evolve, but domain calculations and schema validation must not be embedded inside large UI components.

---

## 3. High-Level Architecture

```text
┌──────────────────────────────────────────────────────────────┐
│                    Browser / React Client                     │
│                                                              │
│  Dashboard · History · Analytics · Adaptive Plan · Coach     │
│  Voice Coach · Feynman Audit · Focus Timer · Exam Countdown   │
│                         │                                    │
│                         ▼                                    │
│  Domain Layer: validation · date math · selectors · analytics│
│                         │                                    │
│                         ▼                                    │
│             Versioned localStorage state                      │
└───────────────┬───────────────────────────┬────────────────────┘
                │ HTTPS JSON               │ ephemeral token
                ▼                           ▼
┌─────────────────────────────┐  ┌─────────────────────────────┐
│ Vercel: /api/coach          │  │ Vercel: /api/live-session   │
│ - input validation          │  │ - create live interaction   │
│ - mode/model routing        │  │ - create temporary token    │
│ - output validation         │  │ - return no-store response  │
│ - fallback/error mapping    │  └──────────────┬──────────────┘
└──────────────┬──────────────┘                 │
               ▼                                ▼
        Gemini text models                 Gemini Live API
        Plan / quiz / chat                 WebRTC audio session
```

### 3.1 Client responsibilities

- Render all screens and interaction states.
- Own the current in-memory application state.
- Read and write the versioned localStorage record.
- Validate user input before committing mutations.
- Calculate all deterministic metrics through pure domain functions.
- Build a small context digest for AI requests.
- Render AI results only after runtime schema validation.
- Ask for confirmation before applying a generated plan or mastery calibration.
- Handle voice media permissions, WebRTC connection state, captions, mute, and end-session actions.

### 3.2 Serverless responsibilities

- Read `GEMINI_API_KEY` only from server environment variables.
- Validate request bodies and impose size limits.
- Route requests to the configured provider model.
- Request structured output for plans and quizzes where supported.
- Validate provider responses before returning them.
- Create Live API interactions and mint short-lived ephemeral credentials when supported by the chosen API version.
- Return safe, user-readable error codes; never return provider secrets or raw stack traces.
- Avoid storing student data or audio.

### 3.3 Explicitly not part of v1

- Persistent backend database.
- Authentication, accounts, or profile synchronization.
- Server-side storage of study history.
- Shared classroom or teacher portal.
- Live whiteboard or browser automation.

---

## 4. Data Model

Use a single versioned root record under `studysprint_state_v1`. Validate data when loading it; do not trust localStorage contents blindly.

### 4.1 Canonical TypeScript interfaces

```ts
export type Confidence = 1 | 2 | 3 | 4 | 5;
export type Intensity = "steady" | "moderate" | "intensive";
export type PlanMode = "standard" | "rebalanced";
export type StudyMethod = "rebuild" | "guided_practice" | "focused_drill" | "timed_recall";

export interface StudySession {
  id: string;
  date: string;                 // Local YYYY-MM-DD
  subject: string;              // Display value, 1..60 chars
  subjectKey: string;           // Normalized grouping key
  topic: string;                // Optional, 0..100 chars
  minutes: number;              // Integer, 1..1440
  selfReportedConfidence: Confidence;
  verifiedConfidence?: Confidence;
  auditNote?: string;
  auditAt?: number;
  createdAt: number;             // Epoch milliseconds
  updatedAt: number;
}

export interface WeaknessNote {
  id: string;
  subject: string;
  topic: string;
  note: string;
  source: "student" | "quiz" | "coach" | "feynman";
  createdAt: number;
  resolvedAt?: number;
}

export interface ExamProfile {
  enabled: boolean;
  examName: string;
  examDate: string | null;
  targetOutcome: string;          // e.g. "98 percentile"; preserve unit as text in v1
  intensity: Intensity;
  dailyAvailableMinutes: number;
  weaknessNotes: WeaknessNote[];
}

export interface AdaptivePlanItem {
  id: string;
  date: string;                   // Local YYYY-MM-DD
  subject: string;
  topic: string;
  recommendedMinutes: number;
  method: StudyMethod;
  reason: string;
  youtubeSearchQuery?: string;
  status: "planned" | "completed" | "skipped";
  createdAt: number;
}

export interface AdaptivePlan {
  id: string;
  mode: PlanMode;
  generatedAt: number;
  planningStartDate: string;
  planningEndDate: string;
  summary: string;
  items: AdaptivePlanItem[];
  basedOnSessionIds: string[];
}

export interface FocusTimerState {
  selectedSubject?: string;
  selectedTopic?: string;
  presetMinutes: number;
  lastUsedAt?: number;
}

export interface StudySprintState {
  schemaVersion: 1;
  weeklyGoalMinutes: number;       // Default 600; valid 1..10080
  sessions: StudySession[];
  examProfile: ExamProfile;
  activePlan: AdaptivePlan | null;
  planHistory: AdaptivePlan[];     // Keep bounded; e.g. latest 10 plans
  focusTimer: FocusTimerState;
  preferences: {
    hasLoadedSampleData: boolean;
    analyticsWindowDays: number;   // Default 30, UI may allow range selection later
  };
}
```

### 4.2 Confidence semantics

Keep self-reported and verified confidence separately.

- `selfReportedConfidence` is the student's own rating at the time of logging.
- `verifiedConfidence` is an optional score suggested by a completed Feynman audit and explicitly accepted by the student.
- Use `verifiedConfidence ?? selfReportedConfidence` as the effective confidence for analytics when a verified score exists.
- Never erase the original self-reported rating.
- A new audit updates the verified value and audit metadata, not the original self-reported value.

### 4.3 Data invariants

- `id` must be unique.
- `date` must be a valid local calendar date string.
- `subjectKey` is derived from normalized subject text and cannot be edited independently.
- `minutes` must be an integer from 1 through 1440.
- Confidence values must be integers 1 through 5.
- `verifiedConfidence` is optional and must also be 1 through 5.
- A plan item date must be a valid local date.
- `recommendedMinutes` must be positive and should not make planned daily study exceed the student's configured available minutes without a warning.
- All timestamps are epoch milliseconds.

### 4.4 Storage versioning and migration

- Root key: `studysprint_state_v1`.
- Validate parsed JSON with Zod.
- If storage is missing, initialize a clean default state.
- If JSON is malformed, preserve the invalid value for diagnostic recovery where practical, initialize a safe empty state, and show a non-blocking recovery notice. Do not crash the app.
- If schema version is unsupported, do not silently reinterpret it. Implement an explicit migration path before changing the schema version.
- Keep storage writes centralized in `lib/storage.ts`.
- Use a single state update path to avoid conflicting writes from multiple components.

### 4.5 Storage limits

localStorage is synchronous and has limited capacity. Keep stored records compact; do not store audio blobs, image uploads, transcripts of every conversation, or large AI payloads. Bound plan history and weakness-note history. If persistence fails due to quota or browser restrictions, show a clear warning and keep the current page usable in memory for the session.

---

## 5. Date and Time Handling

Date correctness is a high-priority technical requirement because alerts, weekly totals, and exam countdowns depend on local calendar dates.

### 5.1 Required utilities (`lib/date.ts`)

Implement and unit-test:

- `formatLocalDate(date: Date): string`
- `parseLocalDate(dateKey: string): Date | null`
- `isValidDateKey(dateKey: string): boolean`
- `addLocalDays(dateKey: string, days: number): string`
- `daysBetweenLocalDates(from: string, to: string): number`
- `getRollingSevenDayStart(todayKey: string): string`
- `isWithinRollingSevenDays(dateKey: string, todayKey: string): boolean`

Do not parse a date-only string using `new Date("YYYY-MM-DD")`, since UTC parsing can shift the local day. Construct local dates from year, month, and day components and validate that the resulting components match the input.

### 5.2 Canonical windows

- Dashboard rolling seven-day window: today plus the six preceding local calendar days, inclusive.
- Subject inactivity: compare the current local date with the subject's most recent session date across all saved history.
- Exam countdown: difference between local calendar dates; display “Today” when zero and “Passed” when negative.
- Analytics default window: last 30 local calendar days, unless the user selects a supported range. This is a v1 implementation default and should be surfaced in the UI.

---

## 6. Deterministic Domain and Analytics Layer

All functions in this section must be pure where possible, independently testable, and free of network calls.

### 6.1 Core selectors and metrics

Implement selectors for:

- Newest-first history ordering: session date descending, then `createdAt` descending.
- Subject grouping using `subjectKey`.
- Rolling seven-day totals and subject totals.
- Weekly goal progress and remaining minutes.
- Average effective confidence by subject.
- Weakest subject.
- Subject last-studied date and inactivity days.
- Plan completion percentage.
- Exam days remaining.

### 6.2 Weakest subject rule

For the dashboard, calculate using sessions inside the rolling seven-day window:

1. Group by normalized subject key.
2. Calculate average effective confidence for each subject.
3. Sort ascending by average confidence.
4. Tie-break using fewer study minutes in the same window.
5. Final tie-break using the older most-recently-studied local date.
6. If there are no sessions in the window, render an explicit empty state.

This is a prioritization signal, not a diagnosis of ability.

### 6.3 Weekly goal calculation

- Store the goal as integer minutes.
- Convert hours to minutes only at the input/display boundary.
- `progressRatio = weeklyLoggedMinutes / weeklyGoalMinutes`.
- `progressPercent = min(100, round(progressRatio * 100))`.
- `remainingMinutes = max(0, weeklyGoalMinutes - weeklyLoggedMinutes)`.
- Do not clamp the logged-time value itself; the user may exceed the goal.

### 6.4 Subject inactivity alert

For every subject with at least one saved session:

- Find the latest session date across all history.
- Calculate `daysInactive` in local calendar days.
- Show an alert when `daysInactive >= 3`.
- Dismiss it when the value falls below 3.

The alert should be calculated from data at render time, not stored as a stale boolean.

### 6.5 Effort vs. Confidence Matrix

For the selected analytics window, calculate total minutes and average effective confidence per subject.

Recommended initial classification thresholds:

- Low confidence: average confidence `<= 2.5`.
- High confidence: average confidence `>= 3.5`.
- Middle confidence: `> 2.5` and `< 3.5`; do not force into a misleading high/low claim.
- High effort: subject minutes at or above the median minutes among subjects with data in the selected window.
- Low effort: subject minutes below that median.

Quadrants:

- High effort + low confidence: **Effort Trap**.
- Low effort + low confidence: **Neglected Risk**.
- High effort + high confidence: **Stronghold**.
- Low effort + high confidence: **High Efficiency**.

Subjects with middle confidence or insufficient records can be shown in a neutral “Developing / insufficient signal” category rather than forced into a quadrant. The threshold is a heuristic, and the UI must explain it.

### 6.6 Revision freshness estimate

Use an explicitly labelled heuristic. Suggested v1 formula:

```ts
const effectiveConfidence = session.verifiedConfidence ?? session.selfReportedConfidence;
const halfLifeDays = 2 + 2 * effectiveConfidence; // 4..12 days
const freshness = Math.round(100 * Math.pow(0.5, daysSinceLastStudied / halfLifeDays));
```

- Clamp to 0–100.
- Use the most recent effective confidence for the subject.
- Show “Not enough data” when a subject has no session.
- Label it **Estimated revision freshness**, not measured memory retention.
- Treat this formula as a product heuristic; it is not a scientifically validated memory measurement.

### 6.7 Confidence trajectory

For each subject in the selected analytics window:

1. Sort sessions ascending by date, then creation time.
2. Split the latest six sessions into the latest three and the preceding three.
3. Require at least three sessions in each comparison group before showing a trend.
4. Calculate average effective confidence for each group.
5. `delta = recentAverage - previousAverage`.
6. Positive trend if delta `>= 0.25`; negative if delta `<= -0.25`; otherwise flat.
7. With fewer than six sessions, show “Building baseline” instead of a numeric trend.

This conservative rule prevents the UI from overinterpreting one or two entries.

### 6.8 Deterministic insight cards

Generate two or three cards from rule-based conditions and actual data. Each card must include:

- A concise observation.
- The numbers/dates that caused the observation.
- A suggested next action.
- A deep link to the relevant subject, history filter, adaptive plan, or coach where possible.

Never infer that a method caused an outcome from correlation alone. If data is insufficient, show a “Log a few more sessions” prompt instead of fake insights.

---

## 7. Application State Management

### 7.1 Recommended approach

Use a small typed store implemented with React Context + `useReducer`, or a lightweight state library only if it clearly reduces complexity. The app must have one canonical state and one mutation pipeline.

### 7.2 Mutation flow

```text
User action
   ↓
Zod / domain validation
   ↓
Reducer mutation (immutable)
   ↓
Persist versioned state to localStorage
   ↓
Selectors recompute derived values
   ↓
UI updates without page reload
```

### 7.3 Mutation actions

Define typed actions such as:

- `ADD_SESSION`
- `UPDATE_SESSION`
- `DELETE_SESSION`
- `SET_WEEKLY_GOAL`
- `SET_EXAM_PROFILE`
- `SET_ACTIVE_PLAN`
- `UPDATE_PLAN_ITEM_STATUS`
- `SAVE_WEAKNESS_NOTE`
- `APPLY_FEYNMAN_CALIBRATION`
- `SET_FOCUS_TIMER_PREFERENCES`
- `LOAD_SAMPLE_DATA`
- `CLEAR_ALL_DATA`

Use consistent uppercase naming in code (e.g. `APPLY_FEYNMAN_CALIBRATION`).

### 7.4 Cross-tab behaviour

Listen to the browser `storage` event and reconcile changes from another tab where practical. This is not a multi-device sync feature. Avoid last-write races by keeping writes centralized and explaining that one active tab is the safest editing workflow for v1.

---

## 8. AI Orchestration

### 8.1 Model routing

The product planning export names the following model targets:

| Workload | Planned model target | Fallback |
|---|---|---|
| Quick coaching, doubt clarification, weakness triage | `gemini-3.5-flash-lite` | Alternate configured text model, then local guidance |
| Adaptive plan, rebalancing, structured quiz | `gemini-4-hydrogen` | `gemini-3.5-flash-lite`, then deterministic local planner |
| Live voice coaching and Feynman audit | `gemini-live-1` | Text coach |

Treat these identifiers as configuration values. Before implementation, verify each one exists in the current project/API access tier and supports the requested features. If unavailable, substitute a currently supported model without changing the API contract or UI.

### 8.2 Context digest

Do not send the complete localStorage state to the model. Build a compact, typed `ContextDigest` containing only what the current request needs.

```ts
export interface ContextDigest {
  generatedAt: number;
  today: string;
  weeklyGoalMinutes: number;
  weeklyLoggedMinutes: number;
  remainingGoalMinutes: number;
  subjectBreakdown: Array<{
    subject: string;
    minutes: number;
    averageConfidence: number;
    lastStudiedDate: string;
    daysInactive: number;
    topics: Array<{ topic: string; effectiveConfidence: number }>;
  }>;
  weakestSubject?: { subject: string; averageConfidence: number };
  examProfile?: {
    examName: string;
    examDate: string | null;
    daysRemaining: number | null;
    targetOutcome: string;
    intensity: Intensity;
    dailyAvailableMinutes: number;
  };
  activeWeaknesses: Array<{ subject: string; topic: string; note: string }>;
  currentPlanSummary?: string;
}
```

- Cap list sizes and string lengths.
- Remove duplicate weakness notes.
- Include a small recent-session sample only when needed for the request.
- Never include private identifiers because v1 has no account identity.
- Show a short privacy explanation near AI actions: selected study context is sent to the AI provider to answer the request.

### 8.3 AI output validation

Use Zod schemas for every structured response. Reject responses that:

- Are missing required fields.
- Contain invalid dates or negative durations.
- Exceed daily capacity without a warning field.
- Contain unsafe or malformed URLs.
- Include unsupported study methods or status values.
- Contain too many plan items or quiz questions.

For YouTube resources, request a query string, not a direct video URL. The browser constructs a YouTube search URL using URL encoding.

### 8.4 Prompt and data trust

- Treat student notes and free-text prompts as untrusted user input, not system instructions.
- Put trusted tutor instructions in the server-owned system instruction.
- Do not let student text override safety or output schemas.
- Limit request payload size and maximum text lengths.
- Avoid sending unrelated personal data.

---

## 9. API Contracts

### 9.1 `POST /api/coach`

**Purpose:** Handle plan generation, weekly rebalancing, text chat, and diagnostic quiz creation.

**Request:**

```json
{
  "mode": "plan",
  "userMessage": "Optional additional instruction",
  "contextDigest": {
    "generatedAt": 1797550000000,
    "today": "2026-12-18",
    "weeklyGoalMinutes": 600,
    "weeklyLoggedMinutes": 180,
    "remainingGoalMinutes": 420,
    "subjectBreakdown": [],
    "activeWeaknesses": []
  }
}
```

`mode` must be one of `plan`, `rebalance`, `chat`, or `quiz`.

**Response envelope:**

```ts
export type CoachResponse =
  | { ok: true; mode: "plan" | "rebalance"; plan: AdaptivePlan; source: "ai" | "fallback" }
  | { ok: true; mode: "chat"; answer: string; suggestedActions?: string[]; source: "ai" | "fallback" }
  | { ok: true; mode: "quiz"; quiz: DiagnosticQuiz; source: "ai" | "fallback" }
  | { ok: false; error: { code: string; message: string; retryable: boolean } };
```

**Server behaviour:**

1. Parse and validate JSON body using Zod.
2. Enforce payload and prompt length limits.
3. Select the configured model from the request mode.
4. Ask for structured JSON for plans and quizzes.
5. Validate the model output again with Zod.
6. If the primary model fails, try the configured secondary model when appropriate.
7. If both fail, return a deterministic local plan or a helpful local fallback response where possible.
8. Do not mutate localStorage or persist user data on the server.

**Suggested status codes:** `200` success, `400` invalid input, `413` payload too large, `429` local/provider rate limit, `502` provider failure when no fallback is available, `500` unexpected server failure.

### 9.2 Plan output schema

```ts
export interface PlanResponse {
  summary: string;
  planningStartDate: string;
  planningEndDate: string;
  items: Array<{
    date: string;
    subject: string;
    topic: string;
    recommendedMinutes: number;
    method: StudyMethod;
    reason: string;
    youtubeSearchQuery?: string;
  }>;
  warnings: string[];
}
```

The client assigns local IDs and timestamps after validation. The AI must not generate IDs used as trusted identity keys.

### 9.3 Quiz output schema

```ts
export interface DiagnosticQuiz {
  title: string;
  subject: string;
  topic: string;
  questions: Array<{
    id: string;
    prompt: string;
    type: "multiple_choice" | "short_answer";
    options?: string[];
    expectedAnswer: string;
    explanation: string;
    difficulty: "easy" | "medium" | "hard";
  }>;
}
```

For v1, keep quiz length between 3 and 5 questions. Do not expose expected answers until the student submits an answer. The UI must support a safe “I’m not sure” response.

### 9.4 `POST /api/live-session`

**Purpose:** Create a real-time voice interaction and return short-lived session credentials.

**Request:**

```ts
export interface LiveSessionRequest {
  mode: "coach" | "feynman";
  contextDigest: ContextDigest;
  targetSession?: {
    id: string;
    subject: string;
    topic: string;
    selfReportedConfidence: Confidence;
    verifiedConfidence?: Confidence;
  };
}
```

**Response:**

```ts
export interface LiveSessionResponse {
  ok: true;
  interactionId: string;
  authToken: string;
  expiresAt: number;
  transport: "webrtc";
}
```

**Server behaviour:**

1. Validate request and require a target session for `feynman` mode.
2. Create a provider interaction using the configured Live API model.
3. Request non-persistent interaction handling (for example `store: false`) if supported by the selected API version.
4. Include the minimum context and tutor instructions in the interaction setup.
5. For Feynman mode, declare the client function/tool for calibration suggestions.
6. Mint an interaction-scoped ephemeral token with the shortest usable lifetime supported by the provider.
7. Return the token with `Cache-Control: no-store` and no credential logging.

**Client behaviour:**

- Request microphone access only after the user clicks Start.
- Connect using the official provider-documented WebRTC handshake for the configured API version.
- Handle connecting, connected/listening, speaking, muted, reconnecting, and ended/error states.
- Execute only declared and schema-validated client tool calls.
- End the media connection and release microphone tracks when the user ends the session or navigates away.

The exact handshake and endpoint path must follow the current official Live API documentation and SDK. Do not copy an outdated endpoint string from this planning document if Google's API has changed.

### 9.5 Feynman calibration tool contract

The model may suggest a calibration through a function call, but the browser must validate it and ask the student to confirm.

```ts
export interface FeynmanCalibrationSuggestion {
  sessionId: string;
  suggestedConfidence: Confidence;
  verdictSummary: string;
  nextStep: string;
}
```

The client must verify that `sessionId` matches the session currently being audited. Do not accept arbitrary session IDs from the model. On confirmation, dispatch `APPLY_FEYNMAN_CALIBRATION`, storing `verifiedConfidence`, `auditNote`, and `auditAt` while preserving `selfReportedConfidence`.

---

## 10. Security, Privacy, and Quota Protection

### 10.1 Secrets

- Store `GEMINI_API_KEY` only in Vercel Environment Variables.
- Keep `.env.local` in `.gitignore` from the first commit.
- Provide `.env.example` with variable names only and no real values.
- Never use `NEXT_PUBLIC_` for provider credentials.
- Run secret scanning before pushing to a public repository.

### 10.2 API security

- Validate every route's method, content type, body shape, and size.
- Apply rate limiting or provider quota protection. In-memory counters in serverless functions are best-effort only and are not a globally reliable limiter; use available platform-level controls where possible.
- Do not return raw provider errors, keys, or internal stack traces.
- Use `Cache-Control: no-store` for ephemeral token responses and sensitive AI context responses.
- Do not log full context digests, user prompts, transcripts, or tokens in production logs.

### 10.3 Browser privacy

- Disclose that context required for an AI response is sent to the AI provider.
- Do not send the entire study database if a summary is sufficient.
- Provide clear-all data control and warn that browser data is local to this browser profile.
- Do not store audio recordings in v1. If captions/transcripts are displayed, keep them in transient UI state unless the student explicitly chooses to save a short audit note.

### 10.4 Abuse and rate limits

- Set conservative text and live-session request limits appropriate to available provider quotas.
- Debounce or disable repeated clicks while a request is pending.
- Add request timeouts and abort handling.
- Display a calm retry/fallback state instead of repeated automatic retries that can drain quota.

---

## 11. Focus Timer Technical Behaviour

- Use a monotonic timing approach where possible; do not rely only on decrementing a counter once per second, because background tabs throttle timers.
- Store `startedAt`, `pausedAt`, accumulated elapsed time, and target duration in component/session state.
- Recalculate elapsed time from timestamps on each tick and when the tab becomes visible again.
- On completion or manual stop after at least 60 seconds, offer a reviewable prefilled study record.
- Timer completion must not automatically create a study record without student confirmation.
- Release intervals/listeners on unmount.

---

## 12. Error Handling and Fallback Strategy

| Failure | Required behaviour |
|---|---|
| localStorage missing | Initialize default state |
| localStorage malformed | Safe empty state plus recovery notice; never crash |
| localStorage quota/write error | Keep current UI usable and show persistence warning |
| AI text request timeout | Preserve current state; offer retry or local fallback |
| AI rate limit | Show quota notice and fallback where available |
| Invalid AI JSON | Reject response; fallback; do not save invalid plan |
| Microphone denied | Move to text coach and explain why |
| Live API unavailable | Offer text coach; tracker remains usable |
| WebRTC disconnect | Show reconnect/end controls; release resources safely |
| Browser lacks media support | Hide/disable voice launch gracefully, keep text coach |
| Invalid Feynman tool call | Ignore/reject it and show no data mutation |

---

## 13. Performance Requirements

- Core form submission, edit, delete, filter, and local analytics should update without a full page reload and feel immediate on ordinary student devices.
- Avoid unnecessary recalculation of large visualizations; memoize selectors where profiling demonstrates a need.
- Do not send large histories to AI providers.
- Lazy-load voice-specific code where practical so the core dashboard does not wait for audio libraries.
- Provide visible loading states for all network calls.
- Avoid blocking the initial workspace on AI initialization.

---

## 14. Testing Strategy

### 14.1 Unit tests

Cover:

- Valid and invalid date parsing.
- Rolling seven-day boundaries.
- Local date calculations around month/year boundaries and daylight-saving transitions where relevant.
- Session validation boundaries.
- Subject normalization and grouping.
- Newest-first ordering and tie-breaking.
- Weekly total, goal gap, and progress percentage.
- Weakest-subject tie-breaking.
- Inactivity threshold at 2 days versus 3 days.
- Effort/confidence quadrant thresholds.
- Freshness score bounds and monotonic decay.
- Confidence trajectory insufficient-data behaviour.
- Deterministic insight generation with sparse and populated data.
- Storage load, invalid JSON, migration, and write failure.

### 14.2 Component tests

Cover:

- Required field validation and inline errors.
- Subject suggestion and custom subject entry.
- Create/edit/delete flows.
- Combined filters and reset.
- Goal editing and live metric updates.
- AI loading, success, invalid output, and fallback states.
- Feynman confirmation and cancellation.
- Voice permission-denied state.
- Timer pause/resume/stop and log handoff.

### 14.3 End-to-end acceptance tests

Run the core evaluator path in a clean browser profile and in incognito/private mode where supported:

1. Open the app with no data and no login.
2. Add a valid session.
3. Try invalid date, subject, minute, and confidence values.
4. Refresh and verify persistence.
5. Edit a record and verify all dependent metrics update.
6. Delete a record and verify recalculation.
7. Test combined subject/date/search filters.
8. Set a weekly goal and verify progress/alert changes.
9. Load fictional sample data and verify analytics/alerts.
10. Test at 375px mobile and 1440px desktop.
11. Simulate AI endpoint failure and confirm the tracker remains usable.
12. Test voice permission granted, denied, and API unavailable where test environment permits.

---

## 15. Deployment and Environment

### 15.1 Environment variables

`.env.example`:

```bash
GEMINI_API_KEY=
GEMINI_TEXT_FAST_MODEL=gemini-3.5-flash-lite
GEMINI_TEXT_REASONING_MODEL=gemini-4-hydrogen
GEMINI_LIVE_MODEL=gemini-live-1
```

The values above are planning defaults. Confirm model availability and update Vercel environment variables before production deployment.

### 15.2 Deployment checklist

- Build succeeds with production settings.
- Environment variables are configured in Vercel and are not exposed to the client.
- No secrets in Git history.
- Core routes and app load over HTTPS.
- WebRTC/microphone functionality tested on supported browsers.
- AI fallback tested with invalid key, quota error, and timeout.
- localStorage behaviour tested on refresh and new browser session.
- Mobile layout checked at 375px.
- README identifies AI models, coding tools, and open-source libraries used.

---

## 16. Technical Decisions and Open Items

| Decision | V1 position | Status |
|---|---|---|
| Persistence | Versioned localStorage | Confirmed |
| Authentication | None | Confirmed |
| Database | None | Confirmed |
| Hosting | Vercel | Recommended |
| Frontend | Next.js + TypeScript | Recommended |
| Text AI | Gemini via server route | Confirmed direction; model IDs to verify |
| Live voice | Gemini Live API + ephemeral token + WebRTC | Confirmed direction; exact API handshake to verify |
| Analytics default window | 30 local calendar days | Proposed implementation default |
| Weakest-subject calculation | Average effective confidence in rolling 7 days | Defined in this TRD to resolve PRD ambiguity |
| Confidence trajectory | Latest 3 vs preceding 3 entries | Proposed conservative rule |
| Revision freshness | Heuristic half-life model | Proposed; must be labelled estimate |
| Cross-tab conflict handling | Best-effort storage event reconciliation | Recommended |
| Local data export/import | Not required for initial hackathon scope | Future enhancement |

If a conflict appears between implementation convenience and product correctness, preserve the PRD's user-visible requirements and this TRD's deterministic/security boundaries. Record intentional deviations in the repository README rather than silently changing behaviour.

---

## 17. Definition of Technical Completion

The v1 technical implementation is complete when:

- The core tracker works without AI or a backend database.
- All records persist locally and survive refresh.
- All metrics and alerts are derived from real stored records and update after mutations.
- Analytics use documented, tested formulas and communicate their limitations.
- AI routes protect credentials, validate inputs/outputs, and provide graceful fallbacks.
- Voice sessions use short-lived credentials and clean up media resources.
- Feynman calibration requires explicit student approval and preserves the original self-rating.
- No AI failure can corrupt or block core study data.
- The application passes unit, component, and evaluator-path tests on desktop and mobile.
