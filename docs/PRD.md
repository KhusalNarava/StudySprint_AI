# StudySprint AI — Product Requirements Document

**Document version:** 1.0  
**Created:** 18 December 2026  
**Product:** StudySprint AI  
**Release:** v1 — Hackathon build  
**Status:** Scope-aligned draft for implementation  
**Primary platform:** Responsive web application  

---

## 1. Executive Summary

StudySprint AI is a personalized study management and coaching application that helps students understand how they are studying, decide what to study next, and adjust their preparation as their performance changes.

It combines three connected capabilities:

1. **A dependable study system:** Students log study sessions, track goals, review history, and see accurate progress and alerts.
2. **An adaptive study coach:** The application uses the student's exam goals, available time, study history, confidence ratings, and known weaknesses to recommend what to study and how to study it. It can generate diagnostic mini-quizzes and rebalance a plan when the student falls behind.
3. **A live voice tutor:** Students can discuss doubts naturally with a voice coach that receives relevant study context. A signature 60-second Feynman Mastery Audit asks students to explain a topic and offers a confidence recalibration based on the explanation.

The central product loop is:

**Track → Analyse → Plan → Learn → Verify → Adapt.**

StudySprint AI is not intended to be another passive checklist or a generic chatbot with a study-themed interface. Its purpose is to connect a student's actual study behaviour with actionable coaching and a continuously updated plan.

For v1, the core tracker and analytics must remain functional without AI services. Student data is stored in the browser, and the application has no login or user account requirement. AI capabilities are additive and must degrade gracefully when unavailable.

## 2. Product Vision and Positioning

### 2.1 Vision

Build a personal academic companion that helps every student make better use of their study time by continuously connecting preparation activity, understanding, and next steps.

### 2.2 Product Promise

StudySprint AI should help a student answer five questions:

- What have I actually studied?
- Which subjects or topics need attention?
- What should I study next, given my exam goal and available time?
- Am I genuinely understanding what I study?
- How should my plan change when my progress or schedule changes?

### 2.3 Positioning Statement

For self-directed students preparing for school, entrance, and other examinations, StudySprint AI is a personalized study workspace that combines reliable progress tracking, evidence-informed study insights, adaptive planning, and conversational voice coaching. Unlike a static syllabus checklist or standalone AI chat, it uses the student's own study history and feedback to inform what happens next.

### 2.4 Product Principles

1. **Useful before setup:** The app opens directly into a working study workspace. Exam personalization is optional and must not block core use.
2. **Deterministic where correctness matters:** Logging, date calculations, totals, filters, charts, and alerts must not depend on an LLM.
3. **Personalized, not one-size-fits-all:** Recommendations should use the student's actual records and stated constraints.
4. **Explain recommendations:** The app should show why a topic or subject is being prioritized.
5. **Recovery over guilt:** When students fall behind, help them create a realistic recovery plan instead of showing only overdue tasks.
6. **Verify understanding:** Treat self-reported confidence as useful feedback, not proof of mastery.
7. **AI is optional infrastructure:** If AI is offline, rate-limited, or unavailable, the core product remains usable.
8. **Professional product craft:** Avoid generic AI visual tropes, clutter, fake metrics, and non-functional controls.

## 3. Problem Statement

Students frequently manage their preparation across disconnected tools: notebooks, spreadsheets, timers, YouTube playlists, exam trackers, and general-purpose AI chatbots. These tools can record activity or answer isolated questions, but they do not necessarily connect the student's history to their next study decision.

This creates several recurring problems:

- Students may spend time on a subject without noticing that their confidence or performance is not improving.
- Important topics can be neglected while students repeatedly study familiar subjects.
- Static plans become unrealistic when students miss days or their available time changes.
- Self-reported confidence can overstate actual understanding.
- Generic AI conversations often lack continuity because students must repeatedly explain their preparation context.
- Study analytics often report hours but do not translate those numbers into useful actions.

StudySprint AI addresses these problems by combining a persistent local study record, deterministic insights, adaptive planning, and contextual AI coaching.

## 4. Goals and Non-Goals

### 4.1 V1 Goals

- Deliver all six core StudySprint functions: create, persist, edit, delete, filter, and analyse study sessions.
- Provide an accurate rolling seven-calendar-day dashboard and editable weekly study goal.
- Generate live, data-driven alerts for neglected subjects and weekly goal progress.
- Provide a professional Analytics & Insights experience that goes beyond total-hour counters.
- Let students optionally configure an exam profile and generate an adaptive study plan.
- Let students regenerate the remaining weekly plan with a single recovery action.
- Provide a contextual text-based AI study coach and diagnostic mini-quizzes.
- Provide a real-time, one-to-one voice coach with captions and fallback to text coaching.
- Provide a short Feynman-style spoken mastery audit that can recommend a confidence recalibration.
- Include a focus timer that can hand completed study time into the study log, plus an exam countdown.
- Preserve the no-login, browser-persisted data model required for the hackathon build.
- Work cleanly on mobile and desktop.

### 4.2 V1 Non-Goals

The following are explicitly deferred from the hackathon release:

- Live bilateral interactive whiteboard or AI drawing on a shared canvas.
- Browser-tab control or computer-use automation.
- Error Autopsy and a persistent Mistake Vault.
- What-If study balance simulator.
- User accounts, cloud database, cross-device synchronization, or shared profiles.
- Teacher, parent, classroom, or coaching-centre portals.
- A full video-course library or proprietary lecture hosting system.
- Automated claims that the app can predict or guarantee examination scores.
- Replacing a human teacher or a full coaching programme.

These may be considered for later releases after the v1 learning loop is validated.

## 5. Target Users and Personas

### 5.1 Primary Persona — Self-Directed Exam Candidate

A student preparing for school examinations or competitive examinations such as CBSE boards, JEE, NEET, SAT, or similar exams.

**Needs:**
- A clear picture of study activity and weak areas.
- A practical plan that respects the time available each day.
- Suggestions for the next topic and the appropriate study method.
- Quick tests to check understanding.
- A way to recover after missing planned study sessions.
- A tutor that can discuss doubts without requiring the student to restate their full context.

**Pain points:**
- Unclear priorities and inconsistent routines.
- Over-studying comfortable topics and neglecting difficult ones.
- Plans that become unusable after a few missed days.
- Confusing activity with actual mastery.

### 5.2 Secondary Persona — Hackathon Evaluator

An evaluator opening the public application on a laptop or mobile device, potentially in an incognito session, without an account or pre-existing data.

**Needs:**
- Immediate access to the product.
- A fast way to populate the application with fictional sample data.
- Clear evidence that create, edit, delete, filters, calculations, alerts, and responsive states work.
- No API-key setup or login requirement.

**Success condition:** The evaluator can understand the product and verify its core functions within the first few minutes.

## 6. Product Scope and Priorities

| Priority | Capability | V1 status |
|---|---|---|
| P0 | Study log create/read/update/delete | Required |
| P0 | Local persistence and strict validation | Required |
| P0 | History filters and search | Required |
| P0 | Seven-day dashboard, weekly goal, and smart alerts | Required |
| P0 | Responsive and professional user experience | Required |
| P1 | Pro Analytics & deterministic insights | Included |
| P1 | Exam profile and adaptive plan | Included |
| P1 | One-Tap Week Rebalancer | Included |
| P1 | Contextual AI coach and diagnostic mini-quiz | Included |
| P1 | Live voice coach and Feynman Mastery Audit | Included, subject to API reliability |
| P1 | Focus timer and exam countdown | Included |
| P2 | Interactive whiteboard and browser control | Deferred |
| P2 | Mistake Vault and What-If Simulator | Deferred |
| P2 | Accounts and cloud synchronization | Deferred |

If time or API reliability becomes constrained, P0 requirements take precedence over P1 features. AI features must never compromise core tracker correctness.

## 7. Core User Experience

### 7.1 First Visit

1. Student opens the application.
2. The working StudySprint workspace appears without a sign-up wall, mandatory onboarding wizard, or marketing landing page.
3. The student can immediately log a study session or load fictional sample data.
4. The application explains that exam profile setup is optional and can be completed later.
5. The student can configure a weekly goal and, optionally, an exam profile.

### 7.2 Daily Study Workflow

1. Student opens the dashboard and reviews weekly progress and alerts.
2. Student checks the adaptive plan or selects a recommended topic.
3. Student studies using their preferred resources or the recommended learning method.
4. Student logs the session manually or uses the focus timer and logs elapsed time.
5. Student records confidence from 1 to 5.
6. The dashboard, analytics, and alerts update immediately.
7. When useful, the student asks the AI coach for help or takes a diagnostic mini-quiz.
8. Feedback can be saved as a weakness or applied to the plan.

### 7.3 Recovery Workflow

1. Student notices that they have missed planned sessions or fallen behind their weekly goal.
2. Student selects **I Fell Behind / Rebalance My Week**.
3. StudySprint compiles the remaining days, available study time, goal gap, neglected subjects, and current weak areas.
4. The AI generates a realistic Recovery Sprint plan.
5. Student reviews and applies the new plan.
6. The prior plan should not be silently overwritten; the student should be able to identify that the current plan is a rebalanced version.

### 7.4 Feynman Mastery Workflow

1. Student selects **Verify Mastery** from a study record or the voice coach.
2. The app identifies the selected topic and starts a short spoken audit, targeting approximately 60 seconds.
3. The tutor asks the student to explain the topic in their own words and may ask one or two probing questions.
4. The AI returns a suggested verified-confidence level, a short explanation, and a next step.
5. The student reviews the suggestion and explicitly chooses whether to apply it.
6. If applied, the record is updated with the verified confidence and audit note; the original self-reported confidence remains available for comparison.
7. Analytics and adaptive recommendations recalculate from the updated record.

## 8. Functional Requirements

### 8.1 F1 — Add Study Entry

The student must be able to create a study record with the following fields:

| Field | Requirement |
|---|---|
| Date | Required; local calendar date; defaults to today |
| Subject | Required; trimmed text, 1–60 characters; support existing-subject suggestions and custom subjects |
| Topic | Optional; trimmed text, up to 100 characters |
| Minutes studied | Required positive integer, 1–1440 |
| Confidence | Required integer from 1 to 5 |

**Validation requirements:**

- Reject blank subject values.
- Reject blank, non-numeric, zero, negative, decimal, or greater-than-1440 minute values.
- Reject confidence values outside 1–5.
- Reject future dates.
- Reject impossible calendar dates, such as 30 February.
- Reject dates earlier than the supported product history boundary (initially 1 January 2020).
- Show clear, field-level inline validation messages.
- Do not use browser alert popups for validation.
- Normalize subject matching so variations in capitalization do not create duplicate subject categories.

**Acceptance criteria:**

- A valid session can be saved without a page reload.
- An invalid session cannot be saved.
- The user can see which field needs correction and why.
- The saved record appears in history and updates all relevant derived metrics immediately.

### 8.2 F2 — Saved History and Persistence

- Persist study records in browser `localStorage` using a versioned application state key.
- Display history in newest-first order, sorting by session date descending and creation timestamp descending as a tie-breaker.
- Preserve records across refreshes and normal browser restarts, subject to the browser's local storage lifecycle.
- Provide a **Load Sample Data** control using fictional data only.
- Provide a **Clear All** action with an explicit confirmation step.
- The empty state should explain how to add the first study entry.

**Acceptance criteria:**

- Refreshing the application does not remove saved records.
- The newest record appears first.
- Sample data populates charts, subject history, and at least one useful alert without using real personal information.
- Clearing data requires confirmation and leaves the application in a clean empty state.

### 8.3 F3 — Edit and Delete

- Students can edit any saved record.
- Editing must apply the same validation rules as creating a record.
- Students can delete a saved record.
- Delete actions should provide clear feedback and, where practical, an undo opportunity.
- Any change must immediately recalculate totals, charts, weakest subject, goal progress, analytics, and alerts.

**Acceptance criteria:**

- Editing a session changes the displayed record and all dependent metrics without reloading the page.
- Deleting a session removes it from history and recalculates all dependent values.
- Invalid edits are rejected without corrupting the existing saved record.

### 8.4 F4 — History Filters and Search

Provide:

- Subject filter with an All option.
- Date range filters with From and To dates.
- Live text search matching subject and topic.
- Combined AND filtering across active filters.
- A matching-record count.
- A one-click Reset Filters action.
- A helpful empty state when no records match.

**Acceptance criteria:**

- All selected filters apply simultaneously.
- Reset Filters restores the full history.
- Search updates as the student types.
- Filters do not modify or delete saved records.

### 8.5 F5 — Weekly Goal and Dashboard

- Provide an editable weekly study-hours goal.
- Default goal: 10 hours.
- Valid goal range: greater than 0 and no more than 168 hours.
- Display total study time in the last seven local calendar days.
- Display study time per subject.
- Display the weakest subject based on average recorded confidence.
- Display progress toward the weekly goal, including logged time, target time, and percentage.
- Display an exam countdown when an exam date has been configured.

**Date semantics:** The seven-day window is today plus the six preceding local calendar days. Do not substitute a Monday-to-Sunday week. Use local calendar date handling to avoid timezone drift.

**Weakest-subject rule:** Use the lowest average confidence among subjects with recorded sessions in the evaluation window. Resolve ties deterministically: fewer total study minutes first, then the oldest most-recently-studied date. If there is insufficient data, show an explicit unavailable/empty state rather than inventing a weakest subject.

**Acceptance criteria:**

- The weekly total includes sessions from today and the preceding six calendar days, and excludes sessions from seven or more days ago.
- Changing the weekly goal immediately updates the progress display and goal-gap alert.
- Study time per subject uses the same date window as the weekly total.
- Dashboard values update immediately after add, edit, or delete operations.

### 8.6 F6 — Smart Alerts

The dashboard must show data-driven alerts that react to study-record and goal changes.

**Alert A — Subject inactivity**

- Identify subjects whose most recent study session was at least three local calendar days ago.
- Display the subject and number of days since the last session.
- Clear the alert as soon as a new session places that subject within the previous two calendar days.

**Alert B — Weekly goal gap**

- Calculate the remaining minutes needed to reach the weekly goal.
- When the target is unmet, display the remaining hours/minutes.
- When the target is met or exceeded, display a goal-achieved state and the actual logged amount.

**Alert C — Low-confidence nudge (secondary)**

- When the weakest subject's average confidence is at or below 2.5, surface a concise revision suggestion.
- Where available, provide a direct path to the Adaptive Plan or AI Coach.

**Acceptance criteria:**

- Alerts update immediately after every add, edit, delete, or goal change.
- Date-based alert calculations use local calendar dates.
- Alert language reflects actual stored data.
- No alert or metric is hardcoded as if it were live student data.

## 9. Analytics and Insights Requirements

The Analytics & Insights area should feel like a professional analytical workspace, not a page containing only a few generic charts. All core analytics must be computed locally and deterministically.

### 9.1 Effort vs. Confidence Matrix

Plot subject-level study time against average confidence.

The matrix should identify four interpretable categories:

- **Effort Trap:** Relatively high study time with low confidence; may indicate that the current learning method is not working.
- **Neglected Risk:** Relatively low study time with low confidence; likely needs attention.
- **Stronghold:** High study time with high confidence; maintain through appropriate revision.
- **High Efficiency:** Lower study time with high confidence; may offer an opportunity to reallocate time.

The exact high/low thresholds must be defined once in the Analytics Specification and applied consistently. The UI must explain that the quadrant is a planning aid, not a definitive measure of ability.

### 9.2 Revision Freshness / Memory Decay Estimate

- Show a 0–100 freshness estimate for each subject.
- Use time since the last session and latest confidence as inputs.
- Lower confidence should result in faster estimated freshness decay; higher confidence should decay more slowly.
- Highlight subjects whose freshness is declining and offer a revision action.
- Label the result as an estimate, not a measured memory-retention score or scientifically precise prediction.

The exact decay formula and parameter values must be specified in the Analytics Specification before implementation.

### 9.3 Confidence Trajectory

- Show whether subject confidence is improving, flat, or declining across recent sessions.
- Show a numeric delta when there is enough data to calculate a meaningful comparison.
- Avoid presenting a trend when there are too few sessions; show an insufficient-data state instead.
- Session-duration effectiveness comparisons may be included only when there are enough observations to support them.

The comparison window and minimum sample size must be specified in the Analytics Specification.

### 9.4 Deterministic Insight Cards

Generate two or three concise insight cards from actual local data, such as:

- A subject receiving a large share of weekly study time while maintaining high confidence.
- A low-confidence subject that has not been studied recently.
- A subject receiving substantial time without corresponding confidence improvement.
- A realistic suggestion to shift a portion of available study time toward a neglected subject.

**Requirements:**

- Insights must be generated from actual stored records and deterministic rules.
- Each insight must explain which data triggered it.
- Do not invent causal conclusions or claim that a study method has been proven ineffective from insufficient data.
- If there is insufficient data, show a useful empty state or explain what additional records are needed.

## 10. Adaptive AI Study Coach Requirements

### 10.1 Optional Exam Profile

Students may configure or update:

| Field | Requirement |
|---|---|
| Target exam | Exam or academic goal name |
| Exam date | Optional date; used for countdown and planning horizon |
| Target outcome | Optional score, percentile, grade, or other exam-specific target with its unit |
| Preparation intensity | Steady, Moderate, or Intensive |
| Daily available time | Available study minutes per day |
| Known weaknesses | Optional subject/topic notes |

Exam profile setup must remain optional. A student who skips it can still use the tracker and analytics.

### 10.2 Personalized Plan Generation

The AI coach should receive a compact context summary derived from local data, including:

- Weekly study hours and goal gap.
- Subject-level time and average confidence.
- Neglected subjects and days inactive.
- Lowest-confidence subjects and topics.
- Recent saved weaknesses and quiz feedback.
- Exam profile, target outcome, exam date, and daily time capacity where configured.

The plan should:

- Prioritize topics using the student's actual records and stated constraints.
- Provide a day-by-day plan for a defined planning horizon.
- Give a recommended duration for each task.
- Explain why each task is recommended.
- Suggest an appropriate learning method.
- Provide a YouTube search query when video learning is useful.
- Avoid fabricating direct video URLs or claiming that a resource has been verified when it has not.
- Allow the student to mark planned tasks complete.
- Allow the student to regenerate or revise the plan when new information is available.

### 10.3 Method Matching

Use confidence as one signal for choosing the study method:

| Confidence | Default study approach |
|---|---|
| 1–2 | Rebuild the concept, use a clear explanation, then complete guided examples |
| 3 | Targeted practice on weak areas and focused problem drills |
| 4–5 | Timed recall, mixed practice, speed checks, and revision |

These are defaults, not rigid rules. The AI should also consider exam format, topic difficulty, recent quiz results, and student preferences when that information exists.

### 10.4 Contextual AI Study Coach

- Provide a conversational coaching interface within the product.
- Use a compact snapshot of the student's actual StudySprint context in relevant requests.
- Support study-strategy questions, topic doubt clarification, weakness triage, and plan adjustments.
- Generate diagnostic mini-quizzes of approximately 3–5 questions when requested or recommended.
- Provide answer feedback and explanations after the student responds.
- Offer explicit actions to save a newly identified weakness or apply a suggested plan change.
- Avoid silently modifying the student's records based solely on free-form AI text.

### 10.5 One-Tap Week Rebalancer

Provide an action labelled **I Fell Behind** or **Rebalance My Week**.

It must consider:

- Remaining days in the current rolling seven-day planning window.
- Weekly goal gap.
- Daily study capacity.
- Neglected subjects.
- Weakest subjects/topics.
- Current plan tasks that have not been completed.

The result should be a realistic Recovery Sprint plan, with a summary of what changed and why. It should avoid simply moving every overdue task into the next day or exceeding the student's stated daily capacity without warning.

The student must review and apply the rebalanced plan. A fallback local priority plan should be available when AI generation fails.

### 10.6 AI Output and Reliability Requirements

- Use structured outputs for plans and quizzes wherever possible.
- Validate AI responses before rendering or saving them.
- Do not trust model-generated calculations when deterministic code can calculate the value.
- Clearly distinguish AI recommendations from verified facts.
- On timeout, API error, or rate limit, show a clear status and preserve the student's existing data and plan.
- Where possible, use a fallback model and then a local rule-based plan or coaching suggestion.
- Never show a broken or endless loading state when an AI request fails.

## 11. Live Voice Coach and Feynman Mastery Audit

### 11.1 Live Voice Coach

- Start a one-to-one spoken coaching session from a clear user action.
- Seed the session with relevant StudySprint context, not the complete raw local data store.
- Support natural spoken questions and responses.
- Support interruption/barge-in where the Live API permits it.
- Show clear connection states: connecting, listening, speaking, and disconnected/error.
- Provide live captions or transcript text so the experience remains understandable when audio cannot be heard.
- Provide Mute and End Session controls.
- Do not retain or store audio recordings as a product feature in v1.

### 11.2 Feynman Mastery Audit

- The audit should take approximately 60 seconds and be launched from a study record or the voice coach.
- The tutor asks the student to explain the selected topic without simply reading a prewritten explanation back to them.
- The tutor may ask one or two follow-up questions to probe understanding.
- The result must include a suggested verified-confidence score, a concise rationale, and a recommended next action.
- The audit must not silently overwrite self-reported confidence.
- The student must confirm **Apply Calibration** before the verified-confidence value is saved.
- Preserve the original self-reported confidence so the student can compare self-assessment with the audit result.
- If there is insufficient topic context to assess mastery, the tutor should ask the student to clarify the topic rather than guess.

### 11.3 Voice Fallback

If microphone access is denied, the browser does not support the required media capability, the network fails, or the Live API is rate-limited:

- Explain the issue in plain language.
- Offer the text-based AI coach as the immediate fallback.
- Do not discard the selected topic or relevant study context.
- Keep the rest of the application fully functional.

## 12. Utility Features

### 12.1 Focus Timer

- Offer preset durations of 25, 45, and 60 minutes, plus a custom duration.
- Support start, pause, resume, and reset.
- Track actual elapsed time rather than assuming the full preset was completed.
- On completion, or when stopped after at least one minute, offer **Log This Session**.
- Pre-fill the study-entry form with the current date, elapsed minutes, and selected subject/topic where available.
- The user must be able to review the entry before saving.

### 12.2 Exam Countdown

- Display a countdown when an exam date is configured.
- Use local date semantics.
- If no exam date is configured, do not display a fabricated countdown; offer optional exam-profile setup instead.

## 13. Data, Privacy, and Trust Requirements

### 13.1 Data Ownership and Storage

- V1 student data is stored in the student's browser using local storage.
- No login or student account is required.
- No application database is required for student study records in v1.
- The application must explain that clearing browser site data can remove locally stored progress.
- Cross-device synchronization is not part of v1.

### 13.2 AI Context Sharing

- Only send the minimum relevant context required for a coaching or voice request.
- Do not send the entire raw local database when a compact digest is sufficient.
- Use a stateless server-side gateway to protect the Gemini API key.
- Never expose API keys in frontend bundles, public repositories, screenshots, or demo recordings.
- Do not place private student records in fictional sample data or public demonstration assets.

### 13.3 Data Controls

- Provide a visible way to clear local data.
- Provide clear messaging when sample data is loaded.
- The student must confirm before applying AI confidence calibration or overwriting a study plan.
- The app should avoid making guaranteed score, rank, or retention claims.

### 13.4 Sample Data

All demo data, screenshots, and recording examples must be fictional. Sample data should be designed to demonstrate a populated dashboard, subject comparisons, a low-confidence topic, and an inactivity alert.

## 14. UX, Visual Design, Accessibility, and Responsive Behaviour

The PRD defines quality standards, not a fixed wireframe, layout, colour palette, or typography choice. The design team or coding agent may choose the visual direction, provided these requirements are satisfied.

### 14.1 Workspace-First UX

- Open directly into the working study workspace.
- Make the primary action to log a study session easy to find.
- Make weekly progress and important alerts understandable without navigating through multiple screens.
- Keep exam-profile setup optional and non-blocking.
- Integrate the AI coach and voice coach into the same product experience rather than presenting them as disconnected widgets.

### 14.2 Visual Quality

- Establish a clear hierarchy between primary metrics, primary actions, alerts, and secondary details.
- Use restrained, consistent colour and typography systems.
- Use tabular numerals for hours, percentages, dates, and timers.
- Use consistent iconography rather than emoji-based navigation or KPI labels.
- Avoid neon or highly saturated gradients, glowing neon borders, heavy glassmorphism, decorative AI sparkles, and nested card clutter. Soft ambient gradients, noise, layered surfaces and purposeful motion are allowed.
- Ensure data visualizations have readable labels, clear units, useful tooltips, and deliberate empty states.
- All controls must be functional; no fake metrics or decorative buttons presented as working features.

### 14.3 Responsive Requirements

- Full feature parity from 375px mobile width to 1440px+ desktop width.
- Zero horizontal page overflow at 375px.
- Minimum 44×44px touch targets for primary interactive controls.
- Charts must remain readable and interactive on mobile.
- Wide history layouts should adapt to mobile cards or another usable pattern rather than clipping content.

### 14.4 Required UI States

Every major module must support:

1. Empty state.
2. Loading state.
3. Populated/active state.
4. Validation or error state.
5. Degraded/offline/AI-unavailable state where relevant.

Use clear inline feedback and non-blocking status messages. Do not rely on browser alert popups.

## 15. Non-Functional Requirements

### 15.1 Reliability

- Core study tracking must work without a network connection after the application has loaded, subject to browser storage availability.
- Core calculations must be deterministic and testable.
- AI failures must not corrupt saved study data.
- Invalid AI output must not be saved as a plan or quiz.

### 15.2 Performance

- Local create, edit, delete, filter, and analytics updates should feel immediate and must not require a page reload.
- AI requests must show a visible loading state and support cancellation or safe recovery where feasible.
- Avoid sending unnecessary historical data to AI services.

### 15.3 Compatibility

- Support current mainstream desktop and mobile browsers with local storage and the required web media capabilities.
- Voice capability should be feature-detected; the rest of the product must remain usable without microphone support.

### 15.4 Security

- Keep provider credentials server-side only.
- Validate and constrain request payloads before forwarding them to an AI provider.
- Apply rate limiting or another practical quota-protection measure to public AI endpoints.
- Do not expose internal errors, environment variables, or credentials to the client.

### 15.5 Accessibility

- Provide keyboard-accessible forms and controls.
- Associate form fields with labels and inline validation messages.
- Do not rely on colour alone to communicate alert severity or chart meaning.
- Ensure sufficient text contrast and visible focus states.
- Provide captions/transcripts for voice interactions where supported.

## 16. Success Measures and Acceptance Gates

Because v1 does not use an application database or analytics backend, success should be evaluated primarily through functional tests and observed product behaviour rather than hidden user tracking.

### 16.1 Core Product Acceptance

- A new student can open the app and log a valid session without creating an account.
- Invalid entries are rejected with field-level messages.
- Records persist after refresh.
- History is newest first and supports edit, delete, filters, and search.
- Seven-day totals obey the exact local-calendar window.
- Goal progress, charts, weakest subject, and alerts update after every relevant data change.
- The app works at 375px mobile width and 1440px+ desktop width without horizontal overflow.
- Sample data is fictional and demonstrates the product clearly.

### 16.2 Analytics Acceptance

- Every chart and insight is derived from actual stored records or explicit sample data.
- The matrix, freshness meter, confidence trajectory, and insight cards handle insufficient data safely.
- All metric definitions and thresholds are documented in the Analytics Specification.

### 16.3 AI Acceptance

- A configured student can generate an adaptive plan using their profile and study context.
- The plan explains why tasks were recommended and respects daily capacity or clearly flags when the goal is infeasible.
- The Rebalancer generates a revised plan for the remaining days without silently overwriting the previous plan.
- The text coach and mini-quiz use relevant student context.
- AI failure produces a clear fallback and does not break the core app.

### 16.4 Voice Acceptance

- The student can start and end a voice session where supported.
- The session receives relevant context from the student's profile and study history.
- Connection states and captions are visible.
- Voice failure offers text coaching.
- A Feynman audit returns a suggested calibration and rationale.
- No confidence value changes until the student confirms the calibration.

### 16.5 Hackathon Readiness

- The application is usable in a fresh browser session without login.
- A fictional sample dataset can be loaded in one action.
- All required core functions are demonstrable on desktop and mobile.
- Public source code contains no secrets.
- README and submission materials accurately disclose the AI tools, models, and libraries actually used.
- Demonstration material contains no real personal information.
- The official hackathon rubric and submission requirements are checked independently before submission.

## 17. Risks and Mitigations

| Risk | Impact | Mitigation |
|---|---|---|
| Core tracking is built around AI calls | Tracker fails when API is unavailable | Keep all core functions deterministic and local |
| Scope expands into whiteboard/browser automation | Core functionality and polish are delayed | Keep interactive whiteboard and browser control out of v1 |
| Self-reported confidence is mistaken for mastery | Recommendations may be misleading | Preserve self-reported score and make Feynman calibration an explicit additional signal |
| LLM returns invalid schedules or quizzes | Broken UI or misleading advice | Validate structured responses and provide deterministic fallback |
| Exam syllabus or resources are outdated | Incorrect study recommendations | Label recommendations appropriately; add a verified exam knowledge layer in a future release |
| API quota or latency limits voice/coach usage | AI experience becomes unavailable | Rate-limit, provide status messages, and fall back to text or local planning |
| Local storage is cleared or unavailable | Student progress is lost | Explain local-only storage and consider export/import backup in a future release |
| Analytics thresholds are undefined | Inconsistent metrics | Define canonical formulas in a separate Analytics Specification before implementation |
| Mobile charts and history are cramped | Poor usability on phones | Include mobile-specific visualization and history states in QA |

## 18. Dependencies

- A supported modern browser with local storage.
- A frontend application and static hosting/deployment platform.
- A secure serverless gateway for AI requests.
- Access to the selected Gemini text and Live API models, subject to current availability, model names, and project quotas.
- Microphone and WebRTC support for live voice coaching.
- A defined exam profile and a minimal initial set of supported exam labels.
- A separate Analytics Specification that defines formulas, thresholds, and insufficient-data handling.
- A separate Technical Requirements Document that defines data structures, API contracts, provider integration, and error handling.

## 19. Open Decisions Before or During Implementation

The following decisions should be recorded before their related feature is finalized:

1. **Initial supported exams:** Which exams should appear as suggested options at launch? The profile should still allow a custom exam name.
2. **Target outcome format:** How should score, percentile, grade, or rank targets be represented across different exams?
3. **Planning horizon:** Should the standard adaptive plan cover one day, seven days, or a configurable period? The Rebalancer specifically covers the remaining current week.
4. **Syllabus grounding:** Which verified syllabus sources will be used for the first supported exam profiles? Until this exists, the coach must not imply that its topic priority list is an authoritative official syllabus.
5. **Analytics formulas:** What exact freshness decay function, quadrant thresholds, confidence trend windows, and minimum sample sizes will be used?
6. **Confidence semantics:** Is the displayed weakest subject based on self-reported confidence, verified confidence when available, or a weighted combination? The initial dashboard rule is average recorded confidence; the Analytics Specification should define how verified confidence is incorporated.
7. **Plan application:** Should the student apply an entire generated plan or select individual tasks? The UI should avoid silent replacement.
8. **Voice transcript storage:** The current v1 direction is not to store audio recordings. Decide whether text audit summaries should be retained locally and for how long.
9. **Backup/export:** Whether to include JSON export/import in v1 or defer it to a maintenance release.

## 20. Version Roadmap

### V1 — Hackathon Build

- StudySprint Core (F1–F6).
- Pro Analytics & deterministic insights.
- Optional exam profile.
- Adaptive study planner.
- One-Tap Week Rebalancer.
- Contextual AI Study Coach and diagnostic mini-quizzes.
- Live 1-on-1 Voice Coach.
- 60-Second Feynman Mastery Audit.
- Focus Timer and Exam Countdown.
- Browser-local persistence and no-login entry.

### V1.x — Reliability and Learning Quality

- Export/import local study data.
- More robust exam-specific syllabus and resource grounding.
- Improved quiz history and topic-level mastery tracking.
- Better confidence calibration using repeated quiz and audit evidence.
- More detailed plan-completion and plan-effectiveness analysis.

### V2 — Expanded Learning Environment

- Live interactive whiteboard with student and AI drawing.
- Visual step-by-step problem solving.
- Error Autopsy and Mistake Vault.
- What-If study balance simulator.
- Optional accounts and secure cloud synchronization, if permitted by product and hackathon constraints.
- Broader exam coverage and curated, verified study-resource catalogues.

## 21. Glossary

| Term | Meaning |
|---|---|
| Study session | A saved record of time spent studying a subject/topic |
| Confidence | Student's self-reported understanding rating from 1 to 5 |
| Verified confidence | An additional confidence estimate suggested after an assessment such as the Feynman audit |
| Adaptive plan | A study schedule generated using the student's goals, constraints, and study evidence |
| Recovery Sprint | A revised plan for the remaining week after the student falls behind |
| Context snapshot | A compact summary of relevant student data provided to an AI request |
| Revision freshness | A heuristic estimate of how recently a subject has been revisited, not a direct measurement of memory |
| Feynman Mastery Audit | A short teach-it-back assessment in which the student explains a topic verbally and receives feedback |

---

## Appendix A — Relationship to Supporting Documents

This PRD defines **what the product must do and why**. It intentionally does not lock down component-level implementation, exact API schemas, or exact visual layouts.

The supporting documentation should define:

- **TRD.md:** Technology choices, data structures, storage schema, APIs, serverless routes, provider integration, security, and failure handling.
- **ARCHITECTURE.md:** System boundaries, module responsibilities, data flow, and AI orchestration.
- **ANALYTICS_SPEC.md:** Canonical mathematical definitions, thresholds, formulas, and edge cases for every insight and metric.
- **UI_UX_CONSTITUTION.md:** Visual craft standards, interaction patterns, responsive behaviour, and design-system rules without prescribing one fixed layout.
- **QA_MATRIX.md:** Test cases mapped to every requirement and acceptance criterion in this PRD.
- **TASKS.md:** Phased implementation plan and task dependencies.
- **README.md:** Product overview, setup instructions, feature list, acknowledgements, and accurate disclosure of tools and libraries used.
- **VIDEO_SCRIPT.md:** Hackathon demonstration flow and narration, aligned with the official submission time limit.

**Source alignment note:** This PRD consolidates the StudySprint AI concept and the latest v1 scope decisions from the supplied Gemini conversation export. Where the source material did not define a formula or product rule precisely, the item is explicitly recorded as an open decision rather than silently treated as settled.
