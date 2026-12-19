// Confetti for the daily and weekly goal celebrations. Source: owner redesign brief, section 6.
// A thin wrapper around canvas-confetti 1.9.4 (loaded on first use, so it is not in the first page load).
// Rules kept here: nothing runs under prefers-reduced-motion or on the server; the canvas ignores the
// pointer, sits below modals, uses theme colours read from CSS variables at call time, and leaves the DOM
// when the animation ends. Call it from a client component after a goal is crossed (see lib/celebrate.ts).
// It never throws: a failure only means no confetti.

import type { ConfettiInstance, ConfettiOptions } from "canvas-confetti";

// Below modals: app/globals.css has --z-confetti: 40 and --z-overlay: 50. The number is the fallback.
const CONFETTI_Z_INDEX_VALUE = "var(--z-confetti, 40)";
// Theme colours: the accent first, then the eight subject colours.
const THEME_COLOR_VARIABLES = ["--accent", "--accent-solid", ...Array.from({ length: 8 }, (_, i) => `--subject-${i + 1}`)];
// shortcut: used only when no theme variable could be read (stylesheet missing); the cobalt accent and the first subject colours.
const FALLBACK_COLORS = ["#8aa8ff", "#4c7dff", "#5ea1ff", "#2dd4bf", "#f5b93d"];
const HEX_COLOR = /^#(?:[0-9a-f]{3}|[0-9a-f]{6})$/i;
// If the animation never reports it ended, the canvas still goes after this long.
const SAFETY_REMOVE_MS = 5000;

interface Burst {
  options: ConfettiOptions;
  delayMs: number;
}

// One frame is about 16 ms, so ticks 72 is about 1.2 s and ticks 120 is about 2 s.
const DAILY_BURSTS: readonly Burst[] = [
  { delayMs: 0, options: { particleCount: 50, spread: 70, startVelocity: 35, ticks: 72, origin: { x: 0.5, y: 0.7 } } },
];
const WEEKLY_BURSTS: readonly Burst[] = [
  { delayMs: 0, options: { particleCount: 70, spread: 80, startVelocity: 45, ticks: 120, angle: 60, origin: { x: 0, y: 0.75 } } },
  { delayMs: 0, options: { particleCount: 70, spread: 80, startVelocity: 45, ticks: 120, angle: 120, origin: { x: 1, y: 0.75 } } },
  { delayMs: 250, options: { particleCount: 90, spread: 100, startVelocity: 40, ticks: 120, origin: { x: 0.5, y: 0.6 } } },
];

function prefersReducedMotion(): boolean {
  return typeof window.matchMedia === "function" && window.matchMedia("(prefers-reduced-motion: reduce)").matches;
}

/** Hex colours of the theme, read from the CSS variables now. Values that are not hex are skipped. */
export function readThemeColors(): string[] {
  if (typeof document === "undefined" || typeof getComputedStyle !== "function") return [...FALLBACK_COLORS];
  const style = getComputedStyle(document.documentElement);
  const colors = THEME_COLOR_VARIABLES.map((name) => style.getPropertyValue(name).trim()).filter((value) =>
    HEX_COLOR.test(value),
  );
  return colors.length > 0 ? colors : [...FALLBACK_COLORS];
}

function createCanvas(): HTMLCanvasElement {
  const canvas = document.createElement("canvas");
  canvas.setAttribute("aria-hidden", "true");
  canvas.dataset.confetti = "true";
  Object.assign(canvas.style, {
    position: "fixed",
    inset: "0",
    width: "100%",
    height: "100%",
    pointerEvents: "none",
    zIndex: CONFETTI_Z_INDEX_VALUE,
  });
  return canvas;
}

function wait(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

async function run(bursts: readonly Burst[]): Promise<void> {
  if (typeof window === "undefined" || typeof document === "undefined") return;
  if (prefersReducedMotion()) return;

  let canvas: HTMLCanvasElement | null = null;
  let fire: ConfettiInstance | null = null;
  let safety: ReturnType<typeof setTimeout> | undefined;
  try {
    const confetti = (await import("canvas-confetti")).default;
    canvas = createCanvas();
    const owned = canvas;
    document.body.appendChild(owned);
    safety = setTimeout(() => owned.remove(), SAFETY_REMOVE_MS);

    const colors = readThemeColors();
    const instance = confetti.create(owned, { resize: true, useWorker: false, disableForReducedMotion: true });
    fire = instance;
    await Promise.all(
      bursts.map(async ({ options, delayMs }) => {
        if (delayMs > 0) await wait(delayMs);
        await instance({ ...options, colors, disableForReducedMotion: true });
      }),
    );
  } catch {
    // No confetti is not an error for the student.
  } finally {
    if (safety !== undefined) clearTimeout(safety);
    try {
      fire?.reset();
    } catch {
      // The canvas is removed next either way.
    }
    canvas?.remove();
  }
}

/** Small burst, about 1.2 s. Resolves when the canvas has left the DOM. */
export function celebrateDaily(): Promise<void> {
  return run(DAILY_BURSTS);
}

/** Larger burst from three points, about 2 s. Resolves when the canvas has left the DOM. */
export function celebrateWeekly(): Promise<void> {
  return run(WEEKLY_BURSTS);
}
