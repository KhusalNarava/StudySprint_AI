import { describe, expect, it } from "vitest";
import { makeSubjectKey } from "../lib/schemas";
import {
  SUBJECT_COLOR_SLOTS,
  normaliseSubjectDisplay,
  subjectColorIndex,
  subjectColorVar,
} from "../lib/subject-color";

describe("normaliseSubjectDisplay", () => {
  it("makes Title Case", () => {
    expect(normaliseSubjectDisplay("science")).toBe("Science");
    expect(normaliseSubjectDisplay("PHYSICS")).toBe("Physics");
    expect(normaliseSubjectDisplay("data science")).toBe("Data Science");
    expect(normaliseSubjectDisplay("x-ray physics")).toBe("X-Ray Physics");
  });

  it("collapses and trims spaces and tabs", () => {
    expect(normaliseSubjectDisplay("  data \t  science  ")).toBe("Data Science");
  });

  it("returns an empty string for blank or non-text input", () => {
    expect(normaliseSubjectDisplay("")).toBe("");
    expect(normaliseSubjectDisplay("   ")).toBe("");
    expect(normaliseSubjectDisplay(undefined as unknown as string)).toBe("");
  });

  it("keeps non-English letters and handles characters outside the basic plane", () => {
    expect(normaliseSubjectDisplay("élève")).toBe("Élève");
    expect(normaliseSubjectDisplay("\u{1D4D0}bc")).toBe("\u{1D4D0}bc");
  });

  it("does not change the stored key", () => {
    expect(makeSubjectKey(normaliseSubjectDisplay("  SCIENCE "))).toBe(makeSubjectKey("science"));
  });
});

describe("subjectColorIndex and subjectColorVar", () => {
  it("returns a slot from 0 to 7 for any text", () => {
    for (const text of ["", "a", "Mathematics", "Physics", "日本語", "x".repeat(60), "__proto__"]) {
      const index = subjectColorIndex(text);
      expect(Number.isInteger(index)).toBe(true);
      expect(index).toBeGreaterThanOrEqual(0);
      expect(index).toBeLessThan(SUBJECT_COLOR_SLOTS);
    }
  });

  it("gives the same slot for every spelling of one subject", () => {
    const slot = subjectColorIndex("science");
    expect(subjectColorIndex("Science")).toBe(slot);
    expect(subjectColorIndex("  SCIENCE ")).toBe(slot);
    expect(subjectColorIndex("sci\u0000ence")).toBe(slot);
  });

  it("is stable: fixed inputs always give these slots", () => {
    expect(subjectColorIndex("mathematics")).toBe(subjectColorIndex("Mathematics"));
    // FNV-1a of "" is 0x811c9dc5, which is 2166136261; 2166136261 % 8 = 5.
    expect(subjectColorIndex("")).toBe(5);
  });

  it("uses more than one slot across common subjects", () => {
    const slots = new Set(
      ["Mathematics", "Physics", "Chemistry", "History", "Literature", "Biology", "Geography", "Economics"].map(
        subjectColorIndex,
      ),
    );
    expect(slots.size).toBeGreaterThanOrEqual(4);
  });

  it("builds a CSS variable from the slot, numbered from 1", () => {
    for (const text of ["Mathematics", "Physics", "Chemistry"]) {
      expect(subjectColorVar(text)).toBe(`var(--subject-${subjectColorIndex(text) + 1})`);
      expect(subjectColorVar(text)).toMatch(/^var\(--subject-[1-8]\)$/);
    }
  });
});
