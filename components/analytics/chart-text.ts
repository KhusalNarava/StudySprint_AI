// Text helpers for chart labels. Subject names can be long; the full name always stays available
// in a <title> and in the table beside the chart, so shortening here never hides information.

/** Colour for every piece of SVG text in a chart: the subtle ink token (4.5:1 or more on the card surface, dark and light). */
export const CHART_TEXT_FILL = "var(--ink-subtle)";

/**
 * Shortens `name` to at most `max` characters by cutting out the middle, so two names that
 * start alike ("Physics Paper 1", "Physics Paper 2") stay different at the end.
 */
export function truncateMiddle(name: string, max: number): string {
  const chars = [...name];
  if (chars.length <= max) return name;
  const keep = Math.max(2, max - 1);
  const head = Math.ceil(keep * 0.6);
  const tail = keep - head;
  return `${chars.slice(0, head).join("")}\u2026${chars.slice(chars.length - tail).join("")}`;
}

/**
 * Splits `name` into at most `maxLines` lines of at most `lineChars` characters, breaking at spaces.
 * Anything that still does not fit is cut in the middle of the last line.
 */
export function wrapLabel(name: string, lineChars: number, maxLines: number): string[] {
  const words = name.split(" ").filter((word) => word !== "");
  const lines: string[] = [];
  let current = "";
  for (const word of words) {
    const next = current === "" ? word : `${current} ${word}`;
    if ([...next].length <= lineChars || current === "") {
      current = next;
    } else {
      lines.push(current);
      current = word;
    }
  }
  if (current !== "") lines.push(current);
  const kept = lines.slice(0, maxLines);
  if (lines.length > maxLines) kept[maxLines - 1] = lines.slice(maxLines - 1).join(" ");
  return kept.map((line) => truncateMiddle(line, lineChars));
}
