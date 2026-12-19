// Subject display name and colour slot. Source: owner redesign brief, section 1.
// Pure. The stored subject key is built by makeSubjectKey in schemas.ts and is never changed here:
// this file only formats a name for display and picks one of eight colour slots from that key.
// The slot values (--subject-1 to --subject-8) are defined in app/globals.css.

import { makeSubjectKey, normalizeSubjectText } from "./schemas";

export const SUBJECT_COLOR_SLOTS = 8;

// Only a plain lowercase word (or a long all-caps one such as SCIENCE) is changed. An all-caps word of 2 to 5 letters (DSA, SQL, AI), a word with a digit or
// symbol (C++, 3D, 2nd), and any word that already holds a capital after its first letter (iOS, McGraw) stay as typed.
function capitalizeWord(word: string): string {
  const letters = Array.from(word);
  const first = letters[0];
  if (first === undefined) return "";
  const plainLetters = /^\p{L}+$/u.test(word);
  const longShout = plainLetters && word === word.toUpperCase() && letters.length > 5;
  if (plainLetters && (word === word.toLowerCase() || longShout)) return first.toUpperCase() + letters.slice(1).join("").toLowerCase();
  return word;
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

// Slot 0..7 from the plain hash. The same subject gets the same slot whatever its spelling: "Science", "science " and "SCIENCE" agree.
function hashSlot(subject: string): number {
  const key = typeof subject === "string" ? makeSubjectKey(subject) : "";
  return hashKey(key) % SUBJECT_COLOR_SLOTS;
}

/** Subject key (normalised name) to colour slot 0..7, for the set of subjects drawn together. */
export type SubjectColorMap = ReadonlyMap<string, number>;

/**
 * Colours for the subjects shown together. Each name keeps the slot of its plain hash. When two names
 * share a slot, the first in sorted order keeps it and each other walks to the next free slot, so one set
 * of subjects always gets the same colours, whatever order it arrives in. With more than 8 subjects the
 * slots are used again in the same order.
 */
export function subjectColorMap(subjects: Iterable<string>): SubjectColorMap {
  const keys = [...new Set([...subjects].map((subject) => (typeof subject === "string" ? makeSubjectKey(subject) : "")))].sort();
  const slots = new Map<string, number>();
  let taken = new Set<number>();
  const later: string[] = [];
  for (const key of keys) {
    const slot = hashKey(key) % SUBJECT_COLOR_SLOTS;
    if (taken.has(slot)) {
      later.push(key);
      continue;
    }
    taken.add(slot);
    slots.set(key, slot);
  }
  for (const key of later) {
    if (taken.size === SUBJECT_COLOR_SLOTS) taken = new Set();
    let slot = hashKey(key) % SUBJECT_COLOR_SLOTS;
    while (taken.has(slot)) slot = (slot + 1) % SUBJECT_COLOR_SLOTS;
    taken.add(slot);
    slots.set(key, slot);
  }
  return slots;
}

/** The colours for every subject the student has logged: the one map each screen builds, so a subject has one colour everywhere. */
export function sessionSubjectColors(sessions: readonly { subjectKey: string }[]): SubjectColorMap {
  return subjectColorMap(sessions.map((session) => session.subjectKey));
}

// Slot 0..7. With a map the slot comes from it; a subject not in the map (or no map) falls back to the plain hash.
export function subjectColorIndex(subject: string, map?: SubjectColorMap): number {
  const key = typeof subject === "string" ? makeSubjectKey(subject) : "";
  return map?.get(key) ?? hashSlot(subject);
}

// The CSS value for that slot, ready for a style prop: "var(--subject-3)".
export function subjectColorVar(subject: string, map?: SubjectColorMap): string {
  return `var(--subject-${subjectColorIndex(subject, map) + 1})`;
}