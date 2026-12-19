// Pure request handling for POST /api/coach. The route file only adapts Request and Response to this.
// Order: size and type checks, Zod request check, model call (if a key exists), Zod response check, else local fallback.
// Never logs, never returns the key, the digest or provider error text.

import { addLocalDays } from "../date";
import { buildFallback } from "./fallback";
import { GeminiError, callGemini } from "./gemini";
import { buildSystemPrompt, buildUserPrompt } from "./prompt";
import {
  COACH_MAX_BODY_BYTES,
  coachRequestSchema,
  coachResultSchema,
  type CoachErrorBody,
  type CoachRequest,
  type CoachResult,
  type CoachSuccess,
} from "./schemas";

export const DEFAULT_PLAN_MODEL = "gemini-4-hydrogen";
export const DEFAULT_COACH_MODEL = "gemini-3.5-flash-lite";
export const COACH_TIMEOUT_MS = 12_000;
export const RATE_LIMIT_PER_MINUTE = 20;
const MAX_PLAN_DAYS_AHEAD = 13;

export interface CoachEnv {
  GEMINI_API_KEY?: string;
  GEMINI_PLAN_MODEL?: string;
  GEMINI_COACH_MODEL?: string;
}

export interface CoachInput {
  contentType: string | null;
  declaredLength?: number | null;
  rawBody: string;
  ip?: string;
}

export interface CoachDeps {
  env: CoachEnv;
  fetchImpl?: typeof fetch;
  timeoutMs?: number;
  now?: () => number;
}

export interface CoachReply {
  status: number;
  body: CoachSuccess | CoachErrorBody;
}

function failure(status: number, code: string, message: string, retryable = false): CoachReply {
  return { status, body: { ok: false, error: { code, message, retryable } } };
}

// ---- Best-effort rate limit ---------------------------------------------------
// shortcut: per server instance only, so it is not a global limit; upgrade to a platform limit (Vercel Firewall) if abused.
const hits = new Map<string, number[]>();

export function resetRateLimit(): void {
  hits.clear();
}

function overLimit(ip: string, nowMs: number): boolean {
  const recent = (hits.get(ip) ?? []).filter((time) => nowMs - time < 60_000);
  if (recent.length >= RATE_LIMIT_PER_MINUTE) {
    hits.set(ip, recent);
    return true;
  }
  recent.push(nowMs);
  hits.set(ip, recent);
  if (hits.size > 1000) {
    for (const [key, times] of hits) if (times.every((time) => nowMs - time >= 60_000)) hits.delete(key);
  }
  return false;
}

// ---- Model output -------------------------------------------------------------

function modelId(value: string | undefined, fallback: string): string {
  const id = value?.trim();
  return id && /^[a-z0-9][a-z0-9.-]{0,63}$/.test(id) ? id : fallback;
}

function parseModelJson(text: string): unknown {
  const body = text.trim().replace(/^```(?:json)?\s*/i, "").replace(/\s*```$/, "");
  return JSON.parse(body);
}

// A plan day must fall between today and two weeks ahead, in order, once each.
function datesAreSane(result: CoachResult, today: string): boolean {
  if (result.mode === "coach") return true;
  const last = addLocalDays(today, MAX_PLAN_DAYS_AHEAD);
  let previous = "";
  for (const day of result.days) {
    if (day.date < today || day.date > last || day.date <= previous) return false;
    previous = day.date;
  }
  return true;
}

function validateModelOutput(text: string, request: CoachRequest): CoachResult | null {
  try {
    const parsed = coachResultSchema.safeParse(parseModelJson(text));
    if (!parsed.success || parsed.data.mode !== request.mode) return null;
    return datesAreSane(parsed.data, request.digest.today) ? parsed.data : null;
  } catch {
    return null;
  }
}

async function askModel(request: CoachRequest, apiKey: string, deps: CoachDeps): Promise<CoachResult | null> {
  const { env } = deps;
  const planModel = modelId(env.GEMINI_PLAN_MODEL, DEFAULT_PLAN_MODEL);
  const coachModel = modelId(env.GEMINI_COACH_MODEL, DEFAULT_COACH_MODEL);
  // Plans and rebalances try the plan model, then the fast model. The coach uses the fast model only.
  const attempts =
    request.mode === "coach"
      ? [{ model: coachModel, thinkingLevel: "minimal" as const }]
      : [
          { model: planModel, thinkingLevel: "low" as const },
          ...(coachModel === planModel ? [] : [{ model: coachModel, thinkingLevel: "minimal" as const }]),
        ];
  const clock = deps.now ?? Date.now;
  const deadline = clock() + (deps.timeoutMs ?? COACH_TIMEOUT_MS);
  const system = buildSystemPrompt(request.mode);
  const input = buildUserPrompt(request.mode, request.digest, request.question);

  for (const attempt of attempts) {
    const timeoutMs = deadline - clock();
    if (timeoutMs <= 0) return null;
    try {
      const text = await callGemini({ apiKey, system, input, timeoutMs, fetchImpl: deps.fetchImpl, ...attempt });
      const valid = validateModelOutput(text, request);
      if (valid) return valid;
    } catch (error) {
      // A quota, timeout or network failure will not improve with a second model. Stop and use local guidance.
      if (!(error instanceof GeminiError) || error.kind !== "http_error") return null;
    }
  }
  return null;
}

// ---- Entry point --------------------------------------------------------------

export async function handleCoachRequest(input: CoachInput, deps: CoachDeps): Promise<CoachReply> {
  if (!/^application\/json\b/i.test(input.contentType ?? "")) {
    return failure(415, "unsupported_media_type", "Send the request as JSON.");
  }
  if (
    (input.declaredLength ?? 0) > COACH_MAX_BODY_BYTES ||
    new TextEncoder().encode(input.rawBody).length > COACH_MAX_BODY_BYTES
  ) {
    return failure(413, "payload_too_large", "The request is too large.");
  }

  let json: unknown;
  try {
    json = JSON.parse(input.rawBody);
  } catch {
    return failure(400, "invalid_request", "The request is not valid JSON.");
  }
  const parsed = coachRequestSchema.safeParse(json);
  if (!parsed.success) return failure(400, "invalid_request", "The request has the wrong shape.");
  const request = parsed.data;

  const apiKey = deps.env.GEMINI_API_KEY?.trim();
  const limited = input.ip !== undefined && overLimit(input.ip, (deps.now ?? Date.now)());
  if (apiKey && !limited) {
    const result = await askModel(request, apiKey, deps);
    if (result) return { status: 200, body: { ...result, ok: true, source: "ai" } };
  }
  return { status: 200, body: { ...buildFallback(request.mode, request.digest), ok: true, source: "local" } };
}
