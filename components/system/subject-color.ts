/**
 * Subject colours (tokens --subject-1 to --subject-8 in app/globals.css). A subject gets its colour
 * from a stable hash of its normalised name, so "science", " Science " and "SCIENCE" share one colour
 * on every chart, badge and legend, and adding a subject never recolours the others.
 */
export const SUBJECT_COLOR_COUNT = 8;

/** Lower case, trimmed, inner spaces collapsed. */
export function normaliseSubjectKey(name: string): string {
  return name.trim().replace(/\s+/g, " ").toLowerCase();
}

/** 1 to 8. FNV-1a over the normalised name. */
export function subjectColorIndex(name: string): number {
  let hash = 0x811c9dc5;
  for (const char of normaliseSubjectKey(name)) {
    hash ^= char.codePointAt(0) ?? 0;
    hash = Math.imul(hash, 0x01000193) >>> 0;
  }
  return (hash % SUBJECT_COLOR_COUNT) + 1;
}

/** A CSS colour for style props and SVG fills, for example "var(--subject-3)". */
export function subjectColor(name: string): string {
  return `var(--subject-${subjectColorIndex(name)})`;
}
