import { describe, expect, it } from "vitest";
import {
  addChapters,
  applyChapterProgress,
  chapterCounts,
  chapterDone,
  chaptersOf,
  findChapter,
  overallSyllabusPercent,
  removeChapter,
  setChapterProgress,
  subjectSyllabusPercent,
  syllabusReadiness,
} from "../lib/syllabus";
import { SyllabusSchema } from "../lib/schemas";
import type { Chapter, Syllabus } from "../lib/types";
import { deepFreeze, makeSession } from "./helpers";

const chapter = (id: string, progress: number, title = `Chapter ${id}`): Chapter => ({ id, title, progress });

function counter() {
  let n = 0;
  return () => `id${(n += 1)}`;
}

describe("chapterDone and counts", () => {
  it("is done at 100 only", () => {
    expect(chapterDone(chapter("a", 100))).toBe(true);
    expect(chapterDone(chapter("a", 99))).toBe(false);
    expect(chapterDone(chapter("a", 0))).toBe(false);
  });

  it("counts done and total", () => {
    expect(chapterCounts([])).toEqual({ done: 0, total: 0 });
    expect(chapterCounts([chapter("a", 100), chapter("b", 40), chapter("c", 100)])).toEqual({ done: 2, total: 3 });
  });
});

describe("percentages", () => {
  it("is 0 with no chapters", () => {
    expect(subjectSyllabusPercent([])).toBe(0);
    expect(overallSyllabusPercent(undefined)).toBe(0);
    expect(overallSyllabusPercent({})).toBe(0);
  });

  it("is the mean progress, rounded", () => {
    expect(subjectSyllabusPercent([chapter("a", 100), chapter("b", 0)])).toBe(50);
    expect(subjectSyllabusPercent([chapter("a", 100), chapter("b", 100), chapter("c", 100), chapter("d", 50), chapter("e", 20)])).toBe(74);
    expect(subjectSyllabusPercent([chapter("a", 100), chapter("b", 0), chapter("c", 0)])).toBe(33);
    expect(subjectSyllabusPercent([chapter("a", 1), chapter("b", 0)])).toBe(1); // 0.5 rounds up
  });

  it("overall is the mean over every chapter of every subject", () => {
    const syllabus: Syllabus = {
      maths: [chapter("a", 100), chapter("b", 100), chapter("c", 100)],
      physics: [chapter("d", 0)],
    };
    expect(overallSyllabusPercent(syllabus)).toBe(75);
  });
});

describe("chaptersOf and findChapter", () => {
  const syllabus: Syllabus = { maths: [chapter("a", 10)], physics: [chapter("b", 20)] };

  it("reads by any spelling of the subject", () => {
    expect(chaptersOf(syllabus, "  MATHS ")).toEqual([chapter("a", 10)]);
    expect(chaptersOf(syllabus, "history")).toEqual([]);
    expect(chaptersOf(undefined, "maths")).toEqual([]);
  });

  it("never reads the object prototype", () => {
    for (const name of ["constructor", "__proto__", "toString", "hasOwnProperty"]) {
      expect(chaptersOf(syllabus, name)).toEqual([]);
    }
  });

  it("finds a chapter and its subject key", () => {
    expect(findChapter(syllabus, "b")).toEqual({ subjectKey: "physics", chapter: chapter("b", 20) });
    expect(findChapter(syllabus, "zzz")).toBeNull();
    expect(findChapter(undefined, "a")).toBeNull();
  });
});

describe("applyChapterProgress (a saved session)", () => {
  const syllabus: Syllabus = deepFreeze({ maths: [chapter("a", 40), chapter("b", 10)] });

  it("raises progress", () => {
    const next = applyChapterProgress(syllabus, "a", 70);
    expect(next?.maths).toEqual([chapter("a", 70), chapter("b", 10)]);
    expect(syllabus.maths?.[0]?.progress).toBe(40);
  });

  it("never lowers progress and returns the same object", () => {
    expect(applyChapterProgress(syllabus, "a", 10)).toBe(syllabus);
    expect(applyChapterProgress(syllabus, "a", 0)).toBe(syllabus);
    expect(applyChapterProgress(syllabus, "a", 40)).toBe(syllabus);
  });

  it("caps at 100 and rounds", () => {
    expect(applyChapterProgress(syllabus, "a", 250)?.maths?.[0]?.progress).toBe(100);
    expect(applyChapterProgress(syllabus, "a", 60.6)?.maths?.[0]?.progress).toBe(61);
  });

  it("ignores an unknown chapter, a bad value and a missing syllabus", () => {
    expect(applyChapterProgress(syllabus, "nope", 90)).toBe(syllabus);
    expect(applyChapterProgress(syllabus, "a", Number.NaN)).toBe(syllabus);
    expect(applyChapterProgress(syllabus, "a", "90" as unknown as number)).toBe(syllabus);
    expect(applyChapterProgress(undefined, "a", 90)).toBeUndefined();
  });
});

describe("setChapterProgress (an explicit edit)", () => {
  const syllabus: Syllabus = deepFreeze({ maths: [chapter("a", 80)] });

  it("may lower or raise", () => {
    expect(setChapterProgress(syllabus, "a", 20)?.maths?.[0]?.progress).toBe(20);
    expect(setChapterProgress(syllabus, "a", 100)?.maths?.[0]?.progress).toBe(100);
    expect(setChapterProgress(syllabus, "a", 0)?.maths?.[0]?.progress).toBe(0);
  });

  it("clamps to 0..100 and returns the same object when nothing changes or the input is bad", () => {
    expect(setChapterProgress(syllabus, "a", -5)?.maths?.[0]?.progress).toBe(0);
    expect(setChapterProgress(syllabus, "a", 500)?.maths?.[0]?.progress).toBe(100);
    expect(setChapterProgress(syllabus, "a", 80)).toBe(syllabus);
    expect(setChapterProgress(syllabus, "x", 10)).toBe(syllabus);
    expect(setChapterProgress(syllabus, "a", Number.POSITIVE_INFINITY)).toBe(syllabus);
  });
});

describe("addChapters", () => {
  it("adds one title with a new id at progress 0", () => {
    const next = addChapters(undefined, "Maths", "Algebra", counter());
    expect(next).toEqual({ maths: [{ id: "id1", title: "Algebra", progress: 0 }] });
  });

  it("splits a comma separated list, trims and skips empty parts", () => {
    const next = addChapters(undefined, "Maths", " Algebra ,, Geometry,   ,Calculus ", counter());
    expect(next?.maths?.map((c) => c.title)).toEqual(["Algebra", "Geometry", "Calculus"]);
    expect(new Set(next?.maths?.map((c) => c.id)).size).toBe(3);
  });

  it("also splits on a new line and collapses inner spaces", () => {
    const next = addChapters(undefined, "Maths", "Linear   algebra\nVectors", counter());
    expect(next?.maths?.map((c) => c.title)).toEqual(["Linear algebra", "Vectors"]);
  });

  it("keys by the subject key, whatever the spelling, and appends to existing chapters", () => {
    const first = addChapters(undefined, "Maths", "A", counter());
    const next = addChapters(first, "  MATHS ", "B", counter());
    expect(Object.keys(next ?? {})).toEqual(["maths"]);
    expect(next?.maths?.map((c) => c.title)).toEqual(["A", "B"]);
  });

  it("skips a title the subject already has, in any letter case, and duplicates inside the input", () => {
    const first = addChapters(undefined, "Maths", "Algebra", counter());
    expect(addChapters(first, "Maths", "algebra", counter())).toBe(first);
    const next = addChapters(first, "Maths", "ALGEBRA, Geometry, geometry", counter());
    expect(next?.maths?.map((c) => c.title)).toEqual(["Algebra", "Geometry"]);
  });

  it("allows the same title in another subject", () => {
    const first = addChapters(undefined, "Maths", "Intro", counter());
    expect(addChapters(first, "Physics", "Intro", counter())?.physics).toHaveLength(1);
  });

  it("returns the same object for blank input, a blank subject and non-text", () => {
    const syllabus: Syllabus = { maths: [chapter("a", 0)] };
    expect(addChapters(syllabus, "Maths", "  , ,\n")).toBe(syllabus);
    expect(addChapters(syllabus, "   ", "X")).toBe(syllabus);
    expect(addChapters(syllabus, "Maths", 5 as unknown as string)).toBe(syllabus);
    expect(addChapters(undefined, "Maths", "")).toBeUndefined();
  });

  it("cuts a long title to 100 characters and removes unsafe characters", () => {
    const next = addChapters(undefined, "Maths", `${"x".repeat(150)}, Bi\u202Edi\u0000rect`, counter());
    expect(next?.maths?.[0]?.title).toHaveLength(100);
    expect(next?.maths?.[1]?.title).toBe("Bidirect");
  });

  it("stops at 100 chapters per subject", () => {
    const many = Array.from({ length: 120 }, (_, i) => `Ch ${i}`).join(",");
    const next = addChapters(undefined, "Maths", many, counter());
    expect(next?.maths).toHaveLength(100);
    expect(addChapters(next, "Maths", "One more", counter())).toBe(next);
  });

  it("stops at 200 subjects", () => {
    let syllabus: Syllabus | undefined;
    for (let i = 0; i < 200; i += 1) syllabus = addChapters(syllabus, `Subject ${i}`, "A", counter());
    expect(Object.keys(syllabus ?? {})).toHaveLength(200);
    expect(addChapters(syllabus, "One more subject", "A", counter())).toBe(syllabus);
    expect(addChapters(syllabus, "Subject 5", "B", counter())?.["subject 5"]).toHaveLength(2);
  });

  it("is safe for a subject named like an object property, and the result passes the schema", () => {
    const next = addChapters(addChapters(undefined, "__proto__", "A", counter()), "constructor", "B", counter());
    expect(Object.keys(next ?? {}).sort()).toEqual(["__proto__", "constructor"]);
    expect(chaptersOf(next, "__proto__")).toHaveLength(1);
    expect(Object.getPrototypeOf(next)).toBe(Object.prototype);
    expect(SyllabusSchema.safeParse(next).success).toBe(true);
  });

  it("makes ids that differ between calls by default", () => {
    const a = addChapters(undefined, "Maths", "A, B");
    const b = addChapters(undefined, "Maths", "A, B");
    const ids = [...(a?.maths ?? []), ...(b?.maths ?? [])].map((c) => c.id);
    expect(new Set(ids).size).toBe(4);
    expect(SyllabusSchema.safeParse(a).success).toBe(true);
  });

  it("does not change the syllabus it was given", () => {
    const syllabus: Syllabus = deepFreeze({ maths: [chapter("a", 0)] });
    expect(() => addChapters(syllabus, "Maths", "B", counter())).not.toThrow();
  });
});

describe("removeChapter", () => {
  const syllabus: Syllabus = deepFreeze({ maths: [chapter("a", 0), chapter("b", 50)], physics: [chapter("c", 10)] });

  it("removes one chapter", () => {
    expect(removeChapter(syllabus, "a")?.maths).toEqual([chapter("b", 50)]);
  });

  it("removes the subject when its last chapter goes", () => {
    const next = removeChapter(syllabus, "c");
    expect(Object.keys(next ?? {})).toEqual(["maths"]);
    expect(removeChapter(next, "a") && removeChapter(removeChapter(next, "a"), "b")).toEqual({});
  });

  it("returns the same object for an unknown chapter", () => {
    expect(removeChapter(syllabus, "zzz")).toBe(syllabus);
    expect(removeChapter(undefined, "a")).toBeUndefined();
  });
});

describe("syllabusReadiness", () => {
  const TODAY = "2026-12-18";
  const maths = (progress: number[]): Syllabus => ({ maths: progress.map((p, i) => chapter(`m${i}`, p)) });

  it("is null when the subject has no chapters", () => {
    expect(syllabusReadiness({ sessions: [], syllabus: undefined }, "Maths", TODAY)).toBeNull();
    expect(syllabusReadiness({ sessions: [], syllabus: maths([50]) }, "Physics", TODAY)).toBeNull();
  });

  it("is 50% syllabus, 30% confidence and 20% freshness", () => {
    // Syllabus 100%, average confidence 5 (100%), studied today (100%) gives 100.
    const best = syllabusReadiness(
      { sessions: [makeSession({ subject: "Maths", date: TODAY, selfReportedConfidence: 5 })], syllabus: maths([100]) },
      "Maths",
      TODAY,
    );
    expect(best).toEqual({ score: 100, syllabusPercent: 100, confidencePercent: 100, freshnessPercent: 100 });

    // Syllabus 50, confidence 4/5 = 80, 7 days ago = 50 freshness: 25 + 24 + 10 = 59.
    const mixed = syllabusReadiness(
      { sessions: [makeSession({ subject: "Maths", date: "2026-12-11", selfReportedConfidence: 4 })], syllabus: maths([100, 0]) },
      "Maths",
      TODAY,
    );
    expect(mixed).toEqual({ score: 59, syllabusPercent: 50, confidencePercent: 80, freshnessPercent: 50 });
  });

  it("uses only the syllabus when there are no sessions", () => {
    const result = syllabusReadiness({ sessions: [], syllabus: maths([100]) }, "Maths", TODAY);
    expect(result).toEqual({ score: 50, syllabusPercent: 100, confidencePercent: 0, freshnessPercent: 0 });
  });

  it("prefers verified confidence, ignores other subjects, and reads any subject spelling", () => {
    const sessions = [
      makeSession({ subject: "Maths", date: TODAY, selfReportedConfidence: 5, verifiedConfidence: 1 }),
      makeSession({ subject: "Physics", date: TODAY, selfReportedConfidence: 5 }),
    ];
    const result = syllabusReadiness({ sessions, syllabus: maths([0]) }, " MATHS", TODAY);
    expect(result?.confidencePercent).toBe(20);
    expect(result?.score).toBe(Math.round(0.3 * 20 + 20));
  });

  it("freshness is 0 at 14 days or more and 100 for a future last date; the score stays in 0..100", () => {
    const old = syllabusReadiness(
      { sessions: [makeSession({ subject: "Maths", date: "2026-11-01", selfReportedConfidence: 1 })], syllabus: maths([0]) },
      "Maths",
      TODAY,
    );
    expect(old?.freshnessPercent).toBe(0);
    expect(old?.score).toBe(6);

    const future = syllabusReadiness(
      { sessions: [makeSession({ subject: "Maths", date: "2026-12-19", selfReportedConfidence: 5 })], syllabus: maths([100]) },
      "Maths",
      TODAY,
    );
    expect(future?.freshnessPercent).toBe(100);
    expect(future?.score).toBe(100);
  });

  it("does not change its input", () => {
    const state = deepFreeze({ sessions: [makeSession({ subject: "Maths", date: TODAY })], syllabus: maths([30]) });
    expect(() => syllabusReadiness(state, "Maths", TODAY)).not.toThrow();
  });
});
