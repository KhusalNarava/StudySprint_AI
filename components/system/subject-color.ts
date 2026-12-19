/**
 * Subject colours (tokens --subject-1 to --subject-8 in app/globals.css). One source: lib/subject-color.ts.
 * This file keeps the 1 to 8 numbering the design system uses.
 */
import { makeSubjectKey } from "@/lib/schemas";
import {
  SUBJECT_COLOR_SLOTS,
  subjectColorIndex as slotIndex,
  subjectColorVar,
  type SubjectColorMap,
} from "@/lib/subject-color";

export { subjectColorMap } from "@/lib/subject-color";
export type { SubjectColorMap } from "@/lib/subject-color";

export const SUBJECT_COLOR_COUNT = SUBJECT_COLOR_SLOTS;

/** Lower case, trimmed, inner spaces collapsed. */
export function normaliseSubjectKey(name: string): string {
  return makeSubjectKey(name);
}

/** 1 to 8. */
export function subjectColorIndex(name: string, map?: SubjectColorMap): number {
  return slotIndex(name, map) + 1;
}

/** A CSS colour for style props and SVG fills, for example "var(--subject-3)". */
export function subjectColor(name: string, map?: SubjectColorMap): string {
  return subjectColorVar(name, map);
}