import { Circle, Diamond, Hexagon, Square, Triangle, type LucideIcon } from "lucide-react";
import { cn } from "@/components/ui/cn";

// Five series, each with its own colour and its own shape, so the colour is never the only cue.
// The subject name is always printed next to the glyph. Full class names are written out so
// Tailwind can see them.
const SERIES: readonly { glyph: LucideIcon; colour: string }[] = [
  { glyph: Circle, colour: "text-chart-1" },
  { glyph: Square, colour: "text-chart-2" },
  { glyph: Triangle, colour: "text-chart-3" },
  { glyph: Diamond, colour: "text-chart-4" },
  { glyph: Hexagon, colour: "text-chart-5" },
];

/** The same subject always gets the same colour and shape: a small hash of its lower-case name. */
function seriesIndex(subject: string): number {
  let hash = 0;
  for (const char of subject.trim().toLowerCase()) hash = (hash * 31 + char.charCodeAt(0)) >>> 0;
  return hash % SERIES.length;
}

/** A subject as a small chip: a coloured glyph and the name. */
export function SubjectChip({ subject, className }: { subject: string; className?: string }) {
  const { glyph: Glyph, colour } = SERIES[seriesIndex(subject)];
  return (
    <span
      className={cn(
        "inline-flex max-w-full items-center gap-1.5 rounded-xs border border-line bg-surface-2 px-1.5 py-0.5 text-xs font-medium text-ink",
        className,
      )}
    >
      <Glyph aria-hidden className={cn("size-2.5 fill-current", colour)} strokeWidth={2} />
      <span className="min-w-0 wrap-anywhere">{subject}</span>
    </span>
  );
}
