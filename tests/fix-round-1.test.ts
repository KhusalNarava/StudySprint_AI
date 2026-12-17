// Fix round 1, group 1 and 2, library level: R1-02, S1-01, S1-03, S1-04, S1-05, ExamProfileSchema message.
import { describe, expect, it } from "vitest";
import {
  MAX_STORED_SESSIONS,
  makeSubjectKey,
  normalizeSubjectText,
  parseStoredState,
  validateExamProfile,
  validateStudyEntry,
} from "@/lib/schemas";
import { RECOVERY_KEY, STORAGE_KEY, clearState, createInitialState, loadState } from "@/lib/storage";
import { isSessionLimitReached, reduce } from "@/lib/store";
import { TIMER_STORAGE_KEY, describeElapsed, formatClockMs } from "@/lib/timer";
import { isDateRangeBackwards } from "@/lib/date";
import { makeMemoryStorage, makeSession } from "./helpers";

const NOW = new Date(2026, 11, 18, 12, 0, 0);
const TODAY = "2026-12-18";

function manySessions(count: number) {
  return Array.from({ length: count }, (_, i) => makeSession({ id: `m${i}`, date: "2026-12-10" }));
}

describe("RESTORE_SESSION and the future (R1-02)", () => {
  it("refuses a session dated tomorrow and leaves the state object unchanged", () => {
    const state = createInitialState();
    const tomorrow = makeSession({ id: "t", date: "2026-12-19" });
    expect(reduce(state, { type: "RESTORE_SESSION", session: tomorrow }, NOW)).toBe(state);
    expect(reduce(state, { type: "ADD_SESSION", session: tomorrow }, NOW)).toBe(state);
  });

  it("still restores a session dated today", () => {
    const state = createInitialState();
    const today = makeSession({ id: "t", date: TODAY });
    expect(reduce(state, { type: "RESTORE_SESSION", session: today }, NOW).sessions).toHaveLength(1);
  });
});

describe("Clear All and the timer key (R1-01, S1-01)", () => {
  it("clearState removes the sessionStorage timer even when localStorage is unavailable", () => {
    window.sessionStorage.setItem(TIMER_STORAGE_KEY, "{}");
    expect(clearState(makeMemoryStorage({ [STORAGE_KEY]: "{}", [RECOVERY_KEY]: "x" })).ok).toBe(true);
    expect(window.sessionStorage.getItem(TIMER_STORAGE_KEY)).toBeNull();
  });
});

describe("Session cap (S1-03, D6)", () => {
  it("ADD_SESSION and RESTORE_SESSION at the cap return the same state", () => {
    const full = { ...createInitialState(), sessions: manySessions(MAX_STORED_SESSIONS) };
    expect(isSessionLimitReached(full)).toBe(true);
    const extra = makeSession({ id: "extra", date: TODAY });
    expect(reduce(full, { type: "ADD_SESSION", session: extra }, NOW)).toBe(full);
    expect(reduce(full, { type: "RESTORE_SESSION", session: extra }, NOW)).toBe(full);
  });

  it("one below the cap still accepts an entry", () => {
    const almost = { ...createInitialState(), sessions: manySessions(MAX_STORED_SESSIONS - 1) };
    const next = reduce(almost, { type: "ADD_SESSION", session: makeSession({ id: "last", date: TODAY }) }, NOW);
    expect(next.sessions).toHaveLength(MAX_STORED_SESSIONS);
  });

  it("LOAD_SAMPLE_DATA adds only what fits", () => {
    const nearly = { ...createInitialState(), sessions: manySessions(MAX_STORED_SESSIONS - 2) };
    const sample = [1, 2, 3].map((n) => makeSession({ id: `sample_${n}`, date: TODAY }));
    expect(reduce(nearly, { type: "LOAD_SAMPLE_DATA", sessions: sample }, NOW).sessions).toHaveLength(MAX_STORED_SESSIONS);
  });

  it("loading 5001 stored sessions takes the recovery path", () => {
    const raw = JSON.stringify({ ...createInitialState(), sessions: manySessions(MAX_STORED_SESSIONS + 1) });
    const storage = makeMemoryStorage({ [STORAGE_KEY]: raw });
    expect(loadState(storage, NOW).source).toBe("recovered");
  });
});

describe("Future dates in stored data (S1-04)", () => {
  const stateWith = (date: string) => ({ ...createInitialState(), sessions: [makeSession({ date })] });

  it("parseStoredState accepts today and tomorrow (time-zone margin) and refuses the day after", () => {
    expect(parseStoredState(stateWith(TODAY), TODAY)).not.toBeNull();
    expect(parseStoredState(stateWith("2026-12-19"), TODAY)).not.toBeNull();
    expect(parseStoredState(stateWith("2026-12-20"), TODAY)).toBeNull();
  });

  it("loadState uses the given clock, keeps one recovery copy and starts fresh", () => {
    const raw = JSON.stringify(stateWith("2026-12-20"));
    const storage = makeMemoryStorage({ [STORAGE_KEY]: raw });
    const result = loadState(storage, NOW);
    expect(result.source).toBe("recovered");
    expect(result.state.sessions).toHaveLength(0);
    expect(storage.data.get(RECOVERY_KEY)).toBe(raw);
    // The same data is fine two days later.
    expect(loadState(makeMemoryStorage({ [STORAGE_KEY]: raw }), new Date(2026, 11, 19, 9, 0, 0)).source).toBe("loaded");
  });

  it("a stored session dated tomorrow loads, but the form and Undo still refuse tomorrow", () => {
    const raw = JSON.stringify(stateWith("2026-12-19"));
    const loaded = loadState(makeMemoryStorage({ [STORAGE_KEY]: raw }), NOW);
    expect(loaded.source).toBe("loaded");
    const tomorrow = makeSession({ id: "t2", date: "2026-12-19" });
    expect(reduce(createInitialState(), { type: "RESTORE_SESSION", session: tomorrow }, NOW).sessions).toHaveLength(0);
    expect(validateStudyEntry({ date: "2026-12-19", subject: "A", minutes: "5", confidence: 3 }, TODAY).ok).toBe(false);
  });
});

describe("Direction and control characters (S1-05)", () => {
  it("normalizeSubjectText strips bidi overrides, isolates and control characters", () => {
    expect(normalizeSubjectText("\u202Egnp.exe")).toBe("gnp.exe");
    expect(normalizeSubjectText("nul\u0000byte")).toBe("nulbyte");
    expect(normalizeSubjectText("a\u2066b\u2069c\u200Fd\u007Fe")).toBe("abcde");
    expect(normalizeSubjectText("  Math \t\n ematics ")).toBe("Math ematics");
    expect(makeSubjectKey("\u202EPhysics")).toBe("physics");
  });

  it("the entry form schema cleans subject and topic and still refuses a subject of only hidden characters", () => {
    const ok = validateStudyEntry(
      { date: TODAY, subject: "\u202EPhys\u0000ics", topic: "Wa\u2067ves", minutes: "30", confidence: 3 },
      TODAY,
    );
    expect(ok).toEqual({ ok: true, data: expect.objectContaining({ subject: "Physics", topic: "Waves" }) });
    const empty = validateStudyEntry({ date: TODAY, subject: "\u202E\u0000", minutes: "30", confidence: 3 }, TODAY);
    expect(empty).toEqual({ ok: false, errors: { subject: "Enter a subject." } });
  });

  it("stored sessions that still hold such characters take the recovery path", () => {
    for (const change of [{ subject: "\u202Egnp", subjectKey: "gnp" }, { topic: "x\u0000y" }]) {
      const state = { ...createInitialState(), sessions: [makeSession(change)] };
      expect(parseStoredState(state, TODAY)).toBeNull();
    }
  });
});

describe("Exam name message", () => {
  it("says to enter a name when the exam is on and the name is empty", () => {
    const profile = { ...createInitialState().examProfile, enabled: true, examName: "   ", examDate: "2027-01-10" };
    expect(validateExamProfile(profile)).toEqual({ ok: false, errors: { examName: "Enter a name for the exam." } });
  });

  it("reports the name message together with another wrong field", () => {
    const profile = { ...createInitialState().examProfile, enabled: true, examName: "", examDate: "nope" };
    const result = validateExamProfile(profile);
    expect(result).toEqual({
      ok: false,
      errors: { examName: "Enter a name for the exam.", examDate: "Enter a real exam date (YYYY-MM-DD)." },
    });
  });
});

describe("Helpers moved out of the views (R1-08)", () => {
  it("isDateRangeBackwards compares two real date keys", () => {
    expect(isDateRangeBackwards("2026-12-18", "2026-12-17")).toBe(true);
    expect(isDateRangeBackwards("2026-12-17", "2026-12-17")).toBe(false);
    expect(isDateRangeBackwards("2026-12-17", "2026-12-18")).toBe(false);
    expect(isDateRangeBackwards("", "2026-12-18")).toBe(false);
    expect(isDateRangeBackwards("2026-02-30", "2026-01-01")).toBe(false);
  });

  it("formatClockMs rounds a countdown up and elapsed time down", () => {
    expect(formatClockMs(1_500, "up")).toBe("00:02");
    expect(formatClockMs(1_500)).toBe("00:01");
    expect(formatClockMs(1_500_000, "nearest")).toBe("25:00");
  });

  it("describeElapsed writes whole seconds", () => {
    expect(describeElapsed(42_900)).toBe("42 s");
    expect(describeElapsed(1_500_000)).toBe("25 min");
    expect(describeElapsed(723_000)).toBe("12 min 3 s");
  });
});

describe("Security headers (S1-02)", () => {
  it("every path gets nosniff, referrer, framing and permissions rules", async () => {
    const { default: config } = await import("../next.config");
    const rules = await config.headers?.();
    expect(rules).toHaveLength(1);
    expect(rules?.[0].source).toBe("/:path*");
    const byKey = Object.fromEntries((rules?.[0].headers ?? []).map((header) => [header.key, header.value]));
    expect(byKey["X-Content-Type-Options"]).toBe("nosniff");
    expect(byKey["Referrer-Policy"]).toBe("strict-origin-when-cross-origin");
    expect(byKey["X-Frame-Options"]).toBe("DENY");
    expect(byKey["Content-Security-Policy"]).toContain("frame-ancestors 'none'");
    expect(byKey["Content-Security-Policy"]).not.toContain("script-src");
    expect(byKey["Permissions-Policy"]).toBe("camera=(), geolocation=(), payment=(), microphone=(self)");
  });
});
