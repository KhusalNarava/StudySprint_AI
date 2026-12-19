import { ArrowRight, CalendarRange, Hourglass, Lightbulb, Target, TrendingUp, type LucideIcon } from "lucide-react";
import { useId } from "react";
import { SectionCard } from "@/components/system/section-card";
import { buttonClasses } from "@/components/ui/button";
import { EmptyState } from "@/components/ui/empty-state";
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
    label: name ? `Show sessions for ${name} in History` : "Show sessions in History",
  };
}

/** Rule-based observations with the numbers behind them. Calm wording, never a cause. */
export function InsightsSection({ cards, emptyReason, subjectNames }: InsightsSectionProps) {
  const listId = useId();
  const enough = emptyReason.have >= emptyReason.needed;

  return (
    <SectionCard
      title="Insights"
      headline={
        cards.length > 0
          ? `${cards.length === 1 ? "One thing" : `${cards.length} things`} worth a look from your last ${INSIGHT_WINDOW_DAYS} days.`
          : "Short observations from your own records."
      }
      infoLabel="How insights are made"
      info={
        <>
          Observations from your own records, worked out on this device by fixed rules. They always use the last{" "}
          {INSIGHT_WINDOW_DAYS} days, whichever window is chosen above. They point at patterns worth a look and do not
          explain why a pattern happens.
        </>
      }
      lift={false}
    >
      {cards.length === 0 ? (
        <EmptyState
          icon={Lightbulb}
          headingLevel={3}
          title={enough ? "Nothing stands out yet" : "Not enough sessions for insights yet"}
          description={
            enough
              ? `You have ${plural(emptyReason.have, "session")} in the last ${INSIGHT_WINDOW_DAYS} days, and none of the insight rules found something to point out. This can change as you log more sessions.`
              : `Insights need at least ${emptyReason.needed} sessions in the last ${INSIGHT_WINDOW_DAYS} days. You have ${emptyReason.have} so far.`
          }
        />
      ) : (
        <ul className="flex flex-col divide-y divide-line">
          {cards.map((card, index) => {
            // A positive card (most time, high confidence) needs no action.
            const link = card.action && card.kind !== "time_share_high_confidence" ? actionLink(card.action, subjectNames) : null;
            const KindIcon = KIND_ICON[card.kind] ?? Lightbulb;
            return (
              <li key={card.id} className="min-w-0 py-4 first:pt-0 last:pb-0">
                <article
                  aria-labelledby={`${listId}-card-${index}`}
                  className="flex min-w-0 flex-col gap-3 sm:flex-row sm:items-start sm:justify-between sm:gap-6"
                >
                  <div className="flex min-w-0 items-start gap-3">
                    <span className="inline-flex size-8 shrink-0 items-center justify-center rounded-md bg-accent-soft text-accent-soft-ink">
                      <KindIcon aria-hidden className="size-4" strokeWidth={1.75} />
                    </span>
                    <div className="min-w-0">
                      <h3 id={`${listId}-card-${index}`} className="break-words text-base font-semibold text-ink">
                        {card.title}
                      </h3>
                      <p className="mt-1 text-sm text-ink-muted">{card.body}</p>
                      <div className="mt-2 flex flex-wrap items-baseline gap-x-3 gap-y-1">
                        <p className="eyebrow">Based on</p>
                        <ul className="flex flex-wrap gap-x-3 gap-y-1">
                          {card.evidence.map((line) => (
                            <li key={line} className="tnum min-w-0 max-w-full text-xs text-ink-subtle">
                              {line}
                            </li>
                          ))}
                        </ul>
                      </div>
                    </div>
                  </div>
                  {link ? (
                    <a href={link.href} className={buttonClasses("secondary", "sm", "max-w-full self-start text-left sm:max-w-64 sm:shrink-0")}>
                      <span className="min-w-0">{link.label}</span>
                      <ArrowRight aria-hidden className="size-4" />
                    </a>
                  ) : null}
                </article>
              </li>
            );
          })}
        </ul>
      )}
    </SectionCard>
  );
}
