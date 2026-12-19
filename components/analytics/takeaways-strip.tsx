"use client";

import { Lightbulb } from "lucide-react";
import { SectionCard } from "@/components/system/section-card";
import { Button } from "@/components/ui/button";
import type { Takeaway } from "@/lib/takeaways";

export interface TakeawaysStripProps {
  takeaways: readonly Takeaway[];
  /** subjectKey -> display name, to fill the log form with the subject. */
  subjectNames: ReadonlyMap<string, string>;
  /** Opens the log dialog, with the subject filled in when there is one. */
  onAct: (subject?: string) => void;
}

/**
 * The opening strip of Analytics: at most 3 short sentences from lib/takeaways, each with one action.
 * "Log a session" and "Revise" both open the log dialog (Revise fills the subject in, like the freshness list).
 * Nothing is drawn when there are no takeaways.
 */
export function TakeawaysStrip({ takeaways, subjectNames, onAct }: TakeawaysStripProps) {
  if (takeaways.length === 0) return null;
  return (
    <SectionCard
      title="Takeaways"
      infoLabel="How takeaways are made"
      info="Short notes worked out from your own sessions by fixed rules, on this device. They are not advice from an AI."
      lift={false}
    >
      <ul className="flex flex-col divide-y divide-line">
        {takeaways.map((item) => {
          const action = item.action;
          const subject = action?.subjectKey ? (subjectNames.get(action.subjectKey) ?? action.subjectKey) : undefined;
          return (
            <li
              key={item.id}
              className="flex min-w-0 flex-col gap-2 py-3 first:pt-0 last:pb-0 sm:flex-row sm:items-center sm:justify-between sm:gap-6"
            >
              <p className="flex min-w-0 items-start gap-3 text-sm text-ink">
                <span className="mt-0.5 inline-flex size-6 shrink-0 items-center justify-center rounded-md bg-accent-soft text-accent-soft-ink">
                  <Lightbulb aria-hidden className="size-3.5" strokeWidth={1.75} />
                </span>
                <span className="min-w-0">{item.text}</span>
              </p>
              {action ? (
                <Button
                  variant="secondary"
                  size="sm"
                  aria-label={
                    subject
                      ? action.kind === "log-session"
                        ? `${action.label} for ${subject}`
                        : `${action.label} ${subject}, from takeaways`
                      : undefined
                  }
                  onClick={() => onAct(subject)}
                  className="self-start sm:self-center"
                >
                  {action.label}
                </Button>
              ) : null}
            </li>
          );
        })}
      </ul>
    </SectionCard>
  );
}
