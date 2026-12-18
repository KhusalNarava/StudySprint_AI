import { ArrowRight, CalendarRange, Hourglass, Lightbulb, Target, TrendingUp, type LucideIcon } from "lucide-react";
import { useId } from "react";
import { buttonClasses } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { INSIGHT_WINDOW_DAYS, type InsightAction, type InsightCard } from "@/lib/insights";
import { historyHref } from "./history-link";
import { plural } from "./format";
import { HowItWorks } from "./how-it-works";
import { SectionEmpty, SectionHeader } from "./section-parts";

export interface InsightsSectionProps {
  cards: readonly InsightCard[];
  /** From insightsEmptyReason: `needed` is the minimum total, `have` what the last 30 days hold. */
  emptyReason: { needed: number; have: number };
  /** subjectKey -> display name, so a link can say which subject it opens. */
  subjectNames: ReadonlyMap<string, string>;
}

// One quiet icon per rule, so cards are told apart at a glance. Anything unlisted gets the lightbulb.
const KIND_ICON: Partial<Record<InsightCard["kind"], LucideIcon>> = {
  neglected_low_confidence: Hourglass,
  effort_trap: Target,
  time_share_high_confidence: TrendingUp,
  goal_gap_shift: CalendarRange,
};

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
    <section aria-labelledby={headingId} className="flex min-w-0 flex-col gap-4">
      <SectionHeader headingId={headingId} title="Insights" summary="Short observations from your own records.">
        <HowItWorks>
          <p>
            Observations from your own records, worked out on this device by fixed rules. They always use the last{" "}
            {INSIGHT_WINDOW_DAYS} days, whichever window is chosen above. They point at patterns worth a look and do not
            explain why a pattern happens.
          </p>
        </HowItWorks>
      </SectionHeader>

      {cards.length === 0 ? (
        <SectionEmpty icon={Lightbulb} title={enough ? "Nothing stands out yet" : "Not enough sessions for insights yet"}>
          {enough ? (
            <p className="mt-1">
              You have {plural(emptyReason.have, "session")} in the last {INSIGHT_WINDOW_DAYS} days, and none of the
              insight rules found something to point out. This can change as you log more sessions.
            </p>
          ) : (
            <p className="mt-1">
              Insights need at least {emptyReason.needed} sessions in the last {INSIGHT_WINDOW_DAYS} days. You have{" "}
              {emptyReason.have} so far.
            </p>
          )}
        </SectionEmpty>
      ) : (
        <ul className="grid gap-4 lg:grid-cols-3">
          {cards.map((card, index) => {
            const link = card.action ? actionLink(card.action, subjectNames) : null;
            const KindIcon = KIND_ICON[card.kind] ?? Lightbulb;
            return (
              <li key={card.id} className="min-w-0">
                <Card
                  padding="sm"
                  className="h-full transition-[border-color,box-shadow] duration-fast ease-out hover:border-line-hover hover:shadow-raised"
                >
                  <article aria-labelledby={`${headingId}-card-${index}`} className="flex h-full flex-col gap-3">
                    <div className="flex items-start gap-3">
                      <span className="inline-flex size-8 shrink-0 items-center justify-center rounded-md bg-accent-soft text-accent-soft-ink">
                        <KindIcon aria-hidden className="size-4" strokeWidth={1.75} />
                      </span>
                      <h3 id={`${headingId}-card-${index}`} className="min-w-0 break-words text-base font-semibold text-ink">
                        {card.title}
                      </h3>
                    </div>
                    <p className="text-sm text-ink-muted">{card.body}</p>
                    <div className="flex flex-col gap-1.5 border-t border-line pt-3">
                      <p className="eyebrow">Based on</p>
                      <ul className="flex flex-wrap gap-1.5">
                        {card.evidence.map((line) => (
                          <li
                            key={line}
                            className="tnum min-w-0 max-w-full rounded-sm bg-surface-3 px-2 py-0.5 text-xs text-ink-muted"
                          >
                            {line}
                          </li>
                        ))}
                      </ul>
                    </div>
                    {link ? (
                      <div className="mt-auto pt-1">
                        <a href={link.href} className={buttonClasses("secondary", "md", "w-full text-left sm:w-auto")}>
                          <span className="min-w-0">{link.label}</span>
                          <ArrowRight aria-hidden className="size-4" />
                        </a>
                      </div>
                    ) : null}
                  </article>
                </Card>
              </li>
            );
          })}
        </ul>
      )}
    </section>
  );
}
