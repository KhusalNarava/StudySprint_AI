import { afterEach, describe, expect, it } from "vitest";
import { clearState, createInitialState, getBrowserStorage, loadState, RECOVERY_KEY, saveState, STORAGE_KEY } from "@/lib/storage";
import { MAX_STORED_SESSIONS, parseStoredState } from "@/lib/schemas";
import { weeklyLoggedMinutes, weakestSubject } from "@/lib/selectors";
import { session, TODAY } from "./support";
import type { StudySprintState } from "@/lib/types";

function memoryStorage(initial: Record<string, string> = {}) {
  const data: Record<string, string> = { ...initial };
  return {
    data,
    storage: {
      getItem(key: string) {
        return Object.prototype.hasOwnProperty.call(data, key) ? data[key] : null;
      },
      setItem(key: string, value: string) {
        data[key] = value;
      },
      removeItem(key: string) {
        delete data[key];
      },
    },
  };
}

function oneSession() {
  return session({
    id: "kept",
    date: TODAY,
    subject: "Math",
    minutes: 25,
    selfReportedConfidence: 4,
    createdAt: 10,
    updatedAt: 10,
  });
}

function stored(sessions: StudySprintState["sessions"], extra: Record<string, unknown> = {}) {
  return JSON.stringify({ ...createInitialState(), sessions, ...extra });
}

describe("storage round trip", () => {
  it("keeps a saved session across a fresh load", () => {
    const state: StudySprintState = { ...createInitialState(), sessions: [oneSession()] };
    const box = memoryStorage();
    expect(saveState(state, box.storage)).toEqual({ ok: true });
    const loaded = loadState(box.storage);
    expect(loaded.state.sessions).toEqual(state.sessions);
    expect(loaded.source).toBe("loaded");
  });

  it("clears the saved keys", () => {
    const box = memoryStorage({ [STORAGE_KEY]: stored([oneSession()]), [RECOVERY_KEY]: "old" });
    expect(clearState(box.storage).ok).toBe(true);
    expect(box.data[STORAGE_KEY]).toBeUndefined();
    expect(box.data[RECOVERY_KEY]).toBeUndefined();
    expect(loadState(box.storage).state.sessions).toEqual([]);
  });
});

describe("hostile stored values", () => {
  it("does not throw on null, an array, a string, or a number", () => {
    for (const raw of ["null", "[]", '"hello"', "42", "{", "", "   "]) {
      const box = memoryStorage({ [STORAGE_KEY]: raw });
      const loaded = loadState(box.storage);
      expect(loaded.state.sessions, raw).toEqual([]);
      expect(loaded.state.schemaVersion).toBe(1);
      expect(loaded.state.weeklyGoalMinutes).toBe(600);
    }
    expect(parseStoredState(null)).toBeNull();
    expect(parseStoredState([])).toBeNull();
    expect(parseStoredState("hello")).toBeNull();
    expect(parseStoredState(42)).toBeNull();
  });

  it("does not load a different schema version as if it were this one", () => {
    const raw = stored([oneSession()], { schemaVersion: 2 });
    const box = memoryStorage({ [STORAGE_KEY]: raw });
    const loaded = loadState(box.storage);
    expect(loaded.state.sessions).toEqual([]);
    expect(loaded.state.schemaVersion).toBe(1);
    expect(loaded.source).not.toBe("loaded");
    const kept = box.data[STORAGE_KEY] === raw || box.data[RECOVERY_KEY] === raw;
    expect(kept).toBe(true);
  });

  it("does not trust a session whose date is impossible", () => {
    const bad = session({
      id: "bad",
      date: "2026-02-30",
      subject: "Math",
      minutes: 20,
      selfReportedConfidence: 3,
      createdAt: 2,
    });
    const parsed = parseStoredState(JSON.parse(stored([oneSession(), bad])));
    if (parsed) {
      expect(parsed.sessions.some((item) => item.date === "2026-02-30" || item.id === "bad")).toBe(false);
    }
  });

  it("does not keep two sessions with the same id", () => {
    const first = oneSession();
    const second = session({
      id: first.id,
      date: "2026-12-17",
      subject: "Biology",
      minutes: 15,
      selfReportedConfidence: 2,
      createdAt: 11,
    });
    const parsed = parseStoredState(JSON.parse(stored([first, second])));
    if (parsed) {
      const ids = parsed.sessions.map((item) => item.id);
      expect(new Set(ids).size).toBe(ids.length);
    }
  });

  it("does not pollute object prototypes", () => {
    const raw = JSON.parse(stored([])) as Record<string, unknown>;
    raw.__proto__ = { polluted: "yes" };
    Reflect.set(raw, "constructor", { prototype: { pollutedCtor: "yes" } });
    parseStoredState(raw);
    loadState(memoryStorage({ [STORAGE_KEY]: JSON.stringify(raw) }).storage);
    expect(({} as { polluted?: string }).polluted).toBeUndefined();
    expect((Object.prototype as { pollutedCtor?: string }).pollutedCtor).toBeUndefined();
  });

  it("rejects an extremely long subject without throwing", () => {
    const huge = session({
      id: "huge",
      date: TODAY,
      subject: "Z".repeat(100_000),
      subjectKey: "z".repeat(100_000),
      minutes: 10,
      selfReportedConfidence: 3,
      createdAt: 4,
    });
    expect(() => parseStoredState(JSON.parse(stored([huge])))).not.toThrow();
    const parsed = parseStoredState(JSON.parse(stored([huge])));
    if (parsed) {
      expect(parsed.sessions.every((item) => item.subject.length <= 60)).toBe(true);
    }
  });

  it("loads the most sessions the app keeps (5000) and still answers", () => {
    const sessions = Array.from({ length: MAX_STORED_SESSIONS }, (_, index) =>
      session({
        id: `bulk-${index}`,
        date: index % 17 === 0 ? "2026-12-01" : TODAY,
        subject: index % 2 === 0 ? "Math" : "Physics",
        minutes: (index % 50) + 1,
        selfReportedConfidence: ((index % 5) + 1) as 1 | 2 | 3 | 4 | 5,
        createdAt: index + 1,
        updatedAt: index + 1,
      }),
    );
    const started = performance.now();
    const parsed = parseStoredState(JSON.parse(stored(sessions)));
    expect(parsed).not.toBeNull();
    expect(parsed?.sessions).toHaveLength(MAX_STORED_SESSIONS);
    const list = parsed?.sessions ?? [];
    expect(weeklyLoggedMinutes(list, TODAY)).toBeGreaterThan(0);
    expect(weakestSubject(list, TODAY)?.subject).toMatch(/Math|Physics/);
    expect(performance.now() - started).toBeLessThan(10_000);
  }, 20_000);
});

describe("storage that throws", () => {
  const descriptor = Object.getOwnPropertyDescriptor(window, "localStorage");

  afterEach(() => {
    if (descriptor) Object.defineProperty(window, "localStorage", descriptor);
  });

  it("returns null when reading localStorage throws", () => {
    Object.defineProperty(window, "localStorage", {
      configurable: true,
      get() {
        throw new Error("denied");
      },
    });
    expect(getBrowserStorage()).toBeNull();
    expect(() => loadState()).not.toThrow();
    expect(loadState().state.sessions).toEqual([]);
  });

  it("stays usable when getItem throws", () => {
    const storage = {
      getItem() {
        throw new Error("blocked");
      },
      setItem() {
        throw new Error("blocked");
      },
      removeItem() {
        throw new Error("blocked");
      },
    };
    const loaded = loadState(storage);
    expect(loaded.state.sessions).toEqual([]);
    expect(loaded.state.schemaVersion).toBe(1);
  });

  it("reports a quota failure and does not throw", () => {
    const storage = {
      getItem() {
        return null;
      },
      setItem() {
        throw new DOMException("full", "QuotaExceededError");
      },
      removeItem() {},
    };
    expect(saveState(createInitialState(), storage)).toEqual({ ok: false, reason: "quota" });
  });

  it("reports a blocked write without throwing", () => {
    const storage = {
      getItem() {
        return null;
      },
      setItem() {
        throw new Error("denied");
      },
      removeItem() {},
    };
    const result = saveState(createInitialState(), storage);
    expect(result.ok).toBe(false);
    if (!result.ok) expect(["quota", "unavailable", "unknown"]).toContain(result.reason);
  });
});
