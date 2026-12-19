// Syllabus and chapters. Source: owner redesign brief, section 5.
// Pure and immutable: every function returns a new syllabus, or the SAME object when nothing changed,
// so a caller can tell "no change" by reference (like the store reducer does).
// Chapter progress is only ever raised automatically (a saved session). Only an explicit edit may lower it.
// Keys are subject keys (makeSubjectKey). A key is read only as an own property, so a subject named
// "constructor" or "__proto__" cannot reach the object prototype.

import { daysBetweenLocalDates } from "./date";
import {
  MAX_CHAPTERS_PER_SUBJECT,
  MAX_CHAPTER_TITLE_LENGTH,
  MAX_SYLLABUS_SUBJECTS,
  makeSubjectKey,
  normalizeSubjectText,
} from "./schemas";
import { effectiveConfidence, lastStudiedBySubject } from "./selectors";
import type { Chapter, StudySession, Syllabus } from "./types";

export const MAX_CHAPTER_INPUT_LENGTH = 5000;
// Revision freshness counts down from 100 (studied today) to 0 (14 or more days ago).
export const READINESS_FRESHNESS_DAYS = 14;
export const READINESS_WEIGHTS = { syllabus: 0.5, confidence: 0.3, freshness: 0.2 } as const;

const hasOwn = (target: object, key: string) => Object.prototype.hasOwnProperty.call(target, key);

function clampProgress(value: unknown): number | null {
  if (typeof value !== "number" || !Number.isFinite(value)) return null;
  return Math.min(100, Math.max(0, Math.round(value)));
}

function newChapterId(): string {
  if (typeof crypto !== "undefined" && typeof crypto.randomUUID === "function") {
    return `ch_${crypto.randomUUID()}`;
  }
  return `ch_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 10)}`;
}

// ---------------------------------------------------------------- reading

export function chaptersOf(syllabus: Syllabus | undefined, subject: string): readonly Chapter[] {
  const key = makeSubjectKey(subject);
  return syllabus && hasOwn(syllabus, key) ? (syllabus[key] ?? []) : [];
}

export function findChapter(
  syllabus: Syllabus | undefined,
  chapterId: string,
): { subjectKey: string; chapter: Chapter } | null {
  if (!syllabus) return null;
  for (const [subjectKey, chapters] of Object.entries(syllabus)) {
    const chapter = chapters.find((item) => item.id === chapterId);
    if (chapter) return { subjectKey, chapter };
  }
  return null;
}

// Done means 100.
export function chapterDone(chapter: Pick<Chapter, "progress">): boolean {
  return chapter.progress >= 100;
}

export function chapterCounts(chapters: readonly Chapter[]): { done: number; total: number } {
  return { done: chapters.filter(chapterDone).length, total: chapters.length };
}

function meanProgress(chapters: readonly Chapter[]): number {
  if (chapters.length === 0) return 0;
  return chapters.reduce((sum, chapter) => sum + chapter.progress, 0) / chapters.length;
}

// Mean progress of the subject's chapters, rounded to a whole percent. 0 when there are no chapters.
export function subjectSyllabusPercent(chapters: readonly Chapter[]): number {
  return Math.round(meanProgress(chapters));
}

// Mean progress over every chapter of every subject (a subject with more chapters weighs more).
// 0 when there are no chapters.
export function overallSyllabusPercent(syllabus: Syllabus | undefined): number {
  if (!syllabus) return 0;
  return Math.round(meanProgress(Object.values(syllabus).flat()));
}

// ---------------------------------------------------------------- changing

function withSubject(syllabus: Syllabus, key: string, chapters: Chapter[]): Syllabus {
  // A computed key never sets the prototype, even for "__proto__".
  return { ...syllabus, [key]: chapters };
}

function mapChapter(
  syllabus: Syllabus | undefined,
  chapterId: string,
  change: (chapter: Chapter) => Chapter,
): Syllabus | undefined {
  const found = findChapter(syllabus, chapterId);
  if (!syllabus || !found) return syllabus;
  const next = change(found.chapter);
  if (next.progress === found.chapter.progress) return syllabus;
  const chapters = chaptersOf(syllabus, found.subjectKey).map((item) => (item.id === chapterId ? next : item));
  return withSubject(syllabus, found.subjectKey, chapters);
}

// Used when a session is saved: progress can only go up. A lower or equal value changes nothing.
// An unknown chapter or a value that is not a number changes nothing.
export function applyChapterProgress(
  syllabus: Syllabus | undefined,
  chapterId: string,
  newProgress: number,
): Syllabus | undefined {
  const value = clampProgress(newProgress);
  if (value === null) return syllabus;
  return mapChapter(syllabus, chapterId, (chapter) => ({ ...chapter, progress: Math.max(chapter.progress, value) }));
}

// An explicit edit by the student (tick, slider): may raise or lower. Out of range values are clamped to 0..100.
export function setChapterProgress(
  syllabus: Syllabus | undefined,
  chapterId: string,
  progress: number,
): Syllabus | undefined {
  const value = clampProgress(progress);
  if (value === null) return syllabus;
  return mapChapter(syllabus, chapterId, (chapter) => ({ ...chapter, progress: value }));
}

// "Algebra" or "Algebra, Geometry, Calculus" (a new line also separates). Titles are trimmed, cleaned
// like subject text, cut to 100 characters, and a title the subject already has (any letter case) is skipped.
// New chapters start at 0. At most 100 chapters per subject and 200 subjects; extra input is ignored.
// `makeId` is only for tests.
export function addChapters(
  syllabus: Syllabus | undefined,
  subject: string,
  input: string,
  makeId: () => string = newChapterId,
): Syllabus | undefined {
  const key = makeSubjectKey(subject);
  if (key === "" || typeof input !== "string") return syllabus;
  const base: Syllabus = syllabus ?? {};
  const existing = chaptersOf(base, key);
  if (!hasOwn(base, key) && Object.keys(base).length >= MAX_SYLLABUS_SUBJECTS) return syllabus;

  const seen = new Set(existing.map((chapter) => chapter.title.toLowerCase()));
  const added: Chapter[] = [];
  for (const part of input.slice(0, MAX_CHAPTER_INPUT_LENGTH).split(/[,\n]/)) {
    if (existing.length + added.length >= MAX_CHAPTERS_PER_SUBJECT) break;
    const title = normalizeSubjectText(part).slice(0, MAX_CHAPTER_TITLE_LENGTH).trim();
    if (title === "" || seen.has(title.toLowerCase())) continue;
    seen.add(title.toLowerCase());
    added.push({ id: makeId(), title, progress: 0 });
  }
  if (added.length === 0) return syllabus;
  return withSubject(base, key, [...existing, ...added]);
}

// Removes one chapter. A subject left with no chapters is removed from the syllabus.
// Sessions that point at the chapter keep their chapterId; nothing reads it as an error.
export function removeChapter(syllabus: Syllabus | undefined, chapterId: string): Syllabus | undefined {
  const found = findChapter(syllabus, chapterId);
  if (!syllabus || !found) return syllabus;
  const left = chaptersOf(syllabus, found.subjectKey).filter((item) => item.id !== chapterId);
  if (left.length > 0) return withSubject(syllabus, found.subjectKey, left);
  return Object.fromEntries(Object.entries(syllabus).filter(([key]) => key !== found.subjectKey));
}

// ---------------------------------------------------------------- readiness

export interface SyllabusReadiness {
  score: number; // 0..100, whole number. A planning estimate, not a prediction of a result.
  syllabusPercent: number; // mean chapter progress, 0..100
  confidencePercent: number; // average confidence out of 5, scaled to 0..100
  freshnessPercent: number; // 100 when studied today, 0 when 14 or more days ago
}

// 50% syllabus + 30% average confidence (scaled to 100) + 20% revision freshness, clamped to 0..100.
// Average confidence is the mean effective confidence of the subject's sessions (verified over self rating).
// Freshness falls in a straight line from the last session date. A subject with no sessions has 0 for both.
// Returns null when the subject has no chapters: there is no syllabus to be ready for.
// shortcut: freshness uses a fixed 14-day span; make it depend on the exam date if an exam is set.
export function syllabusReadiness(
  state: { sessions: readonly StudySession[]; syllabus?: Syllabus },
  subject: string,
  today: string,
): SyllabusReadiness | null {
  const key = makeSubjectKey(subject);
  const chapters = chaptersOf(state.syllabus, key);
  if (chapters.length === 0) return null;

  const mine = state.sessions.filter((session) => session.subjectKey === key);
  const averageConfidence =
    mine.length === 0 ? 0 : mine.reduce((sum, session) => sum + effectiveConfidence(session), 0) / mine.length;
  const last = lastStudiedBySubject(mine)[0]?.lastStudiedDate;
  const daysAgo = last === undefined ? Number.NaN : Math.max(0, daysBetweenLocalDates(last, today));

  const syllabusPercent = meanProgress(chapters);
  const confidencePercent = Math.min(100, Math.max(0, (averageConfidence / 5) * 100));
  const freshnessPercent = Number.isNaN(daysAgo)
    ? 0
    : Math.min(100, Math.max(0, 100 - (daysAgo / READINESS_FRESHNESS_DAYS) * 100));
  const raw =
    READINESS_WEIGHTS.syllabus * syllabusPercent +
    READINESS_WEIGHTS.confidence * confidencePercent +
    READINESS_WEIGHTS.freshness * freshnessPercent;
  return {
    score: Math.min(100, Math.max(0, Math.round(raw))),
    syllabusPercent: Math.round(syllabusPercent),
    confidencePercent: Math.round(confidencePercent),
    freshnessPercent: Math.round(freshnessPercent),
  };
}
