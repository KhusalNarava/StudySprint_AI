"use client";

import { MessageCircleQuestion } from "lucide-react";
import { useState } from "react";
import { FadeUp } from "@/components/system/motion";
import { ICON_STROKE } from "@/components/system/icons";
import { SectionCard } from "@/components/system/section-card";
import { Button, buttonClasses } from "@/components/ui/button";
import { cn } from "@/components/ui/cn";
import { Field, useFieldControl } from "@/components/ui/field";
import { controlClasses } from "@/components/ui/input";
import { COACH_MAX_QUESTION_LENGTH } from "@/lib/ai/schemas";
import type { ContextDigest } from "@/lib/types";
import { routeForAction } from "./next-actions";
import { ResultNotice, ResultSkeleton, SourceBadge } from "./result-parts";
import { useCoachRequest } from "./use-coach-request";

const INFO =
  "Ask about what to study, how to revise or how to catch up. The coach answers from the same short summary of your sessions that the plan uses, in a few sentences, and suggests up to three next steps. Each step opens a screen you already have.";

function QuestionBox({ value, onChange }: { value: string; onChange: (next: string) => void }) {
  const field = useFieldControl();
  return (
    <textarea
      {...field}
      rows={3}
      value={value}
      maxLength={COACH_MAX_QUESTION_LENGTH}
      onChange={(event) => onChange(event.target.value.slice(0, COACH_MAX_QUESTION_LENGTH))}
      placeholder="For example: how should I revise Physics before my test?"
      className={cn(controlClasses, "resize-y")}
    />
  );
}

export interface AskSectionProps {
  buildDigest: () => ContextDigest;
  /** Subject names the student studies, used to route a next step to History. */
  subjects: readonly string[];
  onLogSession?: () => void;
}

/** "Ask the coach": a short question, a short answer, and up to three next steps that open existing screens. */
export function AskSection({ buildDigest, subjects, onLogSession }: AskSectionProps) {
  const [question, setQuestion] = useState("");
  const { state, run } = useCoachRequest("coach");
  const loading = state.status === "loading";
  const ready = question.trim().length > 0;
  const fresh = state.status === "done" && state.result.mode === "coach" ? state : null;

  return (
    <SectionCard
      title="Ask the coach"
      headline="A short question gets a short answer and up to three next steps."
      info={INFO}
      infoLabel="How the coach answers"
    >
      <form
        className="flex flex-col gap-4"
        onSubmit={(event) => {
          event.preventDefault();
          if (ready && !loading) void run(buildDigest(), question);
        }}
      >
        <Field
          label="Your question"
          hint={
            <span className="tnum">
              {question.length} of {COACH_MAX_QUESTION_LENGTH} characters
            </span>
          }
        >
          <QuestionBox value={question} onChange={setQuestion} />
        </Field>
        <div>
          <Button type="submit" disabled={!ready || loading} aria-busy={loading}>
            <MessageCircleQuestion aria-hidden className="size-4" strokeWidth={ICON_STROKE} />
            {loading ? "Thinking" : "Ask the coach"}
          </Button>
        </div>

        {loading ? <ResultSkeleton label="The coach is thinking" /> : null}

        {fresh && fresh.result.mode === "coach" ? (
          <FadeUp key={fresh.result.answer} className="flex flex-col gap-3 border-t border-line pt-4">
            <div className="flex flex-wrap items-center gap-2">
              <SourceBadge source={fresh.result.source} />
            </div>
            <ResultNotice notice={fresh.notice} />
            <p className="wrap-anywhere text-sm text-ink">{fresh.result.answer}</p>
            {fresh.result.nextActions.length > 0 ? (
              <ul aria-label="Next steps" className="flex flex-col divide-y divide-line">
                {fresh.result.nextActions.map((action) => {
                  const route = routeForAction(action, subjects, Boolean(onLogSession));
                  return (
                    <li key={action} className="flex flex-col gap-2 py-3 first:pt-0 last:pb-0 sm:flex-row sm:items-center sm:justify-between sm:gap-4">
                      <p className="wrap-anywhere min-w-0 text-sm text-ink-muted">{action}</p>
                      {route.kind === "log" ? (
                        <Button variant="secondary" size="sm" onClick={onLogSession} className="w-fit">
                          {route.label}
                        </Button>
                      ) : (
                        <a href={route.href} className={buttonClasses("secondary", "sm", "w-fit")}>
                          {route.label}
                        </a>
                      )}
                    </li>
                  );
                })}
              </ul>
            ) : null}
          </FadeUp>
        ) : null}
      </form>
    </SectionCard>
  );
}
