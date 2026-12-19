// Deterministic local guidance built from the context digest. No randomness, no network.
// Used by the server when the model is unavailable and by the browser when /api/coach fails.
// Rules: neglected subjects first, the weakest subject next, then the rest by lowest confidence.
// Total planned minutes never exceed the weekly minutes still remaining (a light maintenance plan once the goal is met).

import { addLocalDays } from "../date";
import type { ContextDigest, StudyMethod } from "../types";
import type { CoachAnswer, CoachMode, CoachResult, PlanDayResult, PlanResult, RebalanceResult } from "./schemas";

const NEGLECT_DAYS = 3; // Matches the "no study for 3 or more days" alert.
const BLOCK_MINUTES = 30;
const MIN_BLOCK_MINUTES = 10;
const MAX_DAILY_MINUTES = 180; // 3 blocks of 60 minutes.
const MIN_PLAN_BLOCK = 20;
const MAX_BLOCK_MINUTES = 60;
const MAX_BLOCKS = 3; // Subjects in one day.
const MAINTENANCE_MINUTES = 25; // Per day when the weekly goal is already met.
const REVISION_MINUTES = 20;
const STARTER_MINUTES = 20;
const PLAN_DAYS = 7;

type SubjectRow = ContextDigest["subjectBreakdown"][number];

// Strips anything that looks like a web link, control characters and runs of spaces.
export function cleanText(text: string, max: number): string {
  const cleaned = text
    .replace(/https?:\/\/\S*|www\.\S*|(?:youtube\.com|youtu\.be)\S*/gi, "")
    .replace(/[\u0000-\u001f\u007f-\u009f]/g, " ")
    .replace(/\s+/g, " ")
    .trim();
  return cleaned.length > max ? cleaned.slice(0, max).trimEnd() : cleaned;
}

function byName(a: string, b: string): number {
  return a < b ? -1 : a > b ? 1 : 0;
}

// Priority order: neglected (longest gap first), the weakest subject, then lowest confidence.
export function prioritiseSubjects(digest: ContextDigest): SubjectRow[] {
  const weakest = digest.weakestSubject?.subject;
  const rows = [...digest.subjectBreakdown];
  const rank = (row: SubjectRow) => (row.daysInactive >= NEGLECT_DAYS ? 0 : row.subject === weakest ? 1 : 2);
  return rows.sort((a, b) => {
    const rankDiff = rank(a) - rank(b);
    if (rankDiff !== 0) return rankDiff;
    if (rank(a) === 0 && a.daysInactive !== b.daysInactive) return b.daysInactive - a.daysInactive;
    return a.averageConfidence - b.averageConfidence || byName(a.subject, b.subject);
  });
}

// 1-2 rebuild with worked examples, 3 targeted practice, 4-5 timed recall.
function methodFor(confidence: number): StudyMethod {
  if (confidence <= 2) return "rebuild";
  if (confidence < 4) return "guided_practice";
  return "timed_recall";
}

// Catch-up keeps weak and neglected subjects. A strong subject (confidence 4-5, studied in the last 2 days) is trimmed when someone else still needs the minutes.
function needySubjects(subjects: readonly SubjectRow[]): SubjectRow[] {
  const needy = subjects.filter((row) => row.daysInactive >= NEGLECT_DAYS || row.averageConfidence < 4);
  return needy.length > 0 ? needy : [...subjects];
}

function weakTopic(digest: ContextDigest, row: SubjectRow): string {
  const note = digest.activeWeaknesses.find((item) => item.subject === row.subject && item.topic.trim() !== "");
  const topic = note?.topic ?? row.topics[0]?.topic ?? "";
  return cleanText(topic, 100);
}

// The planning window is a rolling week, as PRD 10.5 says: today and the next 6 days (shorter when the exam is closer).
// A Sunday therefore still gets 7 days. The weekly goal is counted the same way (the last 7 days).
// Minutes are spread evenly over the days, in steps of 5. A rest day has no blocks and is left out of `days`.
function topicsFor(digest: ContextDigest, row: SubjectRow): string[] {
  const names = digest.activeWeaknesses.filter((item) => item.subject === row.subject).map((item) => item.topic);
  names.push(...row.topics.map((item) => item.topic));
  const seen = new Set<string>();
  const result: string[] = [];
  for (const name of names) {
    const topic = cleanText(name, 100);
    if (topic !== "" && !seen.has(topic.toLowerCase())) {
      seen.add(topic.toLowerCase());
      result.push(topic);
    }
  }
  return result;
}

function plural(count: number, word: string): string {
  return `${count} ${word}${count === 1 ? "" : "s"}`;
}

function reasonFor(row: SubjectRow): string {
  if (row.daysInactive >= NEGLECT_DAYS) return `Not studied for ${plural(row.daysInactive, "day")}.`;
  const confidence = `Your confidence here is ${row.averageConfidence.toFixed(1)} of 5.`;
  return row.averageConfidence >= 4 ? `${confidence} A steady block keeps it strong.` : confidence;
}

// The subject that is closest to going stale: studied 1 or 2 days ago, so not yet neglected.
function revisionSubject(subjects: readonly SubjectRow[]): SubjectRow | undefined {
  return subjects
    .filter((row) => row.daysInactive >= 1 && row.daysInactive < NEGLECT_DAYS)
    .sort((a, b) => b.daysInactive - a.daysInactive || b.averageConfidence - a.averageConfidence || byName(a.subject, b.subject))[0];
}

// Splits `total` minutes over `slots` days in steps of 5. Earlier days get the extra step.
function spread(total: number, slots: number): number[] {
  const units = Math.floor(total / 5);
  return Array.from({ length: slots }, (_, i) => (Math.floor(units / slots) + (i < units % slots ? 1 : 0)) * 5);
}

function horizonDays(digest: ContextDigest): number {
  const examDays = digest.examProfile?.daysRemaining;
  return examDays !== null && examDays !== undefined && examDays >= 1 ? Math.min(PLAN_DAYS, Math.floor(examDays)) : PLAN_DAYS;
}

interface Week {
  days: PlanDayResult[];
  warnings: string[];
  total: number;
  goalMet: boolean;
  restDate?: string;
}

// Three short sessions for a student with no saved sessions yet. No subject names are invented.
function starterWeek(digest: ContextDigest): Week {
  const horizon = horizonDays(digest);
  const days: PlanDayResult[] = [0, 2, 4]
    .filter((offset) => offset < horizon)
    .map((offset) => ({
      date: addLocalDays(digest.today, offset),
      items: [
        {
          subject: "A subject you pick",
          topic: "Revision",
          minutes: STARTER_MINUTES,
          method: "guided_practice" as const,
          reason: "A short start builds the habit. There is no pressure.",
          youtubeSearchQuery: "how to start a study routine",
        },
      ],
    }));
  return {
    days,
    warnings: ["Log a few study sessions and the plan will use your own subjects."],
    total: days.length * STARTER_MINUTES,
    goalMet: false,
  };
}

function buildWeek(digest: ContextDigest, catchUp: boolean): Week {
  const subjects = prioritiseSubjects(digest);
  if (subjects.length === 0) return catchUp ? { days: [], warnings: noDataWarnings(digest), total: 0, goalMet: false } : starterWeek(digest);

  const horizon = horizonDays(digest);
  const remaining = Math.max(0, Math.floor(digest.remainingGoalMinutes));
  const goalMet = remaining < MIN_BLOCK_MINUTES;
  if (goalMet && catchUp) return { days: [], warnings: noDataWarnings(digest), total: 0, goalMet };

  // A rest day: the goal is met and the student studied the last 3 days in a row. It is today if they have not studied yet.
  const pool = catchUp ? needySubjects(subjects) : subjects;
  const streak = digest.studyToday?.currentStreak ?? 0;
  const restIndex = !goalMet || streak < 3 || horizon < 3 ? -1 : digest.studyToday?.goalMet ? 1 : 0;
  const active = Array.from({ length: horizon }, (_, i) => i).filter((i) => i !== restIndex);

  const revision = pool.length >= 2 ? revisionSubject(pool) : undefined;
  // shortcut: a nearly met goal still gets a light plan every day, because yesterday's minutes leave the 7 day window; upgrade when the digest carries per day minutes.
  const weekMinutes = Math.max(remaining, MAINTENANCE_MINUTES * active.length);
  const revisionMinutes = revision && weekMinutes >= 60 ? REVISION_MINUTES : 0;
  const target = weekMinutes - revisionMinutes;

  // A revision subject gets its own slot, so the rotation leaves it out when other subjects remain.
  const rotation = revisionMinutes > 0 && pool.length >= 3 ? pool.filter((row) => row !== revision) : pool;
  const maxBlocks = Math.min(MAX_BLOCKS, rotation.length);
  const examDaily = digest.examProfile?.dailyAvailableMinutes ?? 0;
  const dayCap = Math.min(maxBlocks * MAX_BLOCK_MINUTES, examDaily > 0 ? Math.max(MIN_PLAN_BLOCK, examDaily) : MAX_DAILY_MINUTES);

  // Use fewer days when the minutes are too few for a 20 minute block each day.
  const used = target < MIN_BLOCK_MINUTES ? 0 : Math.min(active.length, Math.max(1, Math.floor(target / MIN_PLAN_BLOCK)));
  const usedIndexes = Array.from({ length: used }, (_, i) => active[Math.floor((i * active.length) / used)]);
  const perDay = spread(target, used);

  const seen = new Map<string, number>();
  let cursor = 0;
  const byDate = new Map<number, PlanDayResult["items"]>();
  usedIndexes.forEach((dayIndex, slot) => {
    const minutes = Math.min(perDay[slot], dayCap);
    const blocks = Math.min(maxBlocks, Math.max(1, Math.ceil(minutes / 45)));
    const sizes = spread(minutes, blocks).map((m) => Math.min(m, MAX_BLOCK_MINUTES));
    const items: PlanDayResult["items"] = [];
    for (const size of sizes) {
      const row = rotation[cursor % rotation.length];
      cursor += 1;
      const subject = cleanText(row.subject, 60) || "Study block";
      const topics = topicsFor(digest, row);
      const count = seen.get(row.subject) ?? 0;
      seen.set(row.subject, count + 1);
      const topic = topics.length > 0 ? topics[count % topics.length] : "Revision";
      items.push({
        subject,
        topic,
        minutes: Math.max(5, size),
        method: methodFor(row.averageConfidence),
        reason: reasonFor(row),
        youtubeSearchQuery: cleanText(`${subject} ${topic} lesson`, 100),
      });
    }
    byDate.set(dayIndex, items);
  });

  // One short recall block for the subject that is about to go stale, on the second planned day when it fits.
  let revisionPlaced = revisionMinutes === 0;
  if (revision && !revisionPlaced) {
    const subject = cleanText(revision.subject, 60) || "Study block";
    const order = [...byDate.keys()].sort((a, b) => a - b);
    const candidates = order.length > 1 ? [...order.slice(1), order[0]] : order;
    for (const dayIndex of candidates) {
      const items = byDate.get(dayIndex) ?? [];
      if (items.length >= MAX_BLOCKS || items.some((item) => item.subject === subject)) continue;
      const topic = topicsFor(digest, revision)[0] ?? "Revision";
      items.push({
        subject,
        topic,
        minutes: REVISION_MINUTES,
        method: "timed_recall",
        reason: `Last studied ${plural(revision.daysInactive, "day")} ago. A short recall keeps it fresh.`,
        youtubeSearchQuery: cleanText(`${subject} ${topic} revision`, 100),
      });
      revisionPlaced = true;
      break;
    }
  }

  const days: PlanDayResult[] = [...byDate.keys()]
    .sort((a, b) => a - b)
    .map((dayIndex) => ({ date: addLocalDays(digest.today, dayIndex), items: byDate.get(dayIndex) ?? [] }));
  const total = days.reduce((sum, day) => sum + day.items.reduce((s, item) => s + item.minutes, 0), 0);

  const warnings: string[] = [];
  const left = remaining - total - (revisionPlaced ? 0 : revisionMinutes);
  if (!goalMet && left >= MIN_BLOCK_MINUTES) {
    warnings.push(`${left} minutes of this week's goal do not fit in the time you have each day.`);
  }
  const restDate = restIndex >= 0 ? addLocalDays(digest.today, restIndex) : undefined;
  return { days, warnings, total, goalMet, restDate };
}

function noDataWarnings(digest: ContextDigest): string[] {
  if (digest.subjectBreakdown.length === 0) return ["Log a few study sessions first, then ask for a plan."];
  if (digest.remainingGoalMinutes < MIN_BLOCK_MINUTES) return ["Your weekly goal is already reached, so no extra minutes are planned."];
  return [];
}

export function fallbackPlan(digest: ContextDigest): PlanResult {
  const week = buildWeek(digest, false);
  const first = week.days[0]?.items[0]?.subject;
  let summary = "No study minutes to plan right now.";
  if (first && digest.subjectBreakdown.length === 0) {
    summary = `A gentle start: ${plural(week.days.length, "short session")} of ${STARTER_MINUTES} minutes.`;
  } else if (first) {
    summary = week.goalMet
      ? `Your weekly goal is met, so this is a light plan of ${week.total} minutes over ${plural(week.days.length, "day")} to keep things fresh, starting with ${first}.`
      : `A local plan of ${week.total} minutes over ${plural(week.days.length, "day")}, starting with ${first}.`;
    if (week.restDate) summary += ` ${week.restDate} is a rest day.`;
  }
  return { mode: "plan", summary, days: week.days, warnings: week.warnings.slice(0, 3) };
}

function labelSubject(name: string): string {
  return cleanText(name, 60) || "Study block";
}

// Even split (before) versus the minutes the catch-up actually assigns (after).
export function triageNote(digest: ContextDigest, days: PlanDayResult[]): string {
  const names = [...new Set(digest.subjectBreakdown.map((row) => labelSubject(row.subject)))];
  if (names.length === 0 || days.length === 0) return "";
  const total = days.reduce((sum, day) => sum + day.items.reduce((inner, item) => inner + item.minutes, 0), 0);
  if (total <= 0) return "";
  const beforeParts = spread(total, names.length);
  const before = new Map(names.map((name, index) => [name, beforeParts[index] ?? 0]));
  const after = new Map(names.map((name) => [name, 0]));
  for (const day of days) {
    for (const item of day.items) {
      const name = labelSubject(item.subject);
      if (!after.has(name)) continue;
      after.set(name, (after.get(name) ?? 0) + item.minutes);
    }
  }
  let cutName = "";
  let cutBy = 0;
  let gainName = "";
  let gainBy = 0;
  for (const name of names) {
    const delta = (before.get(name) ?? 0) - (after.get(name) ?? 0);
    if (delta > cutBy) {
      cutBy = delta;
      cutName = name;
    }
    if (-delta > gainBy) {
      gainBy = -delta;
      gainName = name;
    }
  }
  const beforeText = names.map((name) => `${name} ${before.get(name) ?? 0}`).join(", ");
  const afterText = names.map((name) => `${name} ${after.get(name) ?? 0}`).join(", ");
  const line =
    cutBy >= 5 && cutName !== "" && gainName !== ""
      ? `What changed: Cut ${cutName} by ${cutBy} min to rescue ${gainName}.`
      : "What changed: The missing minutes stay on the subjects that need them.";
  return `${line} Before: ${beforeText}. After: ${afterText}.`;
}

// The same week, without a rest day or a maintenance plan: only the minutes still missing from the goal.
export function fallbackRebalance(digest: ContextDigest): RebalanceResult {
  const week = buildWeek(digest, true);
  const base =
    week.total > 0
      ? `Catch-up plan: ${week.total} minutes over ${plural(week.days.length, "day")}, neglected subjects first.`
      : "Nothing to rebalance right now.";
  const note = week.days.length > 0 ? triageNote(digest, week.days) : "";
  const withNote = note ? `${base} ${note}` : base;
  const lineOnly = note.includes(" Before:") ? `${base} ${note.slice(0, note.indexOf(" Before:"))}` : base;
  const summary = withNote.length <= 300 ? withNote : lineOnly.length <= 300 ? lineOnly : base;
  return {
    mode: "rebalance",
    summary,
    days: week.days,
    warnings: week.warnings.slice(0, 3),
  };
}

export function fallbackCoach(digest: ContextDigest): CoachAnswer {
  const subjects = prioritiseSubjects(digest);
  const actions: string[] = [];
  const first = subjects[0];
  if (first) {
    const name = cleanText(first.subject, 60) || "your first subject";
    actions.push(
      first.daysInactive >= NEGLECT_DAYS
        ? `Study ${name} for ${BLOCK_MINUTES} minutes today. It has been ${first.daysInactive} days.`
        : `Spend ${BLOCK_MINUTES} minutes on ${name}, your lowest confidence subject.`,
    );
  }
  const topic = first ? weakTopic(digest, first) : "";
  if (topic) actions.push(`Practise ${topic} with a short timed recall.`);
  if (digest.remainingGoalMinutes > 0 && subjects.length > 0) {
    actions.push(`Plan ${digest.remainingGoalMinutes} more minutes to reach this week's goal.`);
  }
  if (subjects.length === 0) actions.push("Log one study session so the coach has something to work with.");

  const answer =
    subjects.length === 0
      ? "There are no saved sessions yet. Add a new session first and the coach can help."
      : digest.remainingGoalMinutes > 0
        ? `You have logged ${digest.weeklyLoggedMinutes} of ${digest.weeklyGoalMinutes} minutes this week. Start with the subject you have neglected the longest.`
        : `You have reached your weekly goal of ${digest.weeklyGoalMinutes} minutes. Use extra time on your weakest subject.`;
  return { mode: "coach", answer, nextActions: actions.slice(0, 3) };
}

export function buildFallback(mode: CoachMode, digest: ContextDigest): CoachResult {
  if (mode === "plan") return fallbackPlan(digest);
  if (mode === "rebalance") return fallbackRebalance(digest);
  return fallbackCoach(digest);
}
