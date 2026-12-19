import {
  Circle,
  Diamond,
  Hexagon,
  Octagon,
  Pentagon,
  Square,
  Star,
  Triangle,
  type LucideIcon,
} from "lucide-react";
import { cn } from "@/components/ui/cn";
import { normaliseSubjectDisplay, subjectColorIndex, subjectColorVar, type SubjectColorMap } from "@/lib/subject-color";

// Eight colour slots, eight shapes: the glyph repeats the colour, so colour is never the only cue.
// The slot comes from the same map as every chart (lib/subject-color.ts), so a subject keeps its
// colour and its shape on every screen. The subject name is always printed next to the glyph.
const GLYPHS: readonly LucideIcon[] = [Circle, Square, Triangle, Diamond, Hexagon, Pentagon, Octagon, Star];

/** A subject as a small chip: a glyph in the subject colour, a soft tint of it, and the name. */
export function SubjectChip({ subject, colors, className }: { subject: string; colors?: SubjectColorMap; className?: string }) {
  const Glyph = GLYPHS[subjectColorIndex(subject, colors)];
  const colour = subjectColorVar(subject, colors);
  return (
    <span
      data-subject-chip
      className={cn(
        "inline-flex max-w-full items-center gap-1.5 rounded-full border border-line px-2 py-0.5 text-xs font-medium text-ink",
        className,
      )}
      style={{ backgroundColor: `color-mix(in srgb, ${colour} 14%, transparent)` }}
    >
      <Glyph aria-hidden className="size-3 shrink-0 fill-current" strokeWidth={2} style={{ color: colour }} />
      <span className="min-w-0 wrap-anywhere">{normaliseSubjectDisplay(subject) || subject}</span>
    </span>
  );
}
