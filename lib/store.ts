// Pure state reducer. Source: docs/TRD.md section 7 and SPEC.md section 8.
// Every update is immutable. An invalid action returns the SAME state object, so
// a rejected edit can never corrupt a saved record and callers can detect "no change".
// The React context and hook wrapper arrive in a later item.

import { isFutureDate, todayLocalKey } from "./date";
import {
  AdaptivePlanSchema,
  FocusTimerStateSchema,
  MAX_NOTE_LENGTH,
  MAX_PLAN_HISTORY,
  MAX_STORED_SESSIONS,
  MAX_WEAKNESS_NOTES,
  PreferencesSchema,
  StudySessionSchema,
  WeaknessNoteSchema,
  ExamProfileSchema,
  WeeklyGoalMinutesSchema,
  ConfidenceSchema,
  makeSubjectKey,
  normalizeSubjectText,
  validateStudyEntry,
} from "./schemas";
import type { StudyEntryData } from "./schemas";
import { createInitialState } from "./storage";
import type {
  AdaptivePlan,
  AdaptivePlanItem,
  Confidence,
  ExamProfile,
  FocusTimerState,
  StudySession,
  StudySprintState,
  WeaknessNote,
} from "./types";

export { makeSubjectKey, normalizeSubjectText } from "./schemas";

export const SAMPLE_ID_PREFIX = "sample_";

/** True when no more entries fit (CONFLICT_LOG D6). The entry form shows a calm message instead of saving. */
export function isSessionLimitReached(state: Pick<StudySprintState, "sessions">): boolean {
  return state.sessions.length >= MAX_STORED_SESSIONS;
}

export type StudyAction =
  | { type: "ADD_SESSION"; session: StudySession }
  | { type: "UPDATE_SESSION"; sessionId: string; patch: Partial<StudySession> }
  | { type: "DELETE_SESSION"; sessionId: string }
  | { type: "RESTORE_SESSION"; session: StudySession }
  | { type: "SET_WEEKLY_GOAL"; minutes: number }
  | { type: "SET_EXAM_PROFILE"; profile: ExamProfile }
  | { type: "SET_ACTIVE_PLAN"; plan: AdaptivePlan }
  | {
      type: "UPDATE_PLAN_ITEM_STATUS";
      planId: string;
      itemId: string;
      status: AdaptivePlanItem["status"];
    }
  | { type: "SAVE_WEAKNESS_NOTE"; note: WeaknessNote }
  | {
      type: "APPLY_FEYNMAN_CALIBRATION";
      sessionId: string;
      confidence: Confidence;
      note: string;
      auditAt: number;
    }
  | { type: "SET_FOCUS_TIMER_PREFERENCES"; patch: Partial<FocusTimerState> }
  | { type: "SET_PREFERENCES"; patch: Partial<StudySprintState["preferences"]> }
  | { type: "LOAD_SAMPLE_DATA"; sessions: StudySession[] }
  | { type: "REMOVE_SAMPLE_DATA" }
  | { type: "CLEAR_ALL_DATA" };

export function isSampleSession(session: Pick<StudySession, "id">): boolean {
  return session.id.startsWith(SAMPLE_ID_PREFIX);
}

// Not a security token. Only needs to be unique inside one browser's saved data.
export function generateId(): string {
  if (typeof crypto !== "undefined" && typeof crypto.randomUUID === "function") {
    return crypto.randomUUID();
  }
  return `id_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 10)}`;
}

// Builds a stored record from validated form data.
export function createSession(entry: StudyEntryData, id: string, now: Date = new Date()): StudySession {
  const subject = normalizeSubjectText(entry.subject);
  const time = now.getTime();
  return {
    id,
    date: entry.date,
    subject,
    subjectKey: makeSubjectKey(subject),
    topic: entry.topic.trim(),
    minutes: entry.minutes,
    selfReportedConfidence: entry.confidence,
    createdAt: time,
    updatedAt: time,
  };
}

// Normalizes the derived text fields, then checks the record against the same
// rules as the entry form (no future date) and the stored-record schema.
function checkedSession(session: StudySession, todayKey: string): StudySession | null {
  const subject = typeof session.subject === "string" ? normalizeSubjectText(session.subject) : "";
  const candidate: StudySession = {
    ...session,
    subject,
    subjectKey: makeSubjectKey(subject),
    topic: typeof session.topic === "string" ? session.topic.trim() : session.topic,
  };
  const parsed = StudySessionSchema.safeParse(candidate);
  if (!parsed.success || isFutureDate(parsed.data.date, todayKey)) return null;
  return parsed.data;
}

function sameContent(a: WeaknessNote, b: WeaknessNote): boolean {
  return (
    makeSubjectKey(a.subject) === makeSubjectKey(b.subject) &&
    a.topic.trim().toLowerCase() === b.topic.trim().toLowerCase() &&
    a.note.trim().toLowerCase() === b.note.trim().toLowerCase()
  );
}

function replaceSession(state: StudySprintState, next: StudySession): StudySprintState {
  return {
    ...state,
    sessions: state.sessions.map((session) => (session.id === next.id ? next : session)),
  };
}

function updatePlanItem(
  plan: AdaptivePlan,
  itemId: string,
  status: AdaptivePlanItem["status"],
): AdaptivePlan {
  return {
    ...plan,
    items: plan.items.map((item) => (item.id === itemId ? { ...item, status } : item)),
  };
}

function reduceUpdateSession(
  state: StudySprintState,
  sessionId: string,
  patch: Partial<StudySession>,
  now: Date,
): StudySprintState {
  const existing = state.sessions.find((session) => session.id === sessionId);
  if (!existing || typeof patch !== "object" || patch === null) return state;

  // id, createdAt, updatedAt and subjectKey are never editable from a patch.
  const entry = validateStudyEntry(
    {
      date: patch.date ?? existing.date,
      subject: patch.subject ?? existing.subject,
      topic: patch.topic ?? existing.topic,
      minutes: patch.minutes ?? existing.minutes,
      confidence: patch.selfReportedConfidence ?? existing.selfReportedConfidence,
    },
    todayLocalKey(now),
  );
  if (!entry.ok) return state;

  const has = (key: keyof StudySession) => Object.prototype.hasOwnProperty.call(patch, key);
  const candidate: StudySession = {
    ...existing,
    date: entry.data.date,
    subject: entry.data.subject,
    subjectKey: makeSubjectKey(entry.data.subject),
    topic: entry.data.topic,
    minutes: entry.data.minutes,
    selfReportedConfidence: entry.data.confidence,
    verifiedConfidence: has("verifiedConfidence") ? patch.verifiedConfidence : existing.verifiedConfidence,
    auditNote: has("auditNote") ? patch.auditNote : existing.auditNote,
    auditAt: has("auditAt") ? patch.auditAt : existing.auditAt,
    updatedAt: now.getTime(),
  };
  const parsed = StudySessionSchema.safeParse(candidate);
  return parsed.success ? replaceSession(state, parsed.data) : state;
}

function reduceSaveWeaknessNote(state: StudySprintState, note: WeaknessNote): StudySprintState {
  const parsed = WeaknessNoteSchema.safeParse(note);
  if (!parsed.success) return state;
  const next = parsed.data;
  const notes = state.examProfile.weaknessNotes;

  let merged: WeaknessNote[];
  if (notes.some((existing) => existing.id === next.id)) {
    merged = notes.map((existing) => (existing.id === next.id ? next : existing));
  } else {
    const duplicate =
      next.resolvedAt === undefined &&
      notes.some((existing) => existing.resolvedAt === undefined && sameContent(existing, next));
    if (duplicate) return state;
    merged = [...notes, next];
  }
  // Bounded: the oldest saved notes are dropped first.
  const bounded = merged.length > MAX_WEAKNESS_NOTES ? merged.slice(merged.length - MAX_WEAKNESS_NOTES) : merged;
  return { ...state, examProfile: { ...state.examProfile, weaknessNotes: bounded } };
}

function reduceCalibration(
  state: StudySprintState,
  action: Extract<StudyAction, { type: "APPLY_FEYNMAN_CALIBRATION" }>,
): StudySprintState {
  const existing = state.sessions.find((session) => session.id === action.sessionId);
  if (!existing) return state;
  const confidence = ConfidenceSchema.safeParse(action.confidence);
  const note = typeof action.note === "string" ? action.note.trim() : "";
  const validAt = Number.isInteger(action.auditAt) && action.auditAt >= 0;
  if (!confidence.success || note.length > MAX_NOTE_LENGTH || !validAt) return state;
  // selfReportedConfidence is never touched.
  return replaceSession(state, {
    ...existing,
    verifiedConfidence: confidence.data,
    auditNote: note,
    auditAt: action.auditAt,
  });
}

function reduceSetActivePlan(state: StudySprintState, plan: AdaptivePlan): StudySprintState {
  const parsed = AdaptivePlanSchema.safeParse(plan);
  if (!parsed.success) return state;
  const next = parsed.data;
  const previous = state.activePlan;
  const history = previous && previous.id !== next.id ? [previous, ...state.planHistory] : state.planHistory;
  return {
    ...state,
    activePlan: next,
    planHistory: history.filter((item) => item.id !== next.id).slice(0, MAX_PLAN_HISTORY),
  };
}

function reduceLoadSample(state: StudySprintState, sessions: StudySession[], now: Date): StudySprintState {
  if (!Array.isArray(sessions)) return state;
  const todayKey = todayLocalKey(now);
  const seen = new Set(state.sessions.map((session) => session.id));
  const added: StudySession[] = [];
  for (const session of sessions) {
    if (state.sessions.length + added.length >= MAX_STORED_SESSIONS) break;
    const checked = checkedSession(session, todayKey);
    if (!checked || seen.has(checked.id)) continue;
    seen.add(checked.id);
    added.push(checked);
  }
  if (added.length === 0) return state;
  return {
    ...state,
    sessions: [...state.sessions, ...added],
    preferences: { ...state.preferences, hasLoadedSampleData: true },
  };
}

export function reduce(
  state: StudySprintState,
  action: StudyAction,
  now: Date = new Date(),
): StudySprintState {
  switch (action.type) {
    case "ADD_SESSION":
    case "RESTORE_SESSION": {
      const checked = checkedSession(action.session, todayLocalKey(now));
      if (isSessionLimitReached(state)) return state;
      if (!checked || state.sessions.some((session) => session.id === checked.id)) return state;
      return { ...state, sessions: [...state.sessions, checked] };
    }
    case "UPDATE_SESSION":
      return reduceUpdateSession(state, action.sessionId, action.patch, now);
    case "DELETE_SESSION": {
      if (!state.sessions.some((session) => session.id === action.sessionId)) return state;
      return { ...state, sessions: state.sessions.filter((session) => session.id !== action.sessionId) };
    }
    case "SET_WEEKLY_GOAL": {
      const goal = WeeklyGoalMinutesSchema.safeParse(action.minutes);
      return goal.success ? { ...state, weeklyGoalMinutes: goal.data } : state;
    }
    case "SET_EXAM_PROFILE": {
      const profile = ExamProfileSchema.safeParse(action.profile);
      return profile.success ? { ...state, examProfile: profile.data } : state;
    }
    case "SET_ACTIVE_PLAN":
      return reduceSetActivePlan(state, action.plan);
    case "UPDATE_PLAN_ITEM_STATUS": {
      const statusOk = ["planned", "completed", "skipped"].includes(action.status);
      if (!statusOk) return state;
      const inActive = state.activePlan?.id === action.planId;
      const inHistory = state.planHistory.some((plan) => plan.id === action.planId);
      if (!inActive && !inHistory) return state;
      return {
        ...state,
        activePlan:
          state.activePlan && inActive ? updatePlanItem(state.activePlan, action.itemId, action.status) : state.activePlan,
        planHistory: state.planHistory.map((plan) =>
          plan.id === action.planId ? updatePlanItem(plan, action.itemId, action.status) : plan,
        ),
      };
    }
    case "SAVE_WEAKNESS_NOTE":
      return reduceSaveWeaknessNote(state, action.note);
    case "APPLY_FEYNMAN_CALIBRATION":
      return reduceCalibration(state, action);
    case "SET_FOCUS_TIMER_PREFERENCES": {
      const next = FocusTimerStateSchema.safeParse({ ...state.focusTimer, ...action.patch });
      return next.success ? { ...state, focusTimer: next.data } : state;
    }
    case "SET_PREFERENCES": {
      const next = PreferencesSchema.safeParse({ ...state.preferences, ...action.patch });
      return next.success ? { ...state, preferences: next.data } : state;
    }
    case "LOAD_SAMPLE_DATA":
      return reduceLoadSample(state, action.sessions, now);
    case "REMOVE_SAMPLE_DATA": {
      if (!state.sessions.some(isSampleSession)) return state;
      return {
        ...state,
        sessions: state.sessions.filter((session) => !isSampleSession(session)),
        preferences: { ...state.preferences, hasLoadedSampleData: false },
      };
    }
    case "CLEAR_ALL_DATA":
      return createInitialState();
    default:
      return state;
  }
}
