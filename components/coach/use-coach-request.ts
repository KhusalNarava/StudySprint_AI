"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { requestCoach } from "@/lib/ai/client";
import { buildFallback } from "@/lib/ai/fallback";
import type { CoachMode, CoachSuccess } from "@/lib/ai/schemas";
import type { ContextDigest } from "@/lib/types";

export type CoachNotice = "offline" | "error" | null;

export type CoachRequestState =
  | { status: "idle" }
  | { status: "loading" }
  | { status: "done"; result: CoachSuccess; notice: CoachNotice };

function localResult(mode: CoachMode, digest: ContextDigest): CoachSuccess {
  return { ...buildFallback(mode, digest), ok: true, source: "local" };
}

/**
 * One coach request at a time for one mode. A new run cancels the one before it, and an answer
 * that arrives after the screen closed is dropped. Offline, or if the request ever throws, the
 * student gets the local guidance with a calm notice, never a raw error.
 */
export function useCoachRequest(mode: CoachMode) {
  const [state, setState] = useState<CoachRequestState>({ status: "idle" });
  const controller = useRef<AbortController | null>(null);

  useEffect(() => () => controller.current?.abort(), []);

  const run = useCallback(
    async (digest: ContextDigest, question?: string) => {
      controller.current?.abort();
      const mine = new AbortController();
      controller.current = mine;
      setState({ status: "loading" });

      let result: CoachSuccess;
      let notice: CoachNotice = null;
      if (typeof navigator !== "undefined" && navigator.onLine === false) {
        result = localResult(mode, digest);
        notice = "offline";
      } else {
        try {
          result = await requestCoach(mode, digest, question, { signal: mine.signal });
        } catch {
          result = localResult(mode, digest);
          notice = "error";
        }
      }
      if (mine.signal.aborted) return;
      setState({ status: "done", result, notice });
    },
    [mode],
  );

  const reset = useCallback(() => {
    controller.current?.abort();
    setState({ status: "idle" });
  }, []);

  return { state, run, reset };
}
