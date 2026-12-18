# StudySprint AI: Conflict Resolution Log (Gate 0)

Written 2026-12-18 by Gita after reading SPEC.md, PRD, TRD and UI/UX in full, and the official IAIB problem statement.

Resolution order: (1) IAIB rules, (2) PRD on function and flows, (3) TRD on technical structure, (4) UI/UX on visual craft.

| # | Mismatch | Resolution | Winner |
|---|---|---|---|
| 1 | Weekly goal unit. PRD says hours (default 10, 0 to 168). TRD and SPEC store minutes (default 600, 1 to 10080). | Store integer minutes. Show and enter hours (decimals allowed, rounded to whole minutes). Default 10 h = 600 min. | PRD (display), TRD (storage). Equivalent. |
| 2 | Document order. SPEC lists PRD, TRD, UI/UX, SPEC. The owner's order puts IAIB rules first. | Follow the owner's order. | Owner |
| 3 | "Weakest subject". IAIB says "lowest recorded confidence". PRD and TRD say lowest average effective confidence in the 7-day window. | Use the average (PRD, TRD). Also show the lowest single rating as a second line, so both readings are visible. Flagged for the owner. | PRD, with an IAIB-safe display |
| 4 | Alert wording. IAIB shows example strings with "Science" and "7 hours". | **Overridden by the owner (see Final Decisions D2).** Alerts are 100% computed from stored data for any subject and any gap. Nothing is hardcoded. | Owner |
| 5 | Date window. All four documents agree. | Today plus the 6 previous local days. Parse dates from year, month and day numbers only. Never `new Date('YYYY-MM-DD')`. | All agree |
| 6 | Delete. PRD says feedback and undo where practical. UI/UX says confirm, then undo where practical. | Delete at once and show an Undo message for 8 seconds. Clear All and Remove Sample Data ask first. | PRD |
| 7 | Sample data label. TRD's `StudySession` has no sample flag, but the docs require clear labels. | Sample records get ids that start with `sample_`. History shows a "Sample" badge. A banner offers Remove Sample Data. No schema change. | TRD schema kept |
| 8 | Sample data and real data. Docs do not say what happens if real records exist. | Ask before adding samples to existing data. Sample dates are made relative to today so alerts and the 6-day/7-day edge always show. | New rule, within PRD |
| 9 | `.env.example`. TRD lists model IDs. The owner wants the key blank. | `GEMINI_API_KEY=` blank. The three model variables carry the owner-supplied IDs from Final Decisions D3, with a comment to re-verify before Phase 3 use. No secret is ever in the file. | Owner, IAIB |
| 10 | Gemini model IDs and the live voice handshake. TRD marks them unverified planning targets. | The owner supplied December 2026 IDs and the handshake (Final Decisions D3). They are recorded here as given. They are not used in Phases 1 and 2. The Phase 3 builder re-checks them against the provider's docs before coding. | Owner |
| 11 | Server routes. IAIB allows no backend for the core. TRD needs serverless routes for AI. | Core has no server. The two stateless routes (`/api/coach`, `/api/live-session`) arrive in Phase 3 only. They need the owner's Vercel sign-in and a Gemini key. | IAIB |
| 12 | Phase order. SPEC puts Analytics in Phase 3, the Timer in Phase 6 and AI in Phases 4 and 5. | **Numbering follows the owner:** Phases 1 and 2 are the whole deterministic core (F1 to F6, analytics, insights, timer, countdown, `buildContextDigest()`). Phase 3 is the AI layer. No AI routes in Phases 1 and 2. | Owner |
| 13 | Missing Analytics Spec. PRD names a separate file that was not provided. | TRD section 6 is the Analytics Spec. Gaps are filled below. | TRD |
| 14 | Gaps in analytics rules: insufficient data for the matrix, and which insight cards. | Matrix needs at least 2 sessions per subject and at least 2 subjects, else "Developing / not enough data". Insight cards, by priority: (1) neglected low-confidence subject, (2) Effort Trap, (3) large time share with high confidence, (4) goal gap with a realistic shift. Max 3 cards, each shows its numbers. | TRD, extended |
| 15 | Subject names. Docs say "normalize" but not how. | `subjectKey` = trimmed, spaces collapsed, lower-cased. Display name is the first spelling used. | New rule, within PRD |
| 16 | Confidence input. UI/UX says no accidental default. | Five choices, none pre-selected. Required. | UI/UX |
| 17 | Action list. TRD adds `SET_FOCUS_TIMER_PREFERENCES`. | Use the TRD set, which includes the SPEC set. | TRD |
| 18 | Integer minutes. QA-05 is conditional. | Integers only, 1 to 1440 (PRD). | PRD |
| 19 | Voice, whiteboard. Whiteboard, browser control, Mistake Vault and What-If are deferred in all four documents. | Not built. Voice is v1 in the docs but is the last and first-to-cut item. | All agree |

## Facts found
- Official deadline: Dec 19, 2026, 11:59 PM IST. Live link must work until Dec 27. Video 2 to 3 minutes.
- Scoring: 36 for the six core features, 12 correct results, 12 solves the problem, 12 design and mobile, 10 code and repo, 13 video, 5 extras.
- The tools on this PC: Node 24.22.1, npm 11.19.1 (use `cmd /c npm`), Git 2.56. About 3.3 GB memory free.

---

# Final Decisions (owner, 2026-12-18). These win over any row above.

## D1. Kept as decided
- Local integer date parsing from year, month and day numbers. Never `new Date("YYYY-MM-DD")`.
- Weekly goal stored as integer minutes, shown and entered in hours.
- Single-entry delete is instant, with an 8-second Undo toast. A confirm dialog is only for Clear All (and Remove Sample Data).
- Sample entries have ids that start with `sample_` and dates relative to today.

## D2. Smart alerts (F6) are fully dynamic and offline
- No alert text hardcodes a subject name or an hour count. The official example strings are not stored anywhere in the code.
- **Inactivity alert:** for every subject whose last session is at least 3 local calendar days ago, show one alert built from that subject's name and its real day count. It disappears the moment a new session brings the gap under 3 days.
- **Weekly gap alert:** built from the live goal and the live 7-day total. Shows the remaining time in hours and minutes. When the goal is met or passed, it shows a goal-reached message with the real logged time.
- **Low-confidence nudge** (secondary, from the PRD): shown when the weakest subject's average is 2.5 or lower.
- The calculation lives in pure functions in `lib/analytics.ts`. It uses no network, no timers and no AI. It never waits and never fails.
- **Action hook:** each alert card has one real action in Phases 1 and 2: "Log a session" (opens the entry form with the subject prefilled). The card also has a typed slot (`alertActions`) where Phase 3 adds "Fix in Adaptive Plan" and "Ask Coach". Nothing is rendered for an action that does not exist yet. There are no dead and no disabled placeholder buttons.

## D3. Architecture: deterministic core plus adaptive AI layer
- **Core** (F1 to F6, Pro Analytics, Insights, Focus Timer, Countdown) is the ground truth. It runs 100% in the browser with `localStorage`, no login, no database.
- **AI layer** (Phase 3) sits on top. It reads a compact JSON context digest and generates method-matched plans, runs the One-Tap "I Fell Behind" Week Rebalancer, and runs the 1-on-1 Live Voice Coach and the 60-Second Feynman Audit. The audit writes a calibrated confidence back to `localStorage` only after the student confirms. Dashboard metrics and alerts then update at once.
- **Phases 1 and 2 must provide:**
  - `lib/context-digest.ts` with a pure `buildContextDigest(state, today)` selector. It returns the TRD `ContextDigest`: 7-day totals, neglected subjects, weakest subject, exam profile, active weaknesses. It has capped list sizes and string lengths, and unit tests.
  - Clean UI hooks for Phase 3 (the `alertActions` slot, a typed place for the plan and coach panels). No dead buttons in the meantime.
- **Secrets:** zero secrets in GitHub or in client JavaScript. `.env.local` stays git-ignored locally. In production, `GEMINI_API_KEY` lives only in Vercel Environment Variables and is read only inside the stateless Next.js routes `/api/coach` and `/api/live-session`.
- **Model IDs supplied by the owner (December 2026). The Phase 3 builder re-checks them against the provider's docs first:**
  - Plan and Rebalancer: `gemini-4-hydrogen`, with `thinking_level: "low"` for fast structured JSON.
  - Fast text coach and fallback: `gemini-3.5-flash-lite`.
  - Live Voice and Feynman Audit: `gemini-live-1` through the Live Interactions API (`v1beta`) over WebRTC, using short-lived ephemeral tokens minted server-side at `/v1beta/interactions/{id}/auth_tokens`, with `store: false` and `Cache-Control: no-store`. Do not use `gemini-4-live` for WebRTC.
- **Fallbacks:** if the key is missing or a call returns 429, show local deterministic guidance and a local plan. The tracker is never affected.
- **YouTube:** never create raw YouTube video URLs. Return search queries only. The browser builds the search link.

## D4. Still open for the owner
- The age of the person who owns the Gemini key (and the AWS account). The AI service rules stay with the key owner.
- The "weakest subject" reading: average (docs) vs lowest single rating. The dashboard shows the average first and the lowest single rating as a second line.

## D5. Clarifications after independent testing (Gita, 2026-12-18)
- **Every alert card, including "goal reached", has exactly one real action in Phases 1 and 2: "Log a session"** (T1b finding 1). The goal-reached card has no subject, so the form opens without a subject. `lib/alerts.ts` is fixed in item A5, and the expected-fail test in `tests/boundary-analytics/alerts.test.ts` becomes a normal passing test.
- **Insights empty state:** `insightsEmptyReason(...).needed` is the minimum total (3). When `have >= needed` and there are still no cards, the screen says "Nothing stands out yet", not "log more sessions".
- **Trajectory:** one-session subjects are hidden from the trajectory list. 2 to 5 sessions show "Building baseline".
- **Goal-gap action** has no subject (a gap is not one subject). Inactivity and low-confidence actions pass the subject so the form opens with it filled in.
- **Accepted behaviours from T1 (no change):** minute text such as "+45" and "045" is accepted as 45; "45.0" and "1e3" are rejected; hours text with a comma is rejected; one corrupt stored session sends the whole saved state to recovery (empty state plus a kept copy).

## D6. Stored data limits and clean-up (fix round 1, Gita, 2026-12-18)
- **Session cap: 5000 entries per browser** (`MAX_STORED_SESSIONS` in `lib/schemas.ts`). It is far above real use (about 14 years at one entry a day) and keeps History and the 5 MB browser store fast. When the cap blocks a new entry the form stays open with a calm message: "This browser already holds 5000 entries ... Delete some older entries in History, then add this one again. Nothing you typed has been lost." Loading sample data adds only what fits. A saved list over the cap is treated like any other invalid stored data (recovery path).
- **Future dates in saved data.** On load, a saved session may be dated up to one day after local today (a device moved to an earlier time zone sees its own newest entry as "tomorrow"). A saved session dated two or more days after local today goes to the recovery path (a fresh start and one kept copy), the same as other invalid data. The entry form, edits and Undo (`RESTORE_SESSION`) stay strict: no future date at all.
- **Direction and control characters** (bidi override and isolate marks, C0 and C1 controls other than ordinary spacing) are removed from subject and topic text when it is entered. Saved sessions that still contain them take the recovery path.
- **Clear All** also removes the running timer from `sessionStorage` (`studysprint_timer_v1`) and starts a timer that is on screen again. Open Undo messages are closed by Clear All and Remove sample data.
- **Clear All in another tab** (fix round 2): when this tab hears the saved data was removed, it closes its open messages (so Undo cannot bring entries back), removes its own saved timer and starts the timer view again.
- **Microphone** stays off (`Permissions-Policy: microphone=()`) until the voice coach ships. The Phase 3 voice change sets `microphone=(self)`.
- **One action name:** "Log a session" is the button, the dialog title and the wording of the empty states. Every alert card keeps its own "Log a session" action (D2, D5): one real action per alert, no dead buttons.
