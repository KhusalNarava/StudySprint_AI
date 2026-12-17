import { describe, expect, it } from "vitest";
import { minutesBySubject, sortHistory, inactiveSubjects, weakestSubject, weeklyLoggedMinutes } from "@/lib/selectors";
import { createInitialState } from "@/lib/storage";
import { reduce } from "@/lib/store";
import {
  asConfidence,
  deepFreeze,
  mulberry32,
  NOW,
  oracleHistory,
  oracleInactive,
  oracleInWindow,
  oracleKey,
  oracleShift,
  oracleTotals,
  oracleWeakest,
  session,
  TODAY,
  type OracleRow,
} from "./support";
import type { Confidence, StudySprintState } from "@/lib/types";

describe("random add, edit, and delete", () => {
  it("matches the calendar oracle after each of 300 steps", () => {
    const random = mulberry32(20261218);
    const subjects = ["Algebra", "Biology", "Chemistry", "Drama", "Economics"];
    const pick = <T,>(items: readonly T[]): T => items[Math.floor(random() * items.length)] as T;
    const int = (min: number, max: number) => min + Math.floor(random() * (max - min + 1));

    let state: StudySprintState = createInitialState();
    const rows: OracleRow[] = [];

    for (let step = 0; step < 300; step += 1) {
      const roll = random();
      deepFreeze(state);
      if (rows.length === 0 || roll < 0.55) {
        const subject = pick(subjects);
        const daysAgo = int(0, 20);
        const date = oracleShift(TODAY, -daysAgo);
        const minutes = int(1, 180);
        const confidence = asConfidence(int(1, 5));
        const createdAt = 1_000_000 + step;
        const record = session({
          id: `fuzz-${step}`,
          date,
          subject,
          topic: daysAgo % 2 === 0 ? "Notes" : "",
          minutes,
          selfReportedConfidence: confidence,
          createdAt,
          updatedAt: createdAt,
        });
        const next = reduce(state, { type: "ADD_SESSION", session: record }, NOW);
        expect(next, `step ${step} add`).not.toBe(state);
        state = next;
        rows.push({
          id: record.id,
          date,
          subjectKey: oracleKey(subject),
          minutes,
          confidence,
          createdAt,
        });
      } else if (roll < 0.75) {
        const row = pick(rows);
        const minutes = int(1, 180);
        const confidence = asConfidence(int(1, 5));
        const next = reduce(
          state,
          { type: "UPDATE_SESSION", sessionId: row.id, patch: { minutes, selfReportedConfidence: confidence } },
          NOW,
        );
        expect(next, `step ${step} edit ${row.id}`).not.toBe(state);
        state = next;
        row.minutes = minutes;
        row.confidence = confidence;
      } else if (roll < 0.9) {
        const index = int(0, rows.length - 1);
        const row = rows[index] as OracleRow;
        const next = reduce(state, { type: "DELETE_SESSION", sessionId: row.id }, NOW);
        expect(next, `step ${step} delete ${row.id}`).not.toBe(state);
        state = next;
        rows.splice(index, 1);
      } else {
        const row = pick(rows);
        const verified = asConfidence(int(1, 5));
        const next = reduce(
          state,
          {
            type: "APPLY_FEYNMAN_CALIBRATION",
            sessionId: row.id,
            confidence: verified,
            note: "audit",
            auditAt: step,
          },
          NOW,
        );
        expect(next, `step ${step} audit ${row.id}`).not.toBe(state);
        state = next;
        row.verified = verified;
        const stored = state.sessions.find((item) => item.id === row.id);
        expect(stored?.selfReportedConfidence, `step ${step} self rating`).toBe(row.confidence);
        expect(stored?.verifiedConfidence, `step ${step} verified`).toBe(verified);
      }

      const totals = oracleTotals(rows, TODAY);
      const actualTotals = minutesBySubject(state.sessions, TODAY);
      expect(actualTotals.length, `step ${step} subject count`).toBe(totals.size);
      let hand = 0;
      for (const item of actualTotals) {
        expect(item.minutes, `step ${step} ${item.subjectKey}`).toBe(totals.get(item.subjectKey));
        hand += item.minutes;
      }
      expect(weeklyLoggedMinutes(state.sessions, TODAY), `step ${step} week`).toBe(hand);
      for (const row of rows) {
        const inside = oracleInWindow(row.date, TODAY);
        if (!inside) {
          expect(row.date < "2026-12-12" || row.date > TODAY, `step ${step} ${row.id}`).toBe(true);
        }
      }

      const expectedWeak = oracleWeakest(rows, TODAY);
      const actualWeak = weakestSubject(state.sessions, TODAY);
      if (!expectedWeak) {
        expect(actualWeak, `step ${step} weakest`).toBeNull();
      } else {
        expect(actualWeak, `step ${step} weakest`).not.toBeNull();
        expect(oracleKey(actualWeak?.subject ?? ""), `step ${step} weakest key`).toBe(expectedWeak.key);
        expect(actualWeak?.minutes, `step ${step} weakest minutes`).toBe(expectedWeak.minutes);
        expect(actualWeak?.lastStudiedDate, `step ${step} weakest date`).toBe(expectedWeak.last);
        expect(actualWeak?.averageConfidence ?? -1, `step ${step} weakest average`).toBeCloseTo(expectedWeak.average, 8);
        expect(actualWeak?.lowestRating, `step ${step} lowest`).toBe(expectedWeak.lowest);
      }

      const expectedInactive = oracleInactive(rows, TODAY);
      const actualInactive = inactiveSubjects(state.sessions, TODAY)
        .map((item) => ({ subjectKey: item.subjectKey, daysInactive: item.daysInactive }))
        .sort((a, b) => b.daysInactive - a.daysInactive || a.subjectKey.localeCompare(b.subjectKey));
      expect(actualInactive, `step ${step} inactive`).toEqual(expectedInactive);

      expect(sortHistory(state.sessions).map((item) => item.id), `step ${step} history`).toEqual(oracleHistory(rows));
    }

    expect(rows.length).toBeGreaterThan(0);
    const confidenceSeen = new Set<Confidence>();
    for (const row of rows) confidenceSeen.add(row.verified ?? row.confidence);
    expect(confidenceSeen.size).toBeGreaterThan(1);
  }, 30_000);
});
