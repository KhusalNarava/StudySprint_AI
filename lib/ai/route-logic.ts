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
export const MAX_LIMITER_KEYS = 5000;
export const DEFAULT_DAILY_MODEL_CALLS = 400;
export const PLAN_MAX_OUTPUT_TOKENS = 1500;
export const COACH_MAX_OUTPUT_TOKENS = 400;
const MAX_PLAN_DAYS_AHEAD = 13;
// When the limiter or the daily cap is past this share of its limit, a request makes at most one model call.
const BUSY_SHARE = 0.75;

export interface CoachEnv {
  GEMINI_API_KEY?: string;
  GEMINI_PLAN_MODEL?: string;
  GEMINI_COACH_MODEL?: string;
  COACH_DAILY_MODEL_CALLS?: string;
}

export interface CoachInput {
  contentType: string | null;
  declaredLength?: number | null;
  // True when the route stopped reading the body because it passed the size cap.
  bodyTooLarge?: boolean;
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
// Model calls today (UTC) on this instance. shortcut: serverless instances do not share it, so it is a per-instance
// cap, not a global one. A Vercel Firewall rate-limit rule, or Vercel KV / Edge Config, makes the cap global.
const daily = { day: "", calls: 0 };

export function resetRateLimit(): void {
  hits.clear();
  daily.day = "";
  daily.calls = 0;
}

function dailyCalls(nowMs: number): number {
  const day = new Date(nowMs).toISOString().slice(0, 10);
  if (daily.day !== day) {
    daily.day = day;
    daily.calls = 0;
  }
  return daily.calls;
}

export function dailyCap(raw: string | undefined): number {
  const value = raw?.trim();
  return value && /^\d{1,9}$/.test(value) ? Number(value) : DEFAULT_DAILY_MODEL_CALLS;
}

// The key is the client IP. Vercel sets x-vercel-forwarded-for and x-real-ip itself; the first x-forwarded-for value
// is the fallback. Without any of them every request shares the "unknown" bucket, so the limit is never skipped.
export function clientKey(get: (name: string) => string | null): string {
  const value =
    get("x-vercel-forwarded-for") ?? get("x-real-ip") ?? get("x-forwarded-for")?.split(",")[0] ?? "";
  const key = value.trim().slice(0, 64);
  return key === "" ? "unknown" : key;
}

// Counts this request. `busy` means the key is past 75% of its window.
export function checkRateLimit(
  key: string,
  nowMs: number,
  maxKeys = MAX_LIMITER_KEYS,
): { limited: boolean; busy: boolean } {
  const recent = (hits.get(key) ?? []).filter((time) => nowMs - time < 60_000);
  if (recent.length >= RATE_LIMIT_PER_MINUTE) {
    hits.set(key, recent);
    return { limited: true, busy: true };
  }
  recent.push(nowMs);
  // Delete first so the Map keeps keys in order of last use; the oldest come first when the cap drops them.
  hits.delete(key);
  hits.set(key, recent);
  if (hits.size > 1000) {
    for (const [other, times] of hits) if (times.every((time) => nowMs - time >= 60_000)) hits.delete(other);
  }
  for (const oldest of hits.keys()) {
    if (hits.size <= maxKeys) break;
    hits.delete(oldest);
  }
  return { limited: false, busy: recent.length > RATE_LIMIT_PER_MINUTE * BUSY_SHARE };
}

// ---- Same-site filter ---------------------------------------------------------
// A filter, not a lock: scripts can forge these headers. It stops casual reuse from other sites and browsers; the
// size, per-minute and daily limits cover everything else. Missing headers (curl) pass.
export interface SiteHeaders {
  fetchSite: string | null;
  origin: string | null;
  host: string | null;
}

export function isCrossSite({ fetchSite, origin, host }: SiteHeaders): boolean {
  if (fetchSite !== null && fetchSite !== "same-origin" && fetchSite !== "none") return true;
  if (origin === null) return false;
  try {
    const url = new URL(origin);
    if (url.hostname === "localhost" || url.hostname === "127.0.0.1") return false;
    return url.host !== host;
  } catch {
    return true;
  }
}

export function crossSiteReply(): CoachReply {
  return failure(403, "forbidden", "This request is not allowed.");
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

async function askModel(request: CoachRequest, apiKey: string, deps: CoachDeps, busy: boolean): Promise<CoachResult | null> {
  const { env } = deps;
  const planModel = modelId(env.GEMINI_PLAN_MODEL, DEFAULT_PLAN_MODEL);
  const coachModel = modelId(env.GEMINI_COACH_MODEL, DEFAULT_COACH_MODEL);
  const clock = deps.now ?? Date.now;
  const cap = dailyCap(env.COACH_DAILY_MODEL_CALLS);
  const maxOutputTokens = request.mode === "coach" ? COACH_MAX_OUTPUT_TOKENS : PLAN_MAX_OUTPUT_TOKENS;
  // Plans and rebalances try the plan model, then the fast model. The coach uses the fast model only.
  const all =
    request.mode === "coach"
      ? [{ model: coachModel, thinkingLevel: "minimal" as const }]
      : [
          { model: planModel, thinkingLevel: "low" as const },
          ...(coachModel === planModel ? [] : [{ model: coachModel, thinkingLevel: "minimal" as const }]),
        ];
  // When the key's window or the daily cap is more than 75% used, one model attempt is enough.
  const attempts = busy || dailyCalls(clock()) > cap * BUSY_SHARE ? all.slice(0, 1) : all;
  const deadline = clock() + (deps.timeoutMs ?? COACH_TIMEOUT_MS);
  const system = buildSystemPrompt(request.mode);
  const input = buildUserPrompt(request.mode, request.digest, request.question);

  for (const attempt of attempts) {
    const timeoutMs = deadline - clock();
    if (timeoutMs <= 0) return null;
    // Past the daily cap the model is skipped and the caller returns local guidance.
    if (dailyCalls(clock()) >= cap) return null;
    daily.calls += 1;
    try {
      const text = await callGemini({ apiKey, system, input, timeoutMs, maxOutputTokens, fetchImpl: deps.fetchImpl, ...attempt });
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
    input.bodyTooLarge ||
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
  const limit = checkRateLimit(input.ip ?? "unknown", (deps.now ?? Date.now)());
  if (apiKey && !limit.limited) {
    const result = await askModel(request, apiKey, deps, limit.busy);
    if (result) return { status: 200, body: { ...result, ok: true, source: "ai" } };
  }
  return { status: 200, body: { ...buildFallback(request.mode, request.digest), ok: true, source: "local" } };
}
