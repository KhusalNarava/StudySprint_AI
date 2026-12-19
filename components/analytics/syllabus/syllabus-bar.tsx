import { cn } from "@/components/ui/cn";

export interface SyllabusBarProps {
  /** 0 to 100. */
  percent: number;
  /** Fill colour: a subject colour token such as "var(--subject-2)". Default is the accent. */
  color?: string;
  label: string;
  valueText: string;
  className?: string;
}

/** A thin progress bar. The fill grows with scaleX only (transform), on mount and on every change. */
export function SyllabusBar({ percent, color, label, valueText, className }: SyllabusBarProps) {
  const value = Number.isFinite(percent) ? Math.min(100, Math.max(0, percent)) : 0;
  return (
    <div
      role="progressbar"
      aria-label={label}
      aria-valuemin={0}
      aria-valuemax={100}
      aria-valuenow={value}
      aria-valuetext={valueText}
      className={cn("h-2 w-full overflow-hidden rounded-full bg-surface-4", className)}
    >
      <div
        className={cn(
          "h-full w-full origin-left rounded-full transition-transform duration-slow ease-out motion-safe:animate-grow-x",
          color ? undefined : "bg-accent-solid",
        )}
        style={{ transform: `scaleX(${value / 100})`, ...(color ? { backgroundColor: color } : {}) }}
      />
    </div>
  );
}
