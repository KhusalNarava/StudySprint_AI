// Browser helper for /api/coach. It never throws and never returns an unchecked answer.
// On ANY failure (network, 4xx, 5xx, bad shape, timeout) it returns the local deterministic result with source "local".

import type { ContextDigest } from "../types";
import { buildFallback } from "./fallback";
import { coachResultSchema, type CoachMode, type CoachSuccess } from "./schemas";

export const COACH_CLIENT_TIMEOUT_MS = 15_000;

export interface RequestCoachOptions {
  signal?: AbortSignal;
  timeoutMs?: number;
  fetchImpl?: typeof fetch;
}

export type { CoachSuccess, CoachMode };

export async function requestCoach(
  mode: CoachMode,
  digest: ContextDigest,
  question?: string,
  options: RequestCoachOptions = {},
): Promise<CoachSuccess> {
  const local = (): CoachSuccess => ({ ...buildFallback(mode, digest), ok: true, source: "local" });
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), options.timeoutMs ?? COACH_CLIENT_TIMEOUT_MS);
  const onAbort = () => controller.abort();
  options.signal?.addEventListener("abort", onAbort);
  try {
    const trimmed = question?.trim();
    const response = await (options.fetchImpl ?? fetch)("/api/coach", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ mode, digest, ...(trimmed ? { question: trimmed.slice(0, 500) } : {}) }),
      signal: controller.signal,
      cache: "no-store",
    });
    if (!response.ok) return local();
    const body = (await response.json()) as Record<string, unknown>;
    const { ok, source, ...rest } = body;
    if (ok !== true || (source !== "ai" && source !== "local")) return local();
    const parsed = coachResultSchema.safeParse(rest);
    if (!parsed.success || parsed.data.mode !== mode) return local();
    return { ...parsed.data, ok: true, source };
  } catch {
    return local();
  } finally {
    clearTimeout(timer);
    options.signal?.removeEventListener("abort", onAbort);
  }
}
