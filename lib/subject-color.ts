// Subject display name and colour slot. Source: owner redesign brief, section 1.
// Pure. The stored subject key is built by makeSubjectKey in schemas.ts and is never changed here:
// this file only formats a name for display and picks one of eight colour slots from that key.
// The slot values (--subject-1 to --subject-8) are defined in app/globals.css.

import { makeSubjectKey, normalizeSubjectText } from "./schemas";

export const SUBJECT_COLOR_SLOTS = 8;

function capitalizeWord(word: string): string {
  const letters = Array.from(word.toLowerCase());
  const first = letters[0];
  return first === undefined ? "" : first.toUpperCase() + letters.slice(1).join("");
}

// "science" becomes "Science", "  data   science " becomes "Data Science", "x-ray" becomes "X-Ray".
// shortcut: plain Title Case, so a typed acronym such as "AI" shows as "Ai"; keep as is unless the owner asks.
export function normaliseSubjectDisplay(subject: string): string {
  if (typeof subject !== "string") return "";
  return normalizeSubjectText(subject)
    .split(" ")
    .map((word) => word.split("-").map(capitalizeWord).join("-"))
    .join(" ");
}

// FNV-1a, 32 bit. Stable across runs, browsers and Node versions (no Math.random, no Map order).
function hashKey(key: string): number {
  let hash = 0x811c9dc5;
  for (let index = 0; index < key.length; index += 1) {
    hash ^= key.charCodeAt(index);
    hash = Math.imul(hash, 0x01000193) >>> 0;
  }
  return hash >>> 0;
}

// Slot 0..7. The same subject gets the same slot whatever its spelling: "Science", "science " and "SCIENCE" agree.
export function subjectColorIndex(subject: string): number {
  const key = typeof subject === "string" ? makeSubjectKey(subject) : "";
  return hashKey(key) % SUBJECT_COLOR_SLOTS;
}

// The CSS value for that slot, ready for a style prop: "var(--subject-3)".
export function subjectColorVar(subject: string): string {
  return `var(--subject-${subjectColorIndex(subject) + 1})`;
}
