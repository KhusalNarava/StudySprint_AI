import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { celebrateDaily, celebrateWeekly, readThemeColors } from "../lib/confetti";

// A stand-in for canvas-confetti: each burst returns a promise the test settles by hand.
const mock = vi.hoisted(() => {
  const state = {
    resolvers: [] as Array<() => void>,
    fire: undefined as undefined | (((options: Record<string, unknown>) => Promise<null>) & { reset: () => void }),
    reset: undefined as undefined | (() => void),
    bursts: [] as Array<Record<string, unknown>>,
    createArgs: [] as unknown[][],
    create: undefined as undefined | ((...args: unknown[]) => unknown),
  };
  return state;
});

vi.mock("canvas-confetti", () => ({
  default: {
    create: (...args: unknown[]) => mock.create?.(...args),
  },
}));

function installFakeConfetti() {
  mock.resolvers = [];
  mock.bursts = [];
  mock.createArgs = [];
  mock.reset = vi.fn();
  mock.create = (...args: unknown[]) => {
    mock.createArgs.push(args);
    const fire = Object.assign(
      (options: Record<string, unknown>) => {
        mock.bursts.push(options);
        return new Promise<null>((resolve) => mock.resolvers.push(() => resolve(null)));
      },
      { reset: mock.reset as () => void },
    );
    return fire;
  };
}

function finishAllBursts() {
  for (const resolve of mock.resolvers) resolve();
}

const canvases = () => document.querySelectorAll("canvas");

async function canvasAppears() {
  await vi.waitFor(() => expect(canvases().length).toBe(1));
}

function stubReducedMotion(matches: boolean) {
  vi.stubGlobal("matchMedia", (query: string) => ({ matches, media: query }));
}

beforeEach(() => {
  installFakeConfetti();
  document.body.innerHTML = "";
  document.documentElement.removeAttribute("style");
});

afterEach(() => {
  vi.unstubAllGlobals();
  vi.useRealTimers();
});

describe("celebrateDaily", () => {
  it("adds a canvas that ignores the pointer and sits below modals, then removes it when the animation ends", async () => {
    const done = celebrateDaily();
    await canvasAppears();
    const canvas = canvases()[0];
    expect(canvas.style.pointerEvents).toBe("none");
    expect(canvas.style.position).toBe("fixed");
    expect(canvas.style.zIndex).toBe("var(--z-confetti, 40)");
    expect(canvas.getAttribute("aria-hidden")).toBe("true");

    await vi.waitFor(() => expect(mock.resolvers.length).toBe(1));
    expect(canvases()).toHaveLength(1); // still there while it plays
    finishAllBursts();
    await done;
    expect(canvases()).toHaveLength(0);
    expect(mock.reset).toHaveBeenCalledTimes(1);
  });

  it("fires one small burst of about 1.2 s and asks the library to respect reduced motion", async () => {
    const done = celebrateDaily();
    await vi.waitFor(() => expect(mock.resolvers.length).toBe(1));
    expect(mock.bursts[0].ticks).toBe(72);
    expect(mock.bursts[0].disableForReducedMotion).toBe(true);
    expect(mock.createArgs[0][1]).toMatchObject({ disableForReducedMotion: true, resize: true, useWorker: false });
    finishAllBursts();
    await done;
  });

  it("does not leave a canvas behind when the library throws", async () => {
    mock.create = () => {
      throw new Error("no canvas support");
    };
    await expect(celebrateDaily()).resolves.toBeUndefined();
    expect(canvases()).toHaveLength(0);
  });

  it("does not leave a canvas behind when a burst fails", async () => {
    mock.create = () => Object.assign(() => Promise.reject(new Error("boom")), { reset: vi.fn() });
    await expect(celebrateDaily()).resolves.toBeUndefined();
    expect(canvases()).toHaveLength(0);
  });

  it("removes the canvas after 5 s even if the animation never ends", async () => {
    vi.useFakeTimers({ toFake: ["setTimeout", "clearTimeout"] });
    void celebrateDaily();
    await canvasAppears();
    vi.advanceTimersByTime(5000);
    expect(canvases()).toHaveLength(0);
  });
});

describe("celebrateWeekly", () => {
  it("is larger and longer than daily, and the canvas is removed after all bursts end", async () => {
    const done = celebrateWeekly();
    await canvasAppears();
    await vi.waitFor(() => expect(mock.bursts.length).toBe(3)); // two side bursts, then the centre one after 250 ms
    expect(mock.bursts.every((burst) => burst.ticks === 120)).toBe(true);
    const total = mock.bursts.reduce((sum, burst) => sum + Number(burst.particleCount), 0);
    expect(total).toBeGreaterThan(50);
    expect(canvases()).toHaveLength(1);
    finishAllBursts();
    await done;
    expect(canvases()).toHaveLength(0);
  });
});

describe("reduced motion and the server", () => {
  it("does nothing when the student prefers reduced motion", async () => {
    stubReducedMotion(true);
    await expect(celebrateDaily()).resolves.toBeUndefined();
    await expect(celebrateWeekly()).resolves.toBeUndefined();
    expect(mock.createArgs).toHaveLength(0);
    expect(canvases()).toHaveLength(0);
  });

  it("runs when reduced motion is not requested", async () => {
    stubReducedMotion(false);
    const done = celebrateDaily();
    await vi.waitFor(() => expect(mock.resolvers.length).toBe(1));
    finishAllBursts();
    await done;
    expect(mock.createArgs).toHaveLength(1);
  });

  it("does not throw on the server (no window, no document)", async () => {
    vi.stubGlobal("window", undefined);
    vi.stubGlobal("document", undefined);
    await expect(celebrateDaily()).resolves.toBeUndefined();
    await expect(celebrateWeekly()).resolves.toBeUndefined();
    expect(mock.createArgs).toHaveLength(0);
  });
});

describe("readThemeColors", () => {
  it("reads hex values from the CSS variables at call time and skips the rest", () => {
    const root = document.documentElement.style;
    root.setProperty("--accent", " #8aa8ff ");
    root.setProperty("--subject-1", "#5ea1ff");
    root.setProperty("--subject-2", "#2DD");
    root.setProperty("--subject-3", "var(--other)");
    root.setProperty("--subject-4", "red");
    root.setProperty("--subject-5", "rgb(1, 2, 3)");
    expect(readThemeColors()).toEqual(["#8aa8ff", "#5ea1ff", "#2DD"]);
  });

  it("falls back to the cobalt palette when no variable can be read", () => {
    const colors = readThemeColors();
    expect(colors.length).toBeGreaterThan(0);
    expect(colors.every((color) => /^#[0-9a-f]{6}$/i.test(color))).toBe(true);
  });

  it("passes the colours to the library", async () => {
    document.documentElement.style.setProperty("--accent", "#112233");
    const done = celebrateDaily();
    await vi.waitFor(() => expect(mock.resolvers.length).toBe(1));
    expect(mock.bursts[0].colors).toEqual(["#112233"]);
    finishAllBursts();
    await done;
  });
});
