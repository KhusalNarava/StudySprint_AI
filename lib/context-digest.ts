// Compact study context for AI requests. Source: docs/TRD.md section 8.2, CONFLICT_LOG D3.
// Pure. No ids, no personal data, capped list sizes and string lengths.
// The full saved state is never sent: only this summary.

import { daysBetweenLocalDates, isWithinRollingSevenDays } from "./date";
import { makeSubjectKey } from "./schemas";
import {
  effectiveConfidence,
  examDaysRemaining,
  lastStudiedBySubject,
  planCompletion,
  weakestSubject,
  weeklyProgress,
} from "./selectors";
import type { ContextDigest, StudySession, StudySprintState } from "./types";

export const DIGEST_MAX_SUBJECTS = 12;
export const DIGEST_MAX_TOPICS_PER_SUBJECT = 5;
export const DIGEST_MAX_WEAKNESSES = 10;
export const DIGEST_MAX_TEXT_LENGTH = 120;
export const DIGEST_MAX_PLAN_SUMMARY_LENGTH = 240;

function clip(text: string, max: number = DIGEST_MAX_TEXT_LENGTH): string {
  const clean = text.trim().replace(/\s+/g, " ");
  return clean.length > max ? clean.slice(0, max - 1).trimEnd() + "\u2026" : clean;
}

function round2(value: number): number {
  return Math.round(value * 100) / 100;
}

function average(values: readonly number[]): number {
  return values.length === 0 ? 0 : values.reduce((sum, value) => sum + value, 0) / values.length;
}

interface TopicStat {
  topic: string;
  ratings: number[];
}

// Weak topics first, so a cap keeps the topics the coach most needs to see.
function topicsFor(sessions: readonly StudySession[]) {
  const stats = new Map<string, TopicStat>();
  for (const session of sessions) {
    const topic = session.topic.trim();
    if (topic === "") continue;
    const key = topic.toLowerCase();
    const stat = stats.get(key);
    if (stat) stat.ratings.push(effectiveConfidence(session));
    else stats.set(key, { topic, ratings: [effectiveConfidence(session)] });
  }
  return [...stats.values()]
    .map((stat) => ({ topic: clip(stat.topic), effectiveConfidence: round2(average(stat.ratings)) }))
    .sort((a, b) => a.effectiveConfidence - b.effectiveConfidence || (a.topic < b.topic ? -1 : 1))
    .slice(0, DIGEST_MAX_TOPICS_PER_SUBJECT);
}

function buildSubjectBreakdown(sessions: readonly StudySession[], today: string): ContextDigest["subjectBreakdown"] {
  const bySubject = new Map<string, StudySession[]>();
  for (const session of sessions) {
    const list = bySubject.get(session.subjectKey);
    if (list) list.push(session);
    else bySubject.set(session.subjectKey, [session]);
  }

  return lastStudiedBySubject(sessions)
    .map(({ subjectKey, subject, lastStudiedDate }) => {
      const all = bySubject.get(subjectKey) ?? [];
      const inWindow = all.filter((session) => isWithinRollingSevenDays(session.date, today));
      // Subjects with no session this week fall back to their whole history.
      const rated = inWindow.length > 0 ? inWindow : all;
      return {
        subject: clip(subject),
        minutes: inWindow.reduce((sum, session) => sum + session.minutes, 0),
        averageConfidence: round2(average(rated.map(effectiveConfidence))),
        lastStudiedDate,
        daysInactive: Math.max(0, daysBetweenLocalDates(lastStudiedDate, today)),
        topics: topicsFor(all),
      };
    })
    .sort(
      (a, b) =>
        b.minutes - a.minutes ||
        (a.lastStudiedDate < b.lastStudiedDate ? 1 : a.lastStudiedDate > b.lastStudiedDate ? -1 : 0) ||
        (a.subject < b.subject ? -1 : 1),
    )
    .slice(0, DIGEST_MAX_SUBJECTS);
}

function buildActiveWeaknesses(state: StudySprintState): ContextDigest["activeWeaknesses"] {
  const seen = new Set<string>();
  const result: ContextDigest["activeWeaknesses"] = [];
  const newestFirst = [...state.examProfile.weaknessNotes].sort((a, b) => b.createdAt - a.createdAt);
  for (const note of newestFirst) {
    if (note.resolvedAt !== undefined) continue;
    const key = `${makeSubjectKey(note.subject)}|${note.topic.trim().toLowerCase()}|${note.note.trim().toLowerCase()}`;
    if (seen.has(key)) continue;
    seen.add(key);
    result.push({ subject: clip(note.subject), topic: clip(note.topic), note: clip(note.note) });
    if (result.length >= DIGEST_MAX_WEAKNESSES) break;
  }
  return result;
}

export function buildContextDigest(
  state: StudySprintState,
  todayKey: string,
  now: Date = new Date(),
): ContextDigest {
  const progress = weeklyProgress(state, todayKey);
  const digest: ContextDigest = {
    generatedAt: now.getTime(),
    today: todayKey,
    weeklyGoalMinutes: progress.goalMinutes,
    weeklyLoggedMinutes: progress.loggedMinutes,
    remainingGoalMinutes: progress.remainingMinutes,
    subjectBreakdown: buildSubjectBreakdown(state.sessions, todayKey),
    activeWeaknesses: buildActiveWeaknesses(state),
  };

  const weakest = weakestSubject(state.sessions, todayKey);
  if (weakest) {
    digest.weakestSubject = {
      subject: clip(weakest.subject),
      averageConfidence: round2(weakest.averageConfidence),
    };
  }

  const exam = state.examProfile;
  if (exam.enabled) {
    const countdown = examDaysRemaining(exam.examDate, todayKey);
    digest.examProfile = {
      examName: clip(exam.examName),
      examDate: exam.examDate,
      daysRemaining: countdown.kind === "none" ? null : countdown.days,
      targetOutcome: clip(exam.targetOutcome),
      intensity: exam.intensity,
      dailyAvailableMinutes: exam.dailyAvailableMinutes,
    };
  }

  const plan = state.activePlan;
  if (plan) {
    const { completed, total } = planCompletion(plan);
    const head = `${plan.mode} plan ${plan.planningStartDate} to ${plan.planningEndDate}, ${completed}/${total} done.`;
    digest.currentPlanSummary = clip(`${head} ${plan.summary}`, DIGEST_MAX_PLAN_SUMMARY_LENGTH);
  }

  return digest;
}
