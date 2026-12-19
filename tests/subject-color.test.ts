import { describe, expect, it } from "vitest";
import { makeSubjectKey } from "../lib/schemas";
import {
  SUBJECT_COLOR_SLOTS,
  normaliseSubjectDisplay,
  sessionSubjectColors,
  subjectColorIndex,
  subjectColorMap,
  subjectColorVar,
} from "../lib/subject-color";

describe("normaliseSubjectDisplay", () => {
  it("makes Title Case", () => {
    expect(normaliseSubjectDisplay("science")).toBe("Science");
    expect(normaliseSubjectDisplay("PHYSICS")).toBe("Physics");
    expect(normaliseSubjectDisplay("data science")).toBe("Data Science");
    expect(normaliseSubjectDisplay("x-ray physics")).toBe("X-Ray Physics");
    // Acronyms, numerals and the user's own capitals stay as typed; only plain lowercase words are capitalised.
    expect(normaliseSubjectDisplay("DSA")).toBe("DSA");
    expect(normaliseSubjectDisplay("sql basics")).toBe("Sql Basics");
    expect(normaliseSubjectDisplay("SQL basics")).toBe("SQL Basics");
    expect(normaliseSubjectDisplay("AI")).toBe("AI");
    expect(normaliseSubjectDisplay("C++")).toBe("C++");
    expect(normaliseSubjectDisplay("3D modelling")).toBe("3D Modelling");
    expect(normaliseSubjectDisplay("physics-2")).toBe("Physics-2");
    expect(normaliseSubjectDisplay("iOS apps")).toBe("iOS Apps");
    expect(normaliseSubjectDisplay("AP Biology")).toBe("AP Biology");
    expect(normaliseSubjectDisplay("Physics II")).toBe("Physics II");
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
      ["Mathematics", "Physics", "Chemistry", "History", "Literature", "Biology", "Geography", "Economics"].map((subject) => subjectColorIndex(subject)),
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

describe("subjectColorMap", () => {
  const SAMPLE = ["Mathematics", "Physics", "Chemistry", "History", "Literature"];

  it("gives the five sample subjects five different slots", () => {
    // Before the map, Physics and Literature shared a slot, and so did Mathematics and Chemistry.
    expect(new Set(SAMPLE.map((name) => subjectColorIndex(name))).size).toBeLessThan(5);
    const map = subjectColorMap(SAMPLE);
    expect(new Set(SAMPLE.map((name) => subjectColorIndex(name, map))).size).toBe(5);
  });

  it("is the same for any input order, spelling and repeat", () => {
    const expected = subjectColorMap(SAMPLE);
    const shuffled = subjectColorMap(["  LITERATURE ", "physics", "History", "Chemistry", "mathematics", "Physics"]);
    expect([...shuffled].sort()).toEqual([...expected].sort());
  });

  it("keeps the plain hash slot when nothing clashes", () => {
    const map = subjectColorMap(["Mathematics"]);
    expect(subjectColorIndex("Mathematics", map)).toBe(subjectColorIndex("Mathematics"));
  });

  it("a new subject does not move a subject that was alone on its slot", () => {
    const base = subjectColorMap(SAMPLE);
    const plain = (name: string) => subjectColorIndex(name);
    const alone = SAMPLE.filter((name) => SAMPLE.filter((other) => plain(other) === plain(name)).length === 1);
    expect(alone.length).toBeGreaterThan(0);
    // A new name whose plain slot is not used by any sample subject.
    const fresh = ["Biology", "Geography", "Economics", "Art", "Music", "Latin", "Drama", "Law"].find(
      (name) => !SAMPLE.some((other) => plain(other) === plain(name)),
    );
    expect(fresh).toBeDefined();
    const withFresh = subjectColorMap([...SAMPLE, fresh as string]);
    for (const name of alone) expect(subjectColorIndex(name, withFresh)).toBe(subjectColorIndex(name, base));
  });

  it("uses every slot once for 8 subjects, and stays in range beyond 8", () => {
    const eight = ["a", "b", "c", "d", "e", "f", "g", "h"];
    expect(new Set(subjectColorMap(eight).values()).size).toBe(8);
    const many = subjectColorMap([...eight, "i", "j", "k", "l"]);
    expect(many.size).toBe(12);
    for (const slot of many.values()) {
      expect(slot).toBeGreaterThanOrEqual(0);
      expect(slot).toBeLessThan(SUBJECT_COLOR_SLOTS);
    }
  });

  it("falls back to the plain hash for a subject that is not in the map", () => {
    const map = subjectColorMap(SAMPLE);
    expect(subjectColorIndex("Geography", map)).toBe(subjectColorIndex("Geography"));
    expect(subjectColorVar("Geography", map)).toBe(subjectColorVar("Geography"));
    expect(subjectColorIndex("Geography", new Map())).toBe(subjectColorIndex("Geography"));
  });

  it("builds the map from session subject keys", () => {
    const map = sessionSubjectColors(SAMPLE.map((name) => ({ subjectKey: name.toLowerCase() })));
    expect(new Set(map.values()).size).toBe(5);
  });
});
