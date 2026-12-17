// S1 security probes: hostile values in localStorage, sessionStorage and the URL hash.
// Each test feeds a value an attacker or a broken browser could leave behind, and checks
// the app code gives a safe state (or null) without throwing, freezing or polluting prototypes.

import { afterEach, describe, expect, it } from "vitest";
import { historyHref, readSubjectFromHash } from "@/components/analytics/history-link";
import { resolveViewId } from "@/components/shell/views";
import { buildContextDigest } from "@/lib/context-digest";
import { MAX_STORED_SESSIONS, makeSubjectKey } from "@/lib/schemas";
import { RECOVERY_KEY, STORAGE_KEY, clearState, createInitialState, loadState } from "@/lib/storage";
import { TIMER_STORAGE_KEY, parseStoredTimer } from "@/lib/timer";
import { makeMemoryStorage, makeSession } from "../helpers";

const NOW = 1_797_000_000_000;

function prototypeIsClean(): void {
  const probe: Record<string, unknown> = {};
  for (const key of ["polluted", "isAdmin", "x"]) {
    expect(probe[key]).toBeUndefined();
    expect(Object.prototype.hasOwnProperty.call(Object.prototype, key)).toBe(false);
  }
  expect(Object.getPrototypeOf(probe)).toBe(Object.prototype);
}

function validJson(overrides: Record<string, unknown> = {}): Record<string, unknown> {
  return { ...createInitialState(), ...overrides } as unknown as Record<string, unknown>;
}

function load(raw: string) {
  const storage = makeMemoryStorage({ [STORAGE_KEY]: raw });
  const result = loadState(storage);
  return { result, storage };
}

afterEach(() => {
  prototypeIsClean();
});

describe("loadState with hostile localStorage", () => {
  it("malformed JSON gives a fresh state, a notice and exactly one recovery copy", () => {
    for (const raw of ["{", "undefined", "NaN", "\u0000", "{'a':1}", "[1,2,", "\uFEFF{}"]) {
      const { result, storage } = load(raw);
      expect(result.source).toBe("recovered");
      expect(result.state.sessions).toEqual([]);
      expect(storage.data.get(RECOVERY_KEY)).toBe(raw);
      expect([...storage.data.keys()].sort()).toEqual([STORAGE_KEY, RECOVERY_KEY].sort());
    }
  });

  it("non-object JSON values are rejected", () => {
    for (const raw of ["null", "1", "true", '"x"', "[]", "[{}]"]) {
      const { result } = load(raw);
      expect(result.source).toBe("recovered");
    }
  });

  it("a 4 MB value is rejected quickly", () => {
    const raw = JSON.stringify(validJson({ examProfile: { ...createInitialState().examProfile, examName: "A".repeat(4_000_000) } }));
    const started = performance.now();
    const { result } = load(raw);
    expect(result.source).toBe("recovered");
    expect(performance.now() - started).toBeLessThan(3000);
  });

  it("a nested depth bomb never throws", () => {
    const depth = 100_000;
    const bomb = "[".repeat(depth) + "]".repeat(depth);
    for (const raw of [bomb, `{"schemaVersion":1,"sessions":${bomb}}`]) {
      expect(() => load(raw)).not.toThrow();
      expect(load(raw).result.source).toBe("recovered");
    }
  });

  it("__proto__ and constructor.prototype keys do not pollute and are not kept", () => {
    const session = JSON.stringify(makeSession({ id: "p1", date: "2026-12-10" }));
    const pollutedSession = session.replace(/^\{/, '{"__proto__":{"isAdmin":true},"constructor":{"prototype":{"polluted":1}},');
    const raw = `{"__proto__":{"polluted":1},"constructor":{"prototype":{"x":1}},${JSON.stringify(
      validJson({ sessions: [] }),
    ).slice(1)}`.replace('"sessions":[]', `"sessions":[${pollutedSession}]`);
    const { result } = load(raw);
    expect(result.source).toBe("loaded");
    const loaded = result.state as unknown as Record<string, unknown>;
    expect(Object.prototype.hasOwnProperty.call(loaded, "__proto__")).toBe(false);
    expect(Object.getPrototypeOf(loaded)).toBe(Object.prototype);
    const first = result.state.sessions[0] as unknown as Record<string, unknown>;
    expect(Object.prototype.hasOwnProperty.call(first, "__proto__")).toBe(false);
    expect(first.isAdmin).toBeUndefined();
    expect(Object.prototype.hasOwnProperty.call(first, "constructor")).toBe(false);
  });

  it("wrong types, negative and huge minutes, bad confidence and bad ids are rejected", () => {
    const bad = [
      { minutes: -5 },
      { minutes: 0 },
      { minutes: 1e308 },
      { minutes: "30" },
      { minutes: 30.5 },
      { minutes: null },
      { selfReportedConfidence: 0 },
      { selfReportedConfidence: 9 },
      { date: "2026-02-30" },
      { date: "<script>" },
      { date: "2019-12-31" },
      { id: "" },
      { id: "i".repeat(101) },
      { subject: "S".repeat(61) },
      { subject: 42 },
      { subjectKey: "not-derived" },
      { createdAt: -1 },
    ];
    for (const patch of bad) {
      const raw = JSON.stringify(validJson({ sessions: [{ ...makeSession(), ...patch }] }));
      expect(load(raw).result.source, JSON.stringify(patch).slice(0, 60)).toBe("recovered");
    }
  });

  it("weekly goal, preferences and focus timer with hostile values are rejected", () => {
    const bad = [
      { weeklyGoalMinutes: -1 },
      { weeklyGoalMinutes: 1e9 },
      { weeklyGoalMinutes: "600" },
      { preferences: { hasLoadedSampleData: "yes", analyticsWindowDays: 30 } },
      { preferences: { hasLoadedSampleData: false, analyticsWindowDays: 100_000 } },
      { focusTimer: { presetMinutes: -25 } },
      { focusTimer: { presetMinutes: 25, selectedSubject: "x".repeat(61) } },
      { schemaVersion: 2 },
      { schemaVersion: "1" },
      { planHistory: new Array(11).fill(null) },
    ];
    for (const patch of bad) {
      expect(load(JSON.stringify(validJson(patch))).result.source, JSON.stringify(patch).slice(0, 60)).toBe("recovered");
    }
  });

  it("a hostile examProfile (huge strings, bad dates, too many notes) is rejected", () => {
    const base = createInitialState().examProfile;
    const bad = [
      { examName: "E".repeat(101) },
      { targetOutcome: "T".repeat(10_000) },
      { examDate: "9999-99-99" },
      { examDate: "tomorrow" },
      { examDate: 20261218 },
      { intensity: "<b>max</b>" },
      { dailyAvailableMinutes: Number.MAX_SAFE_INTEGER },
      { enabled: "true" },
      { enabled: true, examName: "" },
      {
        weaknessNotes: Array.from({ length: 51 }, (_, i) => ({
          id: `n${i}`, subject: "M", topic: "", note: "n", source: "student", createdAt: 1,
        })),
      },
    ];
    for (const patch of bad) {
      const raw = JSON.stringify(validJson({ examProfile: { ...base, ...patch } }));
      expect(load(raw).result.source, JSON.stringify(patch).slice(0, 60)).toBe("recovered");
    }
  });

  it("hostile text that is within limits loads as plain data", () => {
    const subject = '<img src=x onerror=alert(1)>';
    const raw = JSON.stringify(
      validJson({
        sessions: [makeSession({ subject, topic: '"><script>alert(1)</script>' })],
        examProfile: { ...createInitialState().examProfile, enabled: true, examName: "javascript:alert(1)", examDate: "2999-01-01" },
      }),
    );
    const { result } = load(raw);
    expect(result.source).toBe("loaded");
    expect(result.state.sessions[0].subject).toBe(subject);
  });

  it("a stored list at the session cap loads without freezing and the AI digest stays capped (S1-03)", () => {
    const sessions = Array.from({ length: MAX_STORED_SESSIONS }, (_, i) =>
      makeSession({ id: `bulk${i}`, subject: `Subject ${i % 500}`, date: "2026-12-10" }),
    );
    const raw = JSON.stringify(validJson({ sessions }));
    const started = performance.now();
    const { result } = load(raw);
    const loadMs = performance.now() - started;
    expect(result.source).toBe("loaded");
    expect(result.state.sessions).toHaveLength(MAX_STORED_SESSIONS);
    expect(loadMs).toBeLessThan(15_000);
    const digest = buildContextDigest(result.state, "2026-12-18", new Date(NOW));
    expect(JSON.stringify(digest).length).toBeLessThan(20_000);
  }, 60_000);

  it("a stored list over the session cap goes to the recovery path (S1-03)", () => {
    const sessions = Array.from({ length: MAX_STORED_SESSIONS + 1 }, (_, i) => makeSession({ id: `over${i}`, date: "2026-12-10" }));
    const { result, storage } = load(JSON.stringify(validJson({ sessions })));
    expect(result.source).toBe("recovered");
    expect(result.state.sessions).toHaveLength(0);
    expect(storage.data.has(RECOVERY_KEY)).toBe(true);
  });
  
  it("future-dated stored sessions go to the recovery path and keep one copy (S1-04)", () => {
    const raw = JSON.stringify(validJson({ sessions: [makeSession({ date: "2999-12-31" })] }));
    const { result, storage } = load(raw);
    expect(result.source).toBe("recovered");
    expect(result.state.sessions).toHaveLength(0);
    expect(storage.data.get(RECOVERY_KEY)).toBe(raw);
  });

  it("a getItem that throws gives a safe state", () => {
    const storage = {
      getItem: () => {
        throw new Error("SecurityError");
      },
      setItem: () => {},
      removeItem: () => {},
    };
    expect(loadState(storage).source).toBe("empty");
  });
});

describe("Clear all", () => {
  it("removes the state, the recovery copy and the saved timer, and leaves other keys alone (S1-01)", () => {
  window.sessionStorage.setItem(TIMER_STORAGE_KEY, "{}");
    const storage = makeMemoryStorage({ [STORAGE_KEY]: "{}", [RECOVERY_KEY]: "old", other: "kept" });
    expect(clearState(storage)).toEqual({ ok: true });
    expect(storage.data.has(STORAGE_KEY)).toBe(false);
    expect(storage.data.has(RECOVERY_KEY)).toBe(false);
    expect(storage.data.get("other")).toBe("kept");
    expect(window.sessionStorage.getItem(TIMER_STORAGE_KEY)).toBeNull();
  });
});

describe("parseStoredTimer with hostile sessionStorage values", () => {
  const good = { phase: "running", targetMs: 1_500_000, startedAtMs: NOW, accumulatedMs: 0, pausedAtMs: null };

  it("accepts a valid running timer", () => {
    expect(parseStoredTimer(JSON.stringify(good))).not.toBeNull();
  });

  it("rejects every hostile value", () => {
    const bad: unknown[] = [
      { ...good, targetMs: -1 },
      { ...good, targetMs: 0 },
      { ...good, targetMs: 1e15 },
      { ...good, targetMs: 1_500_001 },
      { ...good, accumulatedMs: -1 },
      { ...good, accumulatedMs: 2_000_000 },
      { ...good, startedAtMs: -5 },
      { ...good, startedAtMs: 1e300 },
      { ...good, startedAtMs: "now" },
      { ...good, phase: "exploded" },
      { ...good, phase: "paused" },
      { ...good, phase: "idle" },
      { ...good, extra: 1 },
      [good],
      null,
      42,
    ];
    for (const value of bad) {
      expect(parseStoredTimer(JSON.stringify(value)), JSON.stringify(value)).toBeNull();
    }
    for (const raw of ["NaN", "{", "", "x".repeat(1001), '{"__proto__":{"polluted":1},"phase":"idle","targetMs":60000,"startedAtMs":null,"accumulatedMs":0,"pausedAtMs":null}']) {
      expect(parseStoredTimer(raw)).toBeNull();
    }
    expect(parseStoredTimer(null)).toBeNull();
    expect(parseStoredTimer(undefined)).toBeNull();
  });

  it("a startedAt in the future is kept but never adds negative or extra time", async () => {
    const { elapsedMs } = await import("@/lib/timer");
    const future = parseStoredTimer(JSON.stringify({ ...good, startedAtMs: NOW + 86_400_000 }));
    expect(future).not.toBeNull();
    expect(elapsedMs(future!, NOW)).toBe(0);
  });
});

describe("hostile location hashes", () => {
  const hashes = [
    "#__proto__",
    "#constructor",
    "#history?subject=<script>alert(1)</script>",
    "#history?subject=%3Cimg%20src%3Dx%20onerror%3Dalert(1)%3E",
    "#history?subject=%E0%A4%A",
    "#history?subject=%",
    "#history?subject=a&subject=b",
    "#history?__proto__=x&subject=__proto__",
    "#history?subject=" + "a".repeat(200_000),
    "#" + "?".repeat(10_000),
    "#history?subject=%00%E2%80%AE",
  ];

  it("resolveViewId and readSubjectFromHash never throw and return strings", () => {
    for (const hash of hashes) {
      expect(() => resolveViewId(hash)).not.toThrow();
      expect(() => readSubjectFromHash(hash)).not.toThrow();
      expect(typeof readSubjectFromHash(hash)).toBe("string");
    }
    expect(resolveViewId("#__proto__")).toBe("workspace");
    expect(readSubjectFromHash("#history?subject=a&subject=b")).toBe("a");
    expect(readSubjectFromHash("#history?subject=<script>alert(1)</script>")).toBe("<script>alert(1)</script>");
  });

  it("historyHref always percent-encodes hostile keys", () => {
    for (const key of ['<img src=x onerror=alert(1)>', '"><script>', "javascript:alert(1)", "a&subject=b", "#x", "\u202E\u0000", "📚"]) {
      const href = historyHref(key);
      expect(href.startsWith("#history?subject=")).toBe(true);
      expect(href.slice("#history?subject=".length)).toMatch(/^[A-Za-z0-9\-_.!~*'()%]*$/);
      expect(readSubjectFromHash(href)).toBe(makeSubjectKey(key));
    }
  });
});
