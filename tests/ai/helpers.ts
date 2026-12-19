import { buildContextDigest } from "../../lib/context-digest";
import { createInitialState } from "../../lib/storage";
import type { ContextDigest, StudySession } from "../../lib/types";
import { makeSession } from "../helpers";

export const TODAY = "2026-12-18";
export const NOW = new Date(2026, 11, 18, 12, 0, 0);
export const FAKE_KEY = "TEST-KEY-do-not-leak-123";

export function digestFrom(sessions: StudySession[], extra: Partial<ReturnType<typeof createInitialState>> = {}): ContextDigest {
  return buildContextDigest({ ...createInitialState(), sessions, ...extra }, TODAY, NOW);
}

// Maths studied yesterday (confident), Physics 6 days ago (neglected, weak), Chemistry 2 days ago (middle).
export function sampleDigest(): ContextDigest {
  return digestFrom([
    makeSession({ subject: "Maths", date: "2026-12-17", minutes: 90, selfReportedConfidence: 5, topic: "Limits" }),
    makeSession({ subject: "Physics", date: "2026-12-12", minutes: 40, selfReportedConfidence: 2, topic: "Optics" }),
    makeSession({ subject: "Chemistry", date: "2026-12-16", minutes: 60, selfReportedConfidence: 3, topic: "Bonding" }),
  ]);
}

export function planBody(overrides: Record<string, unknown> = {}) {
  return {
    mode: "plan",
    summary: "A short plan.",
    days: [
      {
        date: TODAY,
        items: [
          {
            subject: "Physics",
            topic: "Optics",
            minutes: 30,
            method: "rebuild",
            reason: "Not studied for 6 days.",
            youtubeSearchQuery: "physics optics lesson",
          },
        ],
      },
    ],
    warnings: [],
    ...overrides,
  };
}

// The shape the Gemini Interactions API returns for a plain text answer.
export function geminiReply(payload: unknown): Response {
  const text = typeof payload === "string" ? payload : JSON.stringify(payload);
  return new Response(JSON.stringify({ status: "completed", steps: [{ type: "model_output", content: [{ type: "text", text }] }] }), {
    status: 200,
    headers: { "content-type": "application/json" },
  });
}

export function coachRequest(body: unknown, init: { headers?: Record<string, string>; raw?: string } = {}): Request {
  return new Request("http://localhost/api/coach", {
    method: "POST",
    headers: { "content-type": "application/json", ...init.headers },
    body: init.raw ?? JSON.stringify(body),
  });
}
