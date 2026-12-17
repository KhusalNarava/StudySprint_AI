import { ArrowRight } from "lucide-react";
import { useId } from "react";
import { buttonClasses } from "@/components/ui/button";
import { INSIGHT_WINDOW_DAYS, type InsightAction, type InsightCard } from "@/lib/insights";
import { historyHref } from "./history-link";
import { plural } from "./format";

export interface InsightsSectionProps {
  cards: readonly InsightCard[];
  /** From insightsEmptyReason: `needed` is the minimum total, `have` what the last 30 days hold. */
  emptyReason: { needed: number; have: number };
  /** subjectKey -> display name, so a link can say which subject it opens. */
  subjectNames: ReadonlyMap<string, string>;
}

function actionLink(action: InsightAction, names: ReadonlyMap<string, string>): { href: string; label: string } {
  if (action.kind === "open_alerts") return { href: "#workspace", label: "See alerts in your workspace" };
  const name = action.subjectKey ? names.get(action.subjectKey) : undefined;
  return {
    href: historyHref(action.subjectKey),
    label: name ? `Show entries for ${name} in History` : "Show entries in History",
  };
}

/** Rule-based observations with the numbers behind them. Calm wording, never a cause. */
export function InsightsSection({ cards, emptyReason, subjectNames }: InsightsSectionProps) {
  const headingId = useId();
  const enough = emptyReason.have >= emptyReason.needed;

  return (
    <section aria-labelledby={headingId} className="flex flex-col gap-4 border-t border-line pt-6">
      <div>
        <h2 id={headingId} className="font-serif text-xl font-semibold text-ink">
          Insights
        </h2>
        <p className="mt-1 max-w-prose text-sm text-ink-muted">
          Observations from your own records, worked out on this device by fixed rules. They always use the last{" "}
          {INSIGHT_WINDOW_DAYS} days, whichever window is chosen above. They point at patterns worth a look and do not
          explain why a pattern happens.
        </p>
      </div>

      {cards.length === 0 ? (
        <div className="max-w-prose rounded-lg border border-dashed border-line-strong px-4 py-6 text-sm text-ink-muted">
          {enough ? (
            <>
              <p className="font-semibold text-ink">Nothing stands out yet</p>
              <p className="mt-1">
                You have {plural(emptyReason.have, "session")} in the last {INSIGHT_WINDOW_DAYS} days, and none of the
                insight rules found something to point out. This can change as you log more sessions.
              </p>
            </>
          ) : (
            <>
              <p className="font-semibold text-ink">Not enough sessions for insights yet</p>
              <p className="mt-1">
                Insights need at least {emptyReason.needed} sessions in the last {INSIGHT_WINDOW_DAYS} days. You have{" "}
                {emptyReason.have} so far.
              </p>
            </>
          )}
        </div>
      ) : (
        <ul className="grid gap-4 lg:grid-cols-2">
          {cards.map((card, index) => {
            const link = card.action ? actionLink(card.action, subjectNames) : null;
            return (
              <li key={card.id} className="min-w-0">
                <article
                  aria-labelledby={`${headingId}-card-${index}`}
                  className="flex h-full flex-col gap-3 rounded-lg border border-line bg-surface p-4"
                >
                  <h3 id={`${headingId}-card-${index}`} className="break-words text-base font-semibold text-ink">
                    {card.title}
                  </h3>
                  <p className="text-sm text-ink">{card.body}</p>
                  <div>
                    <p className="text-xs font-medium text-ink-muted">Based on</p>
                    <ul className="mt-1 list-disc space-y-1 pl-5 text-sm text-ink-muted">
                      {card.evidence.map((line) => (
                        <li key={line} className="tnum">
                          {line}
                        </li>
                      ))}
                    </ul>
                  </div>
                  {link ? (
                    <div className="mt-auto pt-1">
                      <a href={link.href} className={buttonClasses("secondary", "md")}>
                        {link.label}
                        <ArrowRight aria-hidden className="size-4" />
                      </a>
                    </div>
                  ) : null}
                </article>
              </li>
            );
          })}
        </ul>
      )}
    </section>
  );
}
