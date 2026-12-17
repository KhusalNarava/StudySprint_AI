import { describe, expect, it } from "vitest";
import {
  RECOVERY_KEY,
  STORAGE_KEY,
  clearState,
  createInitialState,
  loadState,
  saveState,
  type StorageLike,
} from "../lib/storage";
import { makeMemoryStorage, makeSession } from "./helpers";

function throwingStorage(error: unknown, on: "setItem" | "getItem" | "removeItem"): StorageLike {
  const base = makeMemoryStorage();
  return {
    getItem: (key) => {
      if (on === "getItem") throw error;
      return base.getItem(key);
    },
    setItem: (key, value) => {
      if (on === "setItem") throw error;
      base.setItem(key, value);
    },
    removeItem: (key) => {
      if (on === "removeItem") throw error;
      base.removeItem(key);
    },
  };
}

function domError(name: string, code = 0): Error {
  const error = new Error(name);
  error.name = name;
  (error as Error & { code: number }).code = code;
  return error;
}

describe("createInitialState", () => {
  it("has the documented defaults", () => {
    const state = createInitialState();
    expect(state.schemaVersion).toBe(1);
    expect(state.weeklyGoalMinutes).toBe(600);
    expect(state.sessions).toEqual([]);
    expect(state.examProfile.enabled).toBe(false);
    expect(state.examProfile.examDate).toBeNull();
    expect(state.examProfile.weaknessNotes).toEqual([]);
    expect(state.activePlan).toBeNull();
    expect(state.planHistory).toEqual([]);
    expect(state.focusTimer.presetMinutes).toBe(25);
    expect(state.preferences).toEqual({ hasLoadedSampleData: false, analyticsWindowDays: 30 });
  });

  it("returns a fresh object each time", () => {
    const a = createInitialState();
    a.sessions.push(makeSession());
    expect(createInitialState().sessions).toEqual([]);
  });
});

describe("loadState", () => {
  it("returns a clean default state when nothing is saved", () => {
    const result = loadState(makeMemoryStorage());
    expect(result.source).toBe("empty");
    expect(result.state).toEqual(createInitialState());
    expect(result.notice).toBeUndefined();
  });

  it("round trips a saved state", () => {
    const storage = makeMemoryStorage();
    const state = { ...createInitialState(), weeklyGoalMinutes: 300, sessions: [makeSession({ topic: "T" })] };
    expect(saveState(state, storage)).toEqual({ ok: true });
    const result = loadState(storage);
    expect(result.source).toBe("loaded");
    expect(result.state).toEqual(state);
    expect(storage.data.has(RECOVERY_KEY)).toBe(false);
  });

  it("uses the documented key", () => {
    const storage = makeMemoryStorage();
    saveState(createInitialState(), storage);
    expect(STORAGE_KEY).toBe("studysprint_state_v1");
    expect(storage.data.has("studysprint_state_v1")).toBe(true);
  });

  it("recovers from malformed JSON without throwing, and keeps the bad value", () => {
    const storage = makeMemoryStorage({ [STORAGE_KEY]: "{not json" });
    const result = loadState(storage);
    expect(result.source).toBe("recovered");
    expect(result.state).toEqual(createInitialState());
    expect(result.notice).toBeTruthy();
    expect(storage.data.get(RECOVERY_KEY)).toBe("{not json");
  });

  it("recovers from JSON that does not match the schema", () => {
    for (const raw of ["null", "[]", "42", '"text"', '{"hello":1}', JSON.stringify({ ...createInitialState(), weeklyGoalMinutes: -5 })]) {
      const storage = makeMemoryStorage({ [STORAGE_KEY]: raw });
      const result = loadState(storage);
      expect(result.source).toBe("recovered");
      expect(result.state).toEqual(createInitialState());
      expect(storage.data.get(RECOVERY_KEY)).toBe(raw);
    }
  });

  it("recovers from an invalid session inside otherwise valid state", () => {
    const bad = { ...createInitialState(), sessions: [makeSession({ date: "2026-02-30" })] };
    const storage = makeMemoryStorage({ [STORAGE_KEY]: JSON.stringify(bad) });
    expect(loadState(storage).source).toBe("recovered");
  });

  it("does not reinterpret an unsupported schemaVersion", () => {
    const future = JSON.stringify({ ...createInitialState(), schemaVersion: 2 });
    const storage = makeMemoryStorage({ [STORAGE_KEY]: future });
    const result = loadState(storage);
    expect(result.source).toBe("recovered");
    expect(result.state).toEqual(createInitialState());
    expect(result.notice).toMatch(/different version/);
    expect(storage.data.get(RECOVERY_KEY)).toBe(future);
  });

  it("keeps exactly one recovery copy: a new bad value replaces the old one", () => {
    const storage = makeMemoryStorage({ [STORAGE_KEY]: "first bad" });
    loadState(storage);
    storage.data.set(STORAGE_KEY, "second bad");
    loadState(storage);
    loadState(storage);
    expect(storage.data.get(RECOVERY_KEY)).toBe("second bad");
    expect([...storage.data.keys()].filter((key) => key.includes("recovery"))).toEqual([RECOVERY_KEY]);
    expect(storage.data.size).toBe(2);
  });

  it("still recovers when the recovery copy cannot be written", () => {
    const store = makeMemoryStorage({ [STORAGE_KEY]: "{bad" });
    const failing: StorageLike = {
      getItem: store.getItem,
      removeItem: store.removeItem,
      setItem: () => {
        throw domError("QuotaExceededError", 22);
      },
    };
    const result = loadState(failing);
    expect(result.source).toBe("recovered");
    expect(result.state).toEqual(createInitialState());
  });

  it("does not crash when reading storage throws", () => {
    const result = loadState(throwingStorage(domError("SecurityError"), "getItem"));
    expect(result.source).toBe("empty");
    expect(result.state).toEqual(createInitialState());
    expect(result.notice).toBeTruthy();
  });
});

describe("saveState", () => {
  it("reports a quota error without throwing", () => {
    const state = createInitialState();
    expect(saveState(state, throwingStorage(domError("QuotaExceededError", 22), "setItem"))).toEqual({
      ok: false,
      reason: "quota",
    });
    expect(saveState(state, throwingStorage(domError("NS_ERROR_DOM_QUOTA_REACHED", 1014), "setItem"))).toEqual({
      ok: false,
      reason: "quota",
    });
  });

  it("reports blocked storage as unavailable", () => {
    expect(saveState(createInitialState(), throwingStorage(domError("SecurityError"), "setItem"))).toEqual({
      ok: false,
      reason: "unavailable",
    });
  });

  it("reports other failures as unknown", () => {
    expect(saveState(createInitialState(), throwingStorage(new Error("boom"), "setItem"))).toEqual({
      ok: false,
      reason: "unknown",
    });
    expect(saveState(createInitialState(), throwingStorage("a string", "setItem"))).toEqual({
      ok: false,
      reason: "unknown",
    });
  });

  it("never leaks internal error text in its result", () => {
    const result = saveState(createInitialState(), throwingStorage(new Error("secret path C:\\x"), "setItem"));
    expect(JSON.stringify(result)).not.toContain("secret");
  });
});

describe("clearState", () => {
  it("removes the state and the recovery copy", () => {
    const storage = makeMemoryStorage({ [STORAGE_KEY]: "x", [RECOVERY_KEY]: "y", other: "keep" });
    expect(clearState(storage)).toEqual({ ok: true });
    expect([...storage.data.keys()]).toEqual(["other"]);
  });

  it("does not throw when storage fails", () => {
    expect(clearState(throwingStorage(new Error("boom"), "removeItem"))).toEqual({ ok: false, reason: "unknown" });
  });
});

describe("default browser storage", () => {
  it("works against jsdom localStorage when none is injected", () => {
    window.localStorage.clear();
    expect(saveState(createInitialState())).toEqual({ ok: true });
    expect(loadState().source).toBe("loaded");
    expect(clearState()).toEqual({ ok: true });
    expect(loadState().source).toBe("empty");
  });
});
