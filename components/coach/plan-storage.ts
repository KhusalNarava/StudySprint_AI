"use client";

// The saved coach plan lives in its OWN localStorage key. It is not part of the main study state
// (studysprint_state_v1), so saving or clearing a plan never touches the student's sessions.

import { useMemo, useSyncExternalStore } from "react";
import { z } from "zod";
import { planResultSchema, rebalanceResultSchema, type PlanResult, type RebalanceResult } from "@/lib/ai/schemas";

export const PLAN_STORAGE_KEY = "studysprint_plan_v1";
/** Larger saved values are ignored and never written. A real plan is well under 20 KB. */
export const PLAN_MAX_BYTES = 32 * 1024;

const savedPlanSchema = z.strictObject({
  version: z.literal(1),
  savedAt: z.number().finite(),
  source: z.enum(["ai", "local"]),
  // The same schema the server answer must pass: no links, capped lengths, real dates.
  plan: z.discriminatedUnion("mode", [planResultSchema, rebalanceResultSchema]),
});

export type SavedPlan = z.infer<typeof savedPlanSchema>;
export type SavedPlanBody = PlanResult | RebalanceResult;

/** Safe read: anything missing, too big, not JSON or not matching the schema is "no plan". */
export function parseSavedPlan(raw: string | null): SavedPlan | null {
  if (raw === null || raw.length > PLAN_MAX_BYTES) return null;
  try {
    const parsed = savedPlanSchema.safeParse(JSON.parse(raw));
    return parsed.success ? parsed.data : null;
  } catch {
    return null;
  }
}

const listeners = new Set<() => void>();
const notify = () => listeners.forEach((listener) => listener());

function readRaw(): string | null {
  try {
    return window.localStorage.getItem(PLAN_STORAGE_KEY);
  } catch {
    return null;
  }
}

/** Returns false when the plan could not be saved (storage full, blocked, or the plan is too big). */
export function savePlan(plan: SavedPlanBody, source: "ai" | "local", now: Date): boolean {
  const value: SavedPlan = { version: 1, savedAt: now.getTime(), source, plan };
  try {
    const raw = JSON.stringify(value);
    if (raw.length > PLAN_MAX_BYTES) return false;
    window.localStorage.setItem(PLAN_STORAGE_KEY, raw);
  } catch {
    return false;
  }
  notify();
  return true;
}

export function clearPlan(): void {
  try {
    window.localStorage.removeItem(PLAN_STORAGE_KEY);
  } catch {
    // Nothing to remove when storage is blocked.
  }
  notify();
}

function subscribe(listener: () => void): () => void {
  listeners.add(listener);
  const onStorage = (event: StorageEvent) => {
    if (event.key === null || event.key === PLAN_STORAGE_KEY) listener();
  };
  window.addEventListener("storage", onStorage);
  return () => {
    listeners.delete(listener);
    window.removeEventListener("storage", onStorage);
  };
}

/** The saved plan, or null. Null on the server and in the first client render, then the saved value. */
export function useSavedPlan(): SavedPlan | null {
  const raw = useSyncExternalStore(subscribe, readRaw, () => null);
  return useMemo(() => parseSavedPlan(raw), [raw]);
}
