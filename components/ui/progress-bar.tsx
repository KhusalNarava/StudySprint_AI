import { useId, type ReactNode } from "react";
import { cn } from "./cn";

export interface ProgressBarProps {
  /** Current amount. Clamped between 0 and max. */
  value: number;
  /** Amount that counts as 100%. Must be above 0. Default 100. */
  max?: number;
  /** Visible label, for example "Weekly goal". */
  label: ReactNode;
  /** Readable value, for example "6 h 30 min of 10 h". Also the aria-valuetext. */
  valueText: string;
  tone?: "accent" | "success";
  className?: string;
}

export function ProgressBar({
  value,
  max = 100,
  label,
  valueText,
  tone = "accent",
  className,
}: ProgressBarProps) {
  const labelId = useId();
  const safeMax = max > 0 ? max : 1;
  const safeValue = Number.isFinite(value)
    ? Math.min(Math.max(value, 0), safeMax)
    : 0;
  const percent = (safeValue / safeMax) * 100;

  return (
    <div className={cn("min-w-0", className)}>
      <div className="mb-1.5 flex flex-wrap items-baseline justify-between gap-x-3 text-sm">
        <span id={labelId} className="font-medium text-ink">
          {label}
        </span>
        <span className="tnum text-ink-muted">{valueText}</span>
      </div>
      <div
        role="progressbar"
        aria-labelledby={labelId}
        aria-valuemin={0}
        aria-valuemax={safeMax}
        aria-valuenow={safeValue}
        aria-valuetext={valueText}
        className="h-1.5 w-full overflow-hidden rounded-full bg-surface-4"
      >
        <div
          className={cn(
            // scaleX, not width: the fill grows on transform only, on mount (grow-x) and on every change.
            "h-full w-full origin-left rounded-full transition-transform duration-slow ease-out motion-safe:animate-grow-x",
            tone === "success" ? "bg-success" : "bg-accent-solid",
          )}
          style={{ transform: `scaleX(${percent / 100})` }}
        />
      </div>
    </div>
  );
}
