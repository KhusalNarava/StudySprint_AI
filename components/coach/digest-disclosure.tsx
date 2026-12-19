import { ChevronDown } from "lucide-react";
import { ICON_STROKE } from "@/components/system/icons";
import { SectionCard } from "@/components/system/section-card";
import type { ContextDigest } from "@/lib/types";

/** The digest in plain words, so the student knows exactly what a coach request carries. */
export function describeDigest(digest: ContextDigest): string[] {
  const lines = [
    `Today's date (${digest.today}).`,
    `Your weekly goal: ${digest.weeklyGoalMinutes} minutes, with ${digest.weeklyLoggedMinutes} logged and ${digest.remainingGoalMinutes} left.`,
  ];
  const names = digest.subjectBreakdown.map((row) => row.subject);
  lines.push(
    names.length > 0
      ? `Each subject you study (${names.join(", ")}): minutes this week, average confidence, days since you last studied it, and up to 5 topics with their confidence.`
      : "No subjects yet, because you have not logged a session.",
  );
  if (digest.weakestSubject) lines.push(`Your weakest subject: ${digest.weakestSubject.subject}.`);
  if (digest.activeWeaknesses.length > 0) {
    lines.push(`${digest.activeWeaknesses.length} weakness ${digest.activeWeaknesses.length === 1 ? "note" : "notes"} you wrote, with subject and topic.`);
  }
  if (digest.studyToday) {
    lines.push("Your daily goal, how many subjects you studied today and your streak.");
  }
  if (digest.examProfile) {
    const exam = digest.examProfile;
    const date = exam.examDate ?? "no date set";
    const left =
      exam.daysRemaining === null
        ? "days left not set"
        : `${exam.daysRemaining} ${exam.daysRemaining === 1 ? "day" : "days"} left`;
    lines.push(`Exam: ${exam.examName}. Date: ${date}. ${left}.`);
  }
  if (digest.syllabus && digest.syllabus.length > 0) {
    lines.push("Chapters done and left for each subject.");
  }
  if (digest.currentPlanSummary) lines.push("A one-line summary of your saved plan.");
  return lines;
}

export function DigestDisclosure({ digest }: { digest: ContextDigest }) {
  return (
    <SectionCard
      title="What the coach sees"
      headline="Only a short summary leaves this screen, never your individual sessions."
      lift={false}
    >
      <details className="group">
        <summary className="inline-flex min-h-9 cursor-pointer list-none items-center gap-1.5 rounded-md text-sm font-medium text-accent pointer-coarse:min-h-11 [&::-webkit-details-marker]:hidden">
          <ChevronDown
            aria-hidden
            className="size-4 transition-transform duration-fast group-open:rotate-180"
            strokeWidth={ICON_STROKE}
          />
          Show what is sent
        </summary>
        <div className="mt-3 flex flex-col gap-3 text-sm text-ink-muted">
          <ul className="flex list-disc flex-col gap-1.5 pl-5">
            {describeDigest(digest).map((line) => (
              <li key={line} className="wrap-anywhere">
                {line}
              </li>
            ))}
          </ul>
          <p>
            Not sent: your session list and any ids. The summary goes to this app&apos;s
            server. With an AI key set there, it is passed to Google&apos;s Gemini model. Without a key, the server makes
            local guidance from it and nothing goes to an AI.
          </p>
        </div>
      </details>
    </SectionCard>
  );
}
