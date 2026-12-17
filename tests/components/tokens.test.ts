import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";

// Reads the real tokens from app/globals.css so the test cannot drift from the design.
const css = readFileSync(join(process.cwd(), "app", "globals.css"), "utf8");

function readVars(block: string): Record<string, string> {
  const vars: Record<string, string> = {};
  for (const match of block.matchAll(/--([a-z0-9-]+):\s*(#[0-9a-fA-F]{6})\s*;/g)) {
    vars[match[1]] = match[2];
  }
  return vars;
}

const lightBlock = css.match(/:root\s*\{([\s\S]*?)\n\}/)?.[1] ?? "";
const darkBlock =
  css.match(/@media \(prefers-color-scheme: dark\)\s*\{\s*:root\s*\{([\s\S]*?)\n\s*\}\s*\}/)?.[1] ?? "";

const light = readVars(lightBlock);
const dark = { ...light, ...readVars(darkBlock) };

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

it("parsed a separate dark palette (guards against a silent empty match)", () => {
  expect(Object.keys(readVars(darkBlock)).length).toBeGreaterThan(25);
  expect(dark.canvas).not.toBe(light.canvas);
  expect(dark.accent).not.toBe(light.accent);
});

const grounds = ["canvas", "surface", "surface-muted"];
const tones = ["success", "warning", "danger", "info"];

describe.each([
  ["light", light],
  ["dark", dark],
] as const)("design tokens, %s scheme", (_name, t) => {
  it("defines the tokens", () => {
    expect(Object.keys(t).length).toBeGreaterThan(25);
    for (const n of [1, 2, 3, 4, 5]) expect(t[`chart-${n}`]).toBeDefined();
  });

  it("body text has at least 4.5:1 on every ground", () => {
    for (const ink of ["ink", "ink-muted", "ink-subtle"]) {
      for (const ground of grounds) {
        expect(ratio(t[ink], t[ground]), `${ink} on ${ground}`).toBeGreaterThanOrEqual(4.5);
      }
    }
  });

  it("accent works as text and as a button fill", () => {
    for (const ground of ["canvas", "surface"]) {
      expect(ratio(t.accent, t[ground]), `accent on ${ground}`).toBeGreaterThanOrEqual(4.5);
    }
    expect(ratio(t["on-accent"], t.accent)).toBeGreaterThanOrEqual(4.5);
    expect(ratio(t["on-accent"], t["accent-hover"])).toBeGreaterThanOrEqual(4.5);
    expect(ratio(t["accent-soft-ink"], t["accent-soft"])).toBeGreaterThanOrEqual(4.5);
    expect(ratio(t["on-danger"], t["danger-solid"])).toBeGreaterThanOrEqual(4.5);
  });

  it("semantic colours are readable on their soft fill and on the surface", () => {
    for (const tone of tones) {
      expect(ratio(t[tone], t[`${tone}-soft`]), `${tone} on soft`).toBeGreaterThanOrEqual(4.5);
      expect(ratio(t[tone], t.surface), `${tone} on surface`).toBeGreaterThanOrEqual(4.5);
    }
  });

  it("control borders and the focus ring have at least 3:1", () => {
    for (const ground of ["canvas", "surface"]) {
      expect(ratio(t["line-strong"], t[ground]), `line-strong on ${ground}`).toBeGreaterThanOrEqual(3);
      expect(ratio(t.accent, t[ground]), `focus ring on ${ground}`).toBeGreaterThanOrEqual(3);
    }
  });

  it("chart colours have at least 3:1 on the surface and are all different", () => {
    const colours = [1, 2, 3, 4, 5].map((n) => t[`chart-${n}`]);
    for (const colour of colours) {
      expect(ratio(colour, t.surface), colour).toBeGreaterThanOrEqual(3);
    }
    expect(new Set(colours).size).toBe(5);
  });
});
