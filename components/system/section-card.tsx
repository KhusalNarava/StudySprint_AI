import { useId, type ReactNode } from "react";
import { Card } from "@/components/ui/card";
import { cn } from "@/components/ui/cn";
import { InfoPopover } from "./info-popover";

export interface SectionCardProps {
  title: ReactNode;
  /** The "so what": one line stating the conclusion, shown under the title. */
  headline?: ReactNode;
  /** How-it-is-calculated text for the "?" popover. Omit for no popover. */
  info?: ReactNode;
  /** Names the "?" button. Default "How this is calculated". */
  infoLabel?: string;
  /** One footer action (a link or a secondary button), bottom left. */
  footer?: ReactNode;
  /** Right side of the title row, for example a segmented control. */
  controls?: ReactNode;
  headingLevel?: 2 | 3;
  /** Hover lift and spotlight. Default true; turn off for big charts. */
  lift?: boolean;
  className?: string;
  children?: ReactNode;
}

/**
 * Card anatomy used on every screen: title (+ ? popover), one-line headline, content, footer action.
 * The section is labelled by its title. Do not put a card inside it.
 */
export function SectionCard({
  title,
  headline,
  info,
  infoLabel = "How this is calculated",
  footer,
  controls,
  headingLevel = 2,
  lift = true,
  className,
  children,
}: SectionCardProps) {
  const titleId = useId();
  const Heading = `h${headingLevel}` as const;
  return (
    <Card as="section" aria-labelledby={titleId} lift={lift} className={cn("flex flex-col gap-4", className)}>
      <div className="flex flex-wrap items-start justify-between gap-x-4 gap-y-2">
        <div className="min-w-0">
          <div className="flex items-center gap-1">
            <Heading id={titleId} className="text-base font-semibold text-ink">
              {title}
            </Heading>
            {info ? <InfoPopover label={infoLabel}>{info}</InfoPopover> : null}
          </div>
          {headline ? <p className="mt-0.5 text-sm text-ink-muted">{headline}</p> : null}
        </div>
        {controls ? <div className="flex shrink-0 items-center gap-2">{controls}</div> : null}
      </div>
      {children ? <div className="min-w-0">{children}</div> : null}
      {footer ? <div className="flex flex-wrap items-center gap-2 border-t border-line pt-3">{footer}</div> : null}
    </Card>
  );
}
