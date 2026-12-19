import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { CHIME_VOLUME, SOUND_STORAGE_KEY, getSoundEnabledFromStorage, playChime } from "../lib/sound";
import { makeMemoryStorage } from "./helpers";

interface Recorded {
  frequencies: number[];
  peaks: number[];
  started: number;
  stopped: number;
}

let instances: FakeAudioContext[] = [];
let recorded: Recorded;

class FakeAudioContext {
  state = "suspended";
  currentTime = 1;
  destination = { name: "destination" };
  resume = vi.fn(() => {
    this.state = "running";
    return Promise.resolve();
  });
  constructor() {
    instances.push(this);
  }
  createOscillator() {
    const osc = {
      type: "",
      frequency: { value: 0 },
      connect: vi.fn(),
      start: vi.fn(() => {
        recorded.started += 1;
        recorded.frequencies.push(osc.frequency.value);
      }),
      stop: vi.fn(() => {
        recorded.stopped += 1;
      }),
    };
    return osc;
  }
  createGain() {
    return {
      connect: vi.fn(),
      gain: {
        setValueAtTime: vi.fn(),
        linearRampToValueAtTime: vi.fn((value: number) => {
          recorded.peaks.push(value);
        }),
        exponentialRampToValueAtTime: vi.fn(),
      },
    };
  }
}

beforeEach(() => {
  instances = [];
  recorded = { frequencies: [], peaks: [], started: 0, stopped: 0 };
  vi.stubGlobal("AudioContext", class extends FakeAudioContext {}); // a new class each test, so the module's cached context is not reused
});

afterEach(() => {
  vi.unstubAllGlobals();
});

describe("playChime: enabled flag", () => {
  it("does not create an AudioContext when disabled", () => {
    expect(playChime("session", { enabled: false })).toBe(false);
    expect(playChime("daily", { enabled: false })).toBe(false);
    expect(instances).toHaveLength(0);
    expect(recorded.started).toBe(0);
  });

  it("creates and resumes the context inside the call when enabled", () => {
    expect(playChime("session", { enabled: true })).toBe(true);
    expect(instances).toHaveLength(1);
    expect(instances[0].resume).toHaveBeenCalledTimes(1);
  });

  it("reuses the context for the next chime and does not resume a running one again", () => {
    playChime("session", { enabled: true });
    playChime("daily", { enabled: true });
    expect(instances).toHaveLength(1);
    expect(instances[0].resume).toHaveBeenCalledTimes(1);
  });

  it("makes a new context when the old one was closed", () => {
    playChime("session", { enabled: true });
    instances[0].state = "closed";
    playChime("session", { enabled: true });
    expect(instances).toHaveLength(2);
  });
});

describe("playChime: notes", () => {
  it("session is two notes, daily and weekly are three", () => {
    playChime("session", { enabled: true });
    expect(recorded.started).toBe(2);
    expect(recorded.stopped).toBe(2);

    recorded = { frequencies: [], peaks: [], started: 0, stopped: 0 };
    playChime("daily", { enabled: true });
    expect(recorded.started).toBe(3);

    recorded = { frequencies: [], peaks: [], started: 0, stopped: 0 };
    playChime("weekly", { enabled: true });
    expect(recorded.started).toBe(3);
  });

  it("daily and weekly go up in pitch and differ from each other", () => {
    playChime("daily", { enabled: true });
    const daily = [...recorded.frequencies];
    recorded.frequencies = [];
    playChime("weekly", { enabled: true });
    const weekly = [...recorded.frequencies];
    expect([...daily].sort((a, b) => a - b)).toEqual(daily);
    expect([...weekly].sort((a, b) => a - b)).toEqual(weekly);
    expect(weekly).not.toEqual(daily);
  });

  it("peak volume is 0.15", () => {
    playChime("weekly", { enabled: true });
    expect(CHIME_VOLUME).toBe(0.15);
    expect(recorded.peaks).toEqual([0.15, 0.15, 0.15]);
  });
});

describe("playChime: no Web Audio", () => {
  it("does not throw and returns false without AudioContext", () => {
    vi.stubGlobal("AudioContext", undefined);
    vi.stubGlobal("webkitAudioContext", undefined);
    expect(() => playChime("session", { enabled: true })).not.toThrow();
    expect(playChime("session", { enabled: true })).toBe(false);
  });

  it("falls back to webkitAudioContext", () => {
    vi.stubGlobal("AudioContext", undefined);
    vi.stubGlobal("webkitAudioContext", class extends FakeAudioContext {});
    expect(playChime("session", { enabled: true })).toBe(true);
    expect(instances).toHaveLength(1);
  });

  it("does not throw when the constructor throws", () => {
    vi.stubGlobal(
      "AudioContext",
      class {
        constructor() {
          throw new Error("blocked");
        }
      },
    );
    expect(playChime("daily", { enabled: true })).toBe(false);
  });

  it("does not throw when resume is refused", () => {
    class Refusing extends FakeAudioContext {
      resume = vi.fn(() => Promise.reject(new Error("no gesture")));
    }
    vi.stubGlobal("AudioContext", Refusing);
    expect(() => playChime("session", { enabled: true })).not.toThrow();
  });

  it("does not throw on the server (no window)", () => {
    vi.stubGlobal("window", undefined);
    expect(() => playChime("session", { enabled: true })).not.toThrow();
    expect(playChime("session", { enabled: true })).toBe(false);
    expect(instances).toHaveLength(0);
  });
});

describe("getSoundEnabledFromStorage", () => {
  it("uses the same key as the speaker toggle", () => {
    expect(SOUND_STORAGE_KEY).toBe("studysprint_sound_v1");
  });

  it("is on by default and when the value is not 'off'", () => {
    expect(getSoundEnabledFromStorage(makeMemoryStorage())).toBe(true);
    expect(getSoundEnabledFromStorage(makeMemoryStorage({ [SOUND_STORAGE_KEY]: "on" }))).toBe(true);
    expect(getSoundEnabledFromStorage(makeMemoryStorage({ [SOUND_STORAGE_KEY]: "junk" }))).toBe(true);
  });

  it("is off when the value is 'off'", () => {
    expect(getSoundEnabledFromStorage(makeMemoryStorage({ [SOUND_STORAGE_KEY]: "off" }))).toBe(false);
  });

  it("is on when storage throws", () => {
    const broken = {
      getItem: () => {
        throw new Error("blocked");
      },
      setItem: () => undefined,
      removeItem: () => undefined,
    };
    expect(getSoundEnabledFromStorage(broken)).toBe(true);
  });

  it("reads browser storage when none is passed, and does not throw on the server", () => {
    window.localStorage.setItem(SOUND_STORAGE_KEY, "off");
    expect(getSoundEnabledFromStorage()).toBe(false);
    window.localStorage.removeItem(SOUND_STORAGE_KEY);
    expect(getSoundEnabledFromStorage()).toBe(true);
    vi.stubGlobal("window", undefined);
    expect(getSoundEnabledFromStorage()).toBe(true);
  });
});
