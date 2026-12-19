import { Badge } from "@/components/ui/badge";
import { InfoPopover } from "@/components/system/info-popover";
import { READINESS_FRESHNESS_DAYS, type SyllabusReadiness } from "@/lib/syllabus";

/** The 50/30/20 formula, with this subject's three parts. Shown in the "?" popover. */
function ReadinessInfo({ readiness }: { readiness: SyllabusReadiness }) {
  return (
    <>
      <p>
        A planning estimate, not a prediction of your result. It is 50% syllabus progress, 30% average confidence
        and 20% revision freshness.
      </p>
      <p className="mt-2 tnum">
        Here: syllabus {readiness.syllabusPercent}%, confidence {readiness.confidencePercent}%, freshness{" "}
        {readiness.freshnessPercent}%. Freshness is 100% when you studied today and falls to 0% after{" "}
        {READINESS_FRESHNESS_DAYS} days.
      </p>
      <p className="mt-2">It sits next to Weakest subject, which looks at confidence only, and does not replace it.</p>
    </>
  );
}

export interface ReadinessLineProps {
  subjectName: string;
  readiness: SyllabusReadiness;
  /** True when this subject is the one Weakest subject names. */
  weakest: boolean;
}

/** "Syllabus readiness 62 of 100, planning estimate" with its "?" and, for the weakest subject, a tag. */
export function ReadinessLine({ subjectName, readiness, weakest }: ReadinessLineProps) {
  return (
    <div className="flex flex-wrap items-center gap-x-2 gap-y-1 text-sm text-ink-muted">
      <span>Syllabus readiness</span>
      <span className="tnum font-semibold text-ink">{readiness.score}</span>
      <span className="tnum text-ink-subtle">of 100</span>
      <Badge variant="neutral">planning estimate</Badge>
      <InfoPopover label={`How the syllabus readiness of ${subjectName} is calculated`} align="start">
        <ReadinessInfo readiness={readiness} />
      </InfoPopover>
      {weakest ? <Badge variant="warning">Weakest subject</Badge> : null}
    </div>
  );
}
