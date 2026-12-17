// 300 seeded add / edit / delete / goal steps. Each step is checked against the oracle.
import { describe, expect, it } from "vitest";
import { computeAlerts } from "../../lib/alerts";
import { confidenceTrajectory, effortConfidenceMatrix, revisionFreshness } from "../../lib/analytics";
import { generateInsights } from "../../lib/insights";
import type { Confidence, StudySession } from "../../lib/types";
import {
  TODAY,
  alertDiffs,
  asConfidence,
  freshDiffs,
  loggedMinutes,
  makeSession,
  matrixDiffs,
  mulberry32,
  shiftDays,
  trajectoryDiffs,
  type AlertView,
  type FreshView,
  type MatrixView,
  type TrajectoryView,
} from "./oracle";

const NAMES = ["C++", "Étude", "😀", "Zorblax", "Science", "Quantum Physics"] as const;
const BANNED = /because of|caused|proves|cure/i;

function viewAlert(alert: ReturnType<typeof computeAlerts>[number]): AlertView {
  return {
    kind: alert.kind,
    message: alert.message,
    subject: alert.subject,
    subjectKey: alert.subjectKey,
    actionIds: alert.actions.map((action) => action.id),
  };
}

describe("random study log", () => {
  it("matches the oracle after each of 300 edits", () => {
    const rng = mulberry32(20261218);
    const pick = (count: number) => Math.floor(rng() * count);
    let sessions: StudySession[] = [];
    let goal = 600;
    let clock = 1;

    const check = (label: string) => {
      const alerts = computeAlerts({ sessions, weeklyGoalMinutes: goal }, TODAY);
      const matrix = effortConfidenceMatrix(sessions, TODAY, 30);
      const fresh = revisionFreshness(sessions, TODAY);
      const trend = confidenceTrajectory(sessions, TODAY, 30);
      const cards = generateInsights({ sessions, weeklyGoalMinutes: goal }, TODAY);
      const where = `${label} sessions=${sessions.length} goal=${goal}`;
      expect(alertDiffs(alerts.map(viewAlert), sessions, goal, TODAY), where).toEqual([]);
      const matrixRows: MatrixView[] = matrix.subjects.map((subject) => ({
        subjectKey: subject.subjectKey,
        quadrant: subject.quadrant,
        reason: subject.reason,
        minutes: subject.minutes,
        sessions: subject.sessions,
        averageConfidence: subject.averageConfidence,
      }));
      expect(matrixDiffs(matrix.medianMinutes, matrixRows, sessions, TODAY, 30), where).toEqual([]);
      const freshRows: FreshView[] = fresh.map((item) => ({
        subjectKey: item.subjectKey,
        subject: item.subject,
        freshness: item.freshness,
        daysSince: item.daysSince,
        latestEffectiveConfidence: item.latestEffectiveConfidence,
      }));
      expect(freshDiffs(freshRows, sessions, TODAY), where).toEqual([]);
      const trendRows: TrajectoryView[] = trend.map((item) =>
        item.status === "building_baseline"
          ? {
              subjectKey: item.subjectKey,
              status: item.status,
              sessionsHave: item.sessionsHave,
              sessionsNeeded: item.sessionsNeeded,
            }
          : {
              subjectKey: item.subjectKey,
              status: item.status,
              sessionsHave: item.sessionsHave,
              recentAverage: item.recentAverage,
              previousAverage: item.previousAverage,
              delta: item.delta,
              direction: item.direction,
            },
      );
      expect(trajectoryDiffs(trendRows, sessions, TODAY, 30), where).toEqual([]);
      expect(cards.length, where).toBeLessThanOrEqual(3);
      expect(JSON.stringify(cards), where).not.toMatch(BANNED);
      expect(JSON.stringify(cards).toLowerCase(), where).not.toContain("zzyzx");
      for (const card of cards) {
        expect(card.evidence.join(" "), where).toMatch(/\d/);
      }
      const again = generateInsights({ sessions, weeklyGoalMinutes: goal }, TODAY);
      expect(again, where).toEqual(cards);
      for (const alert of alerts) {
        if (alert.kind === "goal_met") continue;
        expect(alert.actions.map((action) => action.id), where).toEqual(["log_session"]);
      }
    };

    check("start");
    for (let step = 0; step < 300; step += 1) {
      const roll = rng();
      let op = "add";
      if (sessions.length === 0 || (roll < 0.45 && sessions.length < 24)) {
        op = "add";
        clock += 1;
        const subject = NAMES[pick(NAMES.length)] ?? "Zorblax";
        const ago = pick(46);
        const future = rng() < 0.08 ? pick(4) + 1 : 0;
        const confidence = (pick(5) + 1) as Confidence;
        const verified = rng() < 0.25 ? asConfidence(pick(5) + 1) : undefined;
        sessions = [
          ...sessions,
          makeSession({
            subject,
            date: future > 0 ? shiftDays(TODAY, future) : shiftDays(TODAY, -ago),
            minutes: step % 50 === 0 ? 1 : step % 50 === 1 ? 1439 : pick(180) + 1,
            selfReportedConfidence: confidence,
            createdAt: clock,
            id: `f${clock}`,
            ...(verified !== undefined ? { verifiedConfidence: verified } : {}),
          }),
        ];
      } else if (roll < 0.7) {
        op = "edit";
        const index = pick(sessions.length);
        const current = sessions[index];
        if (!current) throw new Error("missing session");
        const next = { ...current, updatedAt: (clock += 1) };
        const which = pick(4);
        if (which === 0) next.date = shiftDays(TODAY, rng() < 0.1 ? pick(3) + 1 : -pick(40));
        else if (which === 1) next.minutes = pick(200) + 1;
        else if (which === 2) next.selfReportedConfidence = asConfidence(pick(5) + 1);
        else {
          next.subject = NAMES[pick(NAMES.length)] ?? "Zorblax";
          next.subjectKey = next.subject.trim().replace(/\s+/g, " ").toLowerCase();
        }
        sessions = sessions.map((session, sessionIndex) => (sessionIndex === index ? next : session));
      } else if (roll < 0.88) {
        op = "delete";
        const index = pick(sessions.length);
        sessions = sessions.filter((_, sessionIndex) => sessionIndex !== index);
      } else {
        op = "goal";
        const logged = loggedMinutes(sessions, TODAY);
        const choice = pick(6);
        goal = [logged, logged + 1, Math.max(1, logged - 1), 600, 1, 10080][choice] ?? 600;
        if (goal > 10080) goal = 10080;
        if (goal < 1) goal = 1;
      }
      check(`step ${step} ${op}`);
    }
  });
});
