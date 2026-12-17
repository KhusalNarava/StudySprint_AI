import { describe, expect, it } from "vitest";
import {
  PRESETS,
  TIMER_STORAGE_KEY,
  canLogSession,
  createTimer,
  elapsedMs,
  formatClock,
  isComplete,
  minutesForLog,
  parseStoredTimer,
  pause,
  remainingMs,
  reset,
  resume,
  serializeTimer,
  start,
  stop,
  tick,
  validateCustomMinutes,
  type TimerState,
} from "@/lib/timer";

const MIN = 60_000;
const T0 = 1_800_000_000_000;

describe("presets and custom minutes", () => {
  it("offers 25, 45 and 60", () => {
    expect(PRESETS).toEqual([25, 45, 60]);
  });

  it.each([
    ["1", 1],
    ["240", 240],
    ["45", 45],
    [" 50 ", 50],
    ["045", 45],
  ])("accepts %j", (text, minutes) => {
    expect(validateCustomMinutes(text)).toEqual({ ok: true, minutes });
  });

  it.each([
    ["", /Enter the number of minutes/],
    ["   ", /Enter the number of minutes/],
    ["0", /at least 1 minute/],
    ["-5", /negative/],
    ["241", /longest timer is 240/],
    ["99999999999999999999", /longest timer is 240/],
    ["45.5", /whole minutes/],
    ["45,5", /whole minutes/],
    ["abc", /digits only/],
    ["1e2", /digits only/],
    ["+45", /digits only/],
    ["4 5", /digits only/],
  ])("refuses %j with a specific message", (text, message) => {
    const result = validateCustomMinutes(text);
    expect(result.ok).toBe(false);
    if (!result.ok) expect(result.error).toMatch(message);
  });
});

describe("createTimer", () => {
  it("makes an idle timer of the right length", () => {
    expect(createTimer(25)).toEqual({ phase: "idle", targetMs: 25 * MIN, startedAtMs: null, accumulatedMs: 0, pausedAtMs: null });
  });

  it.each([0, 241, 1.5, Number.NaN, -1])("refuses %s", (minutes) => {
    expect(() => createTimer(minutes)).toThrow(RangeError);
  });
});

describe("start, pause and resume", () => {
  it("counts exact milliseconds across a start, pause, resume sequence", () => {
    let t = createTimer(25);
    expect(elapsedMs(t, T0)).toBe(0);
    t = start(t, T0);
    expect(t.phase).toBe("running");
    expect(elapsedMs(t, T0 + 1234)).toBe(1234);
    t = pause(t, T0 + 10_001);
    expect(t.phase).toBe("paused");
    expect(t.accumulatedMs).toBe(10_001);
    expect(elapsedMs(t, T0 + 10_001)).toBe(10_001);
    t = resume(t, T0 + 50_000);
    expect(t.phase).toBe("running");
    expect(elapsedMs(t, T0 + 50_000)).toBe(10_001);
    expect(elapsedMs(t, T0 + 50_999)).toBe(10_001 + 999);
    t = pause(t, T0 + 52_000);
    expect(t.accumulatedMs).toBe(10_001 + 2000);
    expect(remainingMs(t, T0 + 52_000)).toBe(25 * MIN - 12_001);
  });

  it("does not count a long pause", () => {
    const paused = pause(start(createTimer(25), T0), T0 + 5000);
    expect(elapsedMs(paused, T0 + 5000)).toBe(5000);
    expect(elapsedMs(paused, T0 + 3 * 60 * MIN)).toBe(5000);
    expect(isComplete(paused, T0 + 3 * 60 * MIN)).toBe(false);
  });

  it("keeps exact time when the clock jumps (a background tab that was throttled)", () => {
    const running = start(createTimer(60), T0);
    // No ticks at all for 17 minutes 3 seconds and 7 ms, then one look at the clock.
    const jump = 17 * MIN + 3007;
    expect(elapsedMs(running, T0 + jump)).toBe(jump);
    expect(remainingMs(running, T0 + jump)).toBe(60 * MIN - jump);
    const paused = pause(running, T0 + jump);
    expect(paused.accumulatedMs).toBe(jump);
  });

  it("a clock set backwards never subtracts time", () => {
    const running = start(createTimer(25), T0);
    expect(elapsedMs(running, T0 - 5000)).toBe(0);
    const resumed = resume(pause(running, T0 + 4000), T0 + 1000);
    expect(elapsedMs(resumed, T0 + 500)).toBe(4000);
  });

  it("pausing a timer that has already reached its target finishes it", () => {
    const running = start(createTimer(1), T0);
    const result = pause(running, T0 + 70_000);
    expect(result.phase).toBe("finished");
    expect(result.accumulatedMs).toBe(MIN);
  });
});

describe("completion", () => {
  it("is not complete one millisecond before the target and is complete at the target", () => {
    const running = start(createTimer(1), T0);
    expect(isComplete(running, T0 + MIN - 1)).toBe(false);
    expect(tick(running, T0 + MIN - 1)).toBe(running);
    expect(isComplete(running, T0 + MIN)).toBe(true);
    const finished = tick(running, T0 + MIN);
    expect(finished.phase).toBe("finished");
    expect(finished.accumulatedMs).toBe(MIN);
  });

  it("clamps elapsed to the target after a late tick", () => {
    const running = start(createTimer(25), T0);
    const late = T0 + 25 * MIN + 9 * MIN;
    expect(elapsedMs(running, late)).toBe(25 * MIN);
    expect(remainingMs(running, late)).toBe(0);
    const finished = tick(running, late);
    expect(finished.phase).toBe("finished");
    expect(elapsedMs(finished, late + 99 * MIN)).toBe(25 * MIN);
    expect(minutesForLog(elapsedMs(finished, late))).toBe(25);
  });

  it("an idle timer is never complete", () => {
    expect(isComplete(createTimer(1), T0 + 10 * MIN)).toBe(false);
  });
});

describe("stop", () => {
  it("at 59,999 ms cannot be logged; at 60,000 ms it can", () => {
    const short = stop(start(createTimer(25), T0), T0 + 59_999);
    expect(short.phase).toBe("finished");
    expect(elapsedMs(short, T0 + 10 * MIN)).toBe(59_999);
    expect(canLogSession(elapsedMs(short, T0))).toBe(false);

    const enough = stop(start(createTimer(25), T0), T0 + 60_000);
    expect(canLogSession(elapsedMs(enough, T0))).toBe(true);
  });

  it("keeps the banked time when stopped while paused", () => {
    const paused = pause(start(createTimer(25), T0), T0 + 7 * MIN);
    const stopped = stop(paused, T0 + 99 * MIN);
    expect(stopped.phase).toBe("finished");
    expect(elapsedMs(stopped, T0 + 99 * MIN)).toBe(7 * MIN);
  });
});

describe("canLogSession and minutesForLog", () => {
  it("allows logging from exactly one minute", () => {
    expect(canLogSession(0)).toBe(false);
    expect(canLogSession(59_999)).toBe(false);
    expect(canLogSession(60_000)).toBe(true);
    expect(canLogSession(Number.NaN)).toBe(false);
  });

  it.each([
    [59_500, 1],
    [60_000, 1],
    [89_000, 1],
    [89_999, 1],
    [90_000, 2],
    [25 * MIN, 25],
    [25 * MIN + 29_999, 25],
    [25 * MIN + 30_000, 26],
    [24 * 60 * MIN, 1440],
    [30 * 60 * MIN, 1440],
    [Number.NaN, 1],
  ])("%s ms becomes %s minutes", (ms, minutes) => {
    expect(minutesForLog(ms)).toBe(minutes);
  });
});

describe("invalid transitions return the same object", () => {
  const idle = createTimer(25);
  const running = start(idle, T0);
  const paused = pause(running, T0 + 1000);
  const finished = stop(running, T0 + 2000);

  it("from idle", () => {
    expect(pause(idle, T0)).toBe(idle);
    expect(resume(idle, T0)).toBe(idle);
    expect(stop(idle, T0)).toBe(idle);
    expect(reset(idle)).toBe(idle);
    expect(tick(idle, T0)).toBe(idle);
  });

  it("from running", () => {
    expect(start(running, T0 + 5)).toBe(running);
    expect(resume(running, T0 + 5)).toBe(running);
  });

  it("from paused", () => {
    expect(start(paused, T0 + 5)).toBe(paused);
    expect(pause(paused, T0 + 5)).toBe(paused);
    expect(tick(paused, T0 + 99 * MIN)).toBe(paused);
  });

  it("from finished", () => {
    expect(start(finished, T0 + 5)).toBe(finished);
    expect(pause(finished, T0 + 5)).toBe(finished);
    expect(resume(finished, T0 + 5)).toBe(finished);
    expect(stop(finished, T0 + 5)).toBe(finished);
    expect(tick(finished, T0 + 5)).toBe(finished);
  });

  it("a clock that is not a number changes nothing", () => {
    expect(start(idle, Number.NaN)).toBe(idle);
    expect(pause(running, Number.POSITIVE_INFINITY)).toBe(running);
    expect(resume(paused, Number.NaN)).toBe(paused);
    expect(stop(running, Number.NaN)).toBe(running);
  });

  it("reset returns to idle with the same length from any phase", () => {
    for (const state of [running, paused, finished]) {
      expect(reset(state)).toEqual(idle);
    }
  });
});

describe("no mutation", () => {
  it("never changes the state it is given", () => {
    const idle = createTimer(25);
    const running = start(idle, T0);
    const paused = pause(running, T0 + 1000);
    const snapshots = [idle, running, paused].map((s) => JSON.stringify(s));
    resume(paused, T0 + 2000);
    stop(running, T0 + 3000);
    tick(running, T0 + 99 * MIN);
    reset(paused);
    expect([idle, running, paused].map((s) => JSON.stringify(s))).toEqual(snapshots);
  });
});

describe("formatClock", () => {
  it.each([
    [0, "00:00"],
    [59, "00:59"],
    [60, "01:00"],
    [25 * 60, "25:00"],
    [3599, "59:59"],
    [3600, "1:00:00"],
    [3725, "1:02:05"],
    [-4, "00:00"],
    [Number.NaN, "00:00"],
  ])("%s s reads %s", (seconds, text) => {
    expect(formatClock(seconds)).toBe(text);
  });
});

describe("stored timer", () => {
  const running: TimerState = start(createTimer(45), T0);

  it("uses a versioned key", () => {
    expect(TIMER_STORAGE_KEY).toBe("studysprint_timer_v1");
  });

  it("round-trips every phase", () => {
    const paused = pause(running, T0 + 5000);
    const finished = stop(running, T0 + 70_000);
    for (const state of [createTimer(25), running, paused, finished]) {
      expect(parseStoredTimer(serializeTimer(state))).toEqual(state);
    }
  });

  it.each([
    ["null", null],
    ["empty", ""],
    ["not json", "{nope"],
    ["an array", "[]"],
    ["a number", "5"],
    ["a string", '"running"'],
    ["unknown phase", '{"phase":"flying","targetMs":60000,"startedAtMs":null,"accumulatedMs":0,"pausedAtMs":null}'],
    ["negative elapsed", '{"phase":"paused","targetMs":60000,"startedAtMs":null,"accumulatedMs":-1,"pausedAtMs":5}'],
    ["elapsed above target", '{"phase":"paused","targetMs":60000,"startedAtMs":null,"accumulatedMs":60001,"pausedAtMs":5}'],
    ["target above 240 minutes", `{"phase":"idle","targetMs":${241 * MIN},"startedAtMs":null,"accumulatedMs":0,"pausedAtMs":null}`],
    ["target not whole minutes", '{"phase":"idle","targetMs":90000,"startedAtMs":null,"accumulatedMs":0,"pausedAtMs":null}'],
    ["running without a start time", '{"phase":"running","targetMs":60000,"startedAtMs":null,"accumulatedMs":0,"pausedAtMs":null}'],
    ["paused with a start time", '{"phase":"paused","targetMs":60000,"startedAtMs":5,"accumulatedMs":0,"pausedAtMs":5}'],
    ["fractional time", '{"phase":"running","targetMs":60000,"startedAtMs":1.5,"accumulatedMs":0,"pausedAtMs":null}'],
    ["text where a number goes", '{"phase":"running","targetMs":"60000","startedAtMs":5,"accumulatedMs":0,"pausedAtMs":null}'],
    ["missing field", '{"phase":"idle","targetMs":60000}'],
    ["extra field", '{"phase":"idle","targetMs":60000,"startedAtMs":null,"accumulatedMs":0,"pausedAtMs":null,"x":1}'],
    ["__proto__ key", '{"__proto__":{"phase":"running"},"phase":"idle","targetMs":60000,"startedAtMs":null,"accumulatedMs":0,"pausedAtMs":null}'],
    ["huge text", "x".repeat(5000)],
  ])("ignores %s", (_name, raw) => {
    expect(parseStoredTimer(raw)).toBeNull();
  });

  it("does not pollute Object.prototype", () => {
    parseStoredTimer('{"__proto__":{"polluted":true},"phase":"idle"}');
    expect(({} as Record<string, unknown>).polluted).toBeUndefined();
  });
});
