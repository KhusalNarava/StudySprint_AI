// Fictional demo sessions. Source: SPEC.md section 14, PRD 13.4, CONFLICT_LOG rows 7 and 8.
// Ids start with "sample_" so they can be labelled and removed. Dates are relative to
// "today", so the inactivity alert and the 6-day / 7-day window edge always show.
// This is the only module that names subjects or study durations.

import { addLocalDays } from "./date";
import { makeSubjectKey } from "./schemas";
import type { Chapter, Confidence, StudySession, Syllabus } from "./types";

const MS_PER_DAY = 86_400_000;

interface SampleRow {
  daysAgo: number;
  subject: string;
  topic: string;
  minutes: number;
  confidence: Confidence;
}

const SAMPLE_ROWS: readonly SampleRow[] = [
  // Strong and improving. One entry is exactly 6 days ago (inside the window).
  { daysAgo: 21, subject: "Mathematics", topic: "Functions", minutes: 40, confidence: 3 },
  { daysAgo: 16, subject: "Mathematics", topic: "Functions", minutes: 45, confidence: 3 },
  { daysAgo: 12, subject: "Mathematics", topic: "Linear algebra", minutes: 60, confidence: 3 },
  { daysAgo: 9, subject: "Mathematics", topic: "Linear algebra", minutes: 50, confidence: 4 },
  { daysAgo: 6, subject: "Mathematics", topic: "Calculus basics", minutes: 70, confidence: 4 },
  { daysAgo: 4, subject: "Mathematics", topic: "Calculus basics", minutes: 55, confidence: 4 },
  { daysAgo: 1, subject: "Mathematics", topic: "Calculus basics", minutes: 60, confidence: 5 },
  { daysAgo: 0, subject: "Mathematics", topic: "", minutes: 30, confidence: 5 },
  // Lots of time, low confidence (the weakest subject this week).
  { daysAgo: 27, subject: "Physics", topic: "Kinematics", minutes: 90, confidence: 2 },
  { daysAgo: 12, subject: "Physics", topic: "Kinematics", minutes: 80, confidence: 2 },
  { daysAgo: 8, subject: "Physics", topic: "Waves", minutes: 100, confidence: 2 },
  { daysAgo: 5, subject: "Physics", topic: "Waves", minutes: 75, confidence: 2 },
  { daysAgo: 3, subject: "Physics", topic: "Optics", minutes: 85, confidence: 3 },
  { daysAgo: 2, subject: "Physics", topic: "Optics", minutes: 60, confidence: 2 },
  { daysAgo: 0, subject: "Physics", topic: "Optics", minutes: 45, confidence: 2 },
  // Last studied 5 days ago: triggers the inactivity alert.
  { daysAgo: 24, subject: "Chemistry", topic: "Periodic table", minutes: 45, confidence: 3 },
  { daysAgo: 17, subject: "Chemistry", topic: "Bonding", minutes: 50, confidence: 4 },
  { daysAgo: 10, subject: "Chemistry", topic: "Bonding", minutes: 40, confidence: 4 },
  { daysAgo: 5, subject: "Chemistry", topic: "Reactions", minutes: 35, confidence: 3 },
  // Little time, low confidence, last studied 8 days ago.
  { daysAgo: 26, subject: "History", topic: "Industrial era", minutes: 30, confidence: 3 },
  { daysAgo: 15, subject: "History", topic: "Industrial era", minutes: 25, confidence: 2 },
  { daysAgo: 8, subject: "History", topic: "World wars", minutes: 35, confidence: 2 },
  // One entry exactly 7 days ago (just outside the window), one yesterday.
  { daysAgo: 20, subject: "Literature", topic: "Poetry", minutes: 30, confidence: 4 },
  { daysAgo: 7, subject: "Literature", topic: "Poetry", minutes: 40, confidence: 4 },
  { daysAgo: 1, subject: "Literature", topic: "Essay structure", minutes: 25, confidence: 5 },
];

export function buildSampleSessions(todayKey: string, now: Date): StudySession[] {
  const nowMs = now.getTime();
  return SAMPLE_ROWS.map((row, index) => {
    const createdAt = nowMs - row.daysAgo * MS_PER_DAY - index;
    return {
      id: `sample_${String(index + 1).padStart(3, "0")}`,
      date: addLocalDays(todayKey, -row.daysAgo),
      subject: row.subject,
      subjectKey: makeSubjectKey(row.subject),
      topic: row.topic,
      minutes: row.minutes,
      selfReportedConfidence: row.confidence,
      createdAt,
      updatedAt: createdAt,
    };
  });
}

// Sample chapters: 3 or 4 per subject with mixed progress (done, started, not started).
// Ids start with "sample_" so removing the sample data removes them too. Keys are subject keys.
const SAMPLE_CHAPTERS: ReadonlyArray<readonly [subject: string, titles: ReadonlyArray<readonly [string, number]>]> = [
  ["Mathematics", [["Functions", 100], ["Linear algebra", 100], ["Calculus basics", 70], ["Probability", 0]]],
  ["Physics", [["Kinematics", 100], ["Waves", 55], ["Optics", 30]]],
  ["Chemistry", [["Periodic table", 100], ["Bonding", 80], ["Reactions", 25], ["Organic basics", 0]]],
  ["History", [["Industrial era", 100], ["World wars", 40], ["Post-war world", 0]]],
  ["Literature", [["Poetry", 100], ["Essay structure", 50], ["Drama", 0]]],
];

export function buildSampleSyllabus(): Syllabus {
  const syllabus: Syllabus = {};
  let counter = 0;
  for (const [subject, chapters] of SAMPLE_CHAPTERS) {
    syllabus[makeSubjectKey(subject)] = chapters.map(([title, progress]): Chapter => {
      counter += 1;
      return { id: `sample_ch_${String(counter).padStart(3, "0")}`, title, progress };
    });
  }
  return syllabus;
}
