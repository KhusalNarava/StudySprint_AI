import { makeSubjectKey } from "@/lib/schemas";

/**
 * Link into the History view with one subject already chosen: `#history?subject=<key>`.
 * The key is percent-encoded, so a subject such as "c++ & c#" stays one value.
 */
export function historyHref(subjectKey?: string): string {
  return subjectKey ? `#history?subject=${encodeURIComponent(subjectKey)}` : "#history";
}

/**
 * Reads the `subject` value from a location hash such as "#history?subject=physics".
 * Returns "" when there is none. The value is normalised like a subject key (trimmed,
 * spaces collapsed, lower-case), and a malformed percent-escape never throws.
 */
export function readSubjectFromHash(hash: string): string {
  const query = hash.indexOf("?");
  if (query === -1) return "";
  const value = new URLSearchParams(hash.slice(query + 1)).get("subject");
  return value === null ? "" : makeSubjectKey(value);
}
