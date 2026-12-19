// Deterministic local guidance built from the context digest. No randomness, no network.
// Used by the server when the model is unavailable and by the browser when /api/coach fails.
// Rules: neglected subjects first, the weakest subject next, then the rest by lowest confidence.
// Total planned minutes never exceed the weekly minutes still remaining.

import { addLocalDays } from "../date";
import type { ContextDigest, StudyMethod } from "../types";
import type { CoachAnswer, CoachMode, CoachResult, PlanDayResult, PlanResult, RebalanceResult } from "./schemas";

const NEGLECT_DAYS = 3; // Matches the "no study for 3 or more days" alert.
const BLOCK_MINUTES = 30;
const MIN_BLOCK_MINUTES = 10;
const MAX_DAILY_MINUTES = 480;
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

function methodFor(confidence: number): StudyMethod {
  if (confidence <= 2) return "rebuild";
  if (confidence <= 3) return "guided_practice";
  if (confidence <= 4) return "focused_drill";
  return "timed_recall";
}

function weakTopic(digest: ContextDigest, row: SubjectRow): string {
  const note = digest.activeWeaknesses.find((item) => item.subject === row.subject && item.topic.trim() !== "");
  const topic = note?.topic ?? row.topics[0]?.topic ?? "";
  return cleanText(topic, 100);
}

function dailyMinutes(digest: ContextDigest): number {
  const exam = digest.examProfile?.dailyAvailableMinutes;
  const base = exam && exam > 0 ? exam : Math.ceil(digest.weeklyGoalMinutes / 7);
  return Math.min(MAX_DAILY_MINUTES, Math.max(15, Math.round(base)));
}

function buildDays(digest: ContextDigest, dayCount: number, perDayCap: number): PlanDayResult[] {
  const subjects = prioritiseSubjects(digest);
  if (subjects.length === 0) return [];
  let budget = Math.max(0, Math.floor(digest.remainingGoalMinutes));
  const days: PlanDayResult[] = [];
  let cursor = 0;

  for (let offset = 0; offset < dayCount && budget >= MIN_BLOCK_MINUTES; offset += 1) {
    let dayLeft = Math.min(perDayCap, budget);
    const items = new Map<string, PlanDayResult["items"][number]>();
    while (dayLeft >= MIN_BLOCK_MINUTES && items.size < subjects.length) {
      const row = subjects[cursor % subjects.length];
      cursor += 1;
      const minutes = Math.min(BLOCK_MINUTES, dayLeft);
      const subject = cleanText(row.subject, 60) || "Study block";
      const topic = weakTopic(digest, row);
      const existing = items.get(subject);
      if (existing) {
        existing.minutes += minutes;
      } else {
        const neglected = row.daysInactive >= NEGLECT_DAYS;
        items.set(subject, {
          subject,
          topic,
          minutes,
          method: methodFor(row.averageConfidence),
          reason: neglected
            ? `Not studied for ${row.daysInactive} days.`
            : `Average confidence ${row.averageConfidence.toFixed(1)} out of 5.`,
          youtubeSearchQuery: cleanText(`${subject} ${topic || "revision"} lesson`, 100),
        });
      }
      dayLeft -= minutes;
      budget -= minutes;
    }
    days.push({ date: addLocalDays(digest.today, offset), items: [...items.values()] });
  }
  return days;
}

function noDataWarnings(digest: ContextDigest): string[] {
  if (digest.subjectBreakdown.length === 0) return ["Log a few study sessions first, then ask for a plan."];
  if (digest.remainingGoalMinutes <= 0) return ["Your weekly goal is already reached, so no extra minutes are planned."];
  return [];
}

export function fallbackPlan(digest: ContextDigest): PlanResult {
  const days = buildDays(digest, PLAN_DAYS, dailyMinutes(digest));
  const total = days.reduce((sum, day) => sum + day.items.reduce((s, item) => s + item.minutes, 0), 0);
  const first = days[0]?.items[0]?.subject;
  return {
    mode: "plan",
    summary: first
      ? `A local plan of ${total} minutes over ${days.length} days, starting with ${first}.`
      : "No study minutes to plan right now.",
    days,
    warnings: noDataWarnings(digest),
  };
}

// Spreads the minutes still missing from this week over the days that are left.
export function fallbackRebalance(digest: ContextDigest): RebalanceResult {
  const examDays = digest.examProfile?.daysRemaining;
  const daysLeft = examDays !== null && examDays !== undefined && examDays >= 1 ? Math.min(PLAN_DAYS, examDays) : PLAN_DAYS;
  const remaining = Math.max(0, digest.remainingGoalMinutes);
  const cap = Math.min(MAX_DAILY_MINUTES, Math.max(dailyMinutes(digest), Math.ceil(remaining / daysLeft)));
  const days = buildDays(digest, daysLeft, cap);
  const total = days.reduce((sum, day) => sum + day.items.reduce((s, item) => s + item.minutes, 0), 0);
  const warnings = noDataWarnings(digest);
  if (remaining > 0 && total < remaining && digest.subjectBreakdown.length > 0) {
    warnings.push(`${remaining - total} minutes of this week's goal do not fit in the days left.`);
  }
  return {
    mode: "rebalance",
    summary:
      total > 0
        ? `Catch-up plan: ${total} minutes over ${days.length} days, neglected subjects first.`
        : "Nothing to rebalance right now.",
    days,
    warnings: warnings.slice(0, 3),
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
      ? "There are no saved sessions yet. Log a session first and the coach can help."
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
