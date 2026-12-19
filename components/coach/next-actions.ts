import { NEW_SESSION_LABEL } from "@/lib/labels";
import { historyHref } from "@/components/analytics/history-link";
import { makeSubjectKey } from "@/lib/schemas";

export type ActionRoute =
  | { kind: "link"; href: string; label: string }
  | { kind: "log"; label: string };

/**
 * Turns one next-action sentence into a button that opens an existing screen. The text is only
 * matched, never run or followed: a subject name in it opens that subject in History, a word like
 * "log" opens the New session form, and anything else opens History.
 */
export function routeForAction(text: string, subjects: readonly string[], canLog: boolean): ActionRoute {
  const lower = text.toLowerCase();
  const named = [...subjects]
    .sort((a, b) => b.length - a.length)
    .find((subject) => subject.trim() !== "" && lower.includes(subject.trim().toLowerCase()));
  if (named) return { kind: "link", href: historyHref(makeSubjectKey(named)), label: `Revise ${named} in History` };
  if (canLog && /\b(log|record|add)\b/i.test(text)) return { kind: "log", label: NEW_SESSION_LABEL };
  return { kind: "link", href: historyHref(), label: "Open History" };
}
