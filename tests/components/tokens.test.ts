import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";

// Reads the real tokens from app/globals.css so the test cannot drift from the design.
// Dark is the default (first :root block); light overrides it under prefers-color-scheme: light.
const css = readFileSync(join(process.cwd(), "app", "globals.css"), "utf8");

function readVars(block: string): Record<string, string> {
  const vars: Record<string, string> = {};
  for (const match of block.matchAll(/--([a-z0-9-]+):\s*(#[0-9a-fA-F]{6})\s*;/g)) {
    vars[match[1]] = match[2];
  }
  return vars;
}

const darkBlock = css.match(/^:root\s*\{([\s\S]*?)\n\}/m)?.[1] ?? "";
const lightBlock =
  css.match(/@media \(prefers-color-scheme: light\)\s*\{\s*:root\s*\{([\s\S]*?)\n\s*\}\s*\}/)?.[1] ?? "";

const dark = readVars(darkBlock);
const light = { ...dark, ...readVars(lightBlock) };

function luminance(hex: string): number {
  const channel = (i: number) => {
    const c = parseInt(hex.slice(1 + i * 2, 3 + i * 2), 16) / 255;
    return c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
  };
  return 0.2126 * channel(0) + 0.7152 * channel(1) + 0.0722 * channel(2);
}

function ratio(a: string, b: string): number {
  const [hi, lo] = [luminance(a), luminance(b)].sort((x, y) => y - x);
  return (hi + 0.05) / (lo + 0.05);
}

it("parsed a separate light palette (guards against a silent empty match)", () => {
  expect(Object.keys(readVars(lightBlock)).length).toBeGreaterThan(40);
  expect(light.canvas).not.toBe(dark.canvas);
  expect(light.accent).not.toBe(dark.accent);
});

it("dark is the default look", () => {
  expect(darkBlock).toMatch(/color-scheme:\s*dark;/);
  expect(luminance(dark.canvas)).toBeLessThan(0.01);
});

it("defines the motion tokens and stops motion under reduced motion", () => {
  expect(css).toMatch(/--duration-fast:\s*120ms;/);
  expect(css).toMatch(/--duration-base:\s*200ms;/);
  expect(css).toMatch(/--duration-slow:\s*320ms;/);
  const reduced = css.match(/@media \(prefers-reduced-motion: reduce\)\s*\{([\s\S]*?)\n\}/)?.[1] ?? "";
  expect(reduced).toMatch(/animation-duration:\s*0\.01ms !important/);
  expect(reduced).toMatch(/transition-duration:\s*0\.01ms !important/);
});

it("has one easing curve only", () => {
  expect(css.match(/cubic-bezier\(/g)).toHaveLength(1);
  expect(css).toMatch(/--ease-\*:\s*initial;/);
});

// Every ground that text can sit on.
const grounds = ["canvas", "surface", "surface-2", "surface-3", "surface-4", "surface-muted", "surface-overlay"];
const tones = ["success", "warning", "danger", "info"];

describe.each([
  ["dark", dark],
  ["light", light],
] as const)("design tokens, %s scheme", (_name, t) => {
  it("defines the tokens", () => {
    expect(Object.keys(t).length).toBeGreaterThan(40);
    for (const n of [1, 2, 3, 4, 5]) expect(t[`chart-${n}`]).toBeDefined();
    for (const n of grounds) expect(t[n], n).toBeDefined();
  });

  it("the surface ladder steps up in one direction", () => {
    const ladder = ["canvas", "surface", "surface-2", "surface-3", "surface-4"].map((n) => luminance(t[n]));
    const steps = ladder.slice(1).map((value, i) => value - ladder[i]);
    // Dark lifts towards white. Light: canvas sits under a white card, then the ladder darkens.
    if (_name === "dark") for (const step of steps) expect(step).toBeGreaterThan(0);
    else for (const step of steps.slice(1)) expect(step).toBeLessThan(0);
  });

  it("body text has at least 4.5:1 on every ground", () => {
    for (const ink of ["ink", "ink-muted", "ink-subtle"]) {
      for (const ground of grounds) {
        expect(ratio(t[ink], t[ground]), `${ink} on ${ground}`).toBeGreaterThanOrEqual(4.5);
      }
    }
  });

  it("accent works as text on every ground and the solid accent carries its label", () => {
    for (const ground of grounds) {
      expect(ratio(t.accent, t[ground]), `accent on ${ground}`).toBeGreaterThanOrEqual(4.5);
    }
    for (const fill of ["accent-solid", "accent-solid-hover", "accent-solid-pressed"]) {
      expect(ratio(t["on-accent"], t[fill]), `on-accent on ${fill}`).toBeGreaterThanOrEqual(4.5);
    }
    expect(ratio(t["accent-soft-ink"], t["accent-soft"])).toBeGreaterThanOrEqual(4.5);
  });

  it("semantic colours are readable on their soft fill and on the surface, and solids carry their label", () => {
    for (const tone of tones) {
      expect(ratio(t[tone], t[`${tone}-soft`]), `${tone} on soft`).toBeGreaterThanOrEqual(4.5);
      expect(ratio(t[tone], t.surface), `${tone} on surface`).toBeGreaterThanOrEqual(4.5);
      expect(ratio(t[`on-${tone}`], t[`${tone}-solid`]), `on-${tone} on solid`).toBeGreaterThanOrEqual(4.5);
      // AlertCard puts the title and reason in ink and ink-muted on the soft fill.
      for (const ink of ["ink", "ink-muted"]) {
        expect(ratio(t[ink], t[`${tone}-soft`]), `${ink} on ${tone}-soft`).toBeGreaterThanOrEqual(4.5);
      }
    }
  });

  it("control borders, the focus ring and the solid accent have at least 3:1", () => {
    for (const ground of ["canvas", "surface", "surface-2"]) {
      expect(ratio(t["line-strong"], t[ground]), `line-strong on ${ground}`).toBeGreaterThanOrEqual(3);
    }
    for (const ground of grounds) {
      expect(ratio(t["focus-ring"], t[ground]), `focus ring on ${ground}`).toBeGreaterThanOrEqual(3);
    }
    for (const ground of ["canvas", "surface"]) {
      expect(ratio(t["accent-solid"], t[ground]), `accent-solid on ${ground}`).toBeGreaterThanOrEqual(3);
    }
  });

  it("selected text stays readable", () => {
    expect(ratio(t.ink, t.selection)).toBeGreaterThanOrEqual(4.5);
  });

  it("chart colours have at least 3:1 on every card ground and are all different", () => {
    const colours = [1, 2, 3, 4, 5].map((n) => t[`chart-${n}`]);
    for (const colour of colours) {
      for (const ground of ["surface", "surface-2"]) {
        expect(ratio(colour, t[ground]), `${colour} on ${ground}`).toBeGreaterThanOrEqual(3);
      }
    }
    expect(new Set(colours).size).toBe(5);
  });
});
