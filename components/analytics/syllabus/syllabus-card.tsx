"use client";

import { BookOpenCheck, ChevronDown } from "lucide-react";
import { useId, useMemo, useState } from "react";
import { useStudy } from "@/components/providers/study-provider";
import { ICON_STROKE } from "@/components/system/icons";
import { SectionCard } from "@/components/system/section-card";
import { ConfirmDialog } from "@/components/ui/confirm-dialog";
import { EmptyState } from "@/components/ui/empty-state";
import { weakestSubject } from "@/lib/selectors";
import { sessionSubjectColors, subjectColorVar, type SubjectColorMap } from "@/lib/subject-color";
import { overallSyllabusPercent, syllabusReadiness } from "@/lib/syllabus";
import type { Chapter } from "@/lib/types";
import { ChapterChecklist } from "./chapter-checklist";
import { ReadinessLine } from "./readiness-line";
import { SyllabusBar } from "./syllabus-bar";
import { buildSubjectRows, sameSubject, subjectSummary, type SubjectRow } from "./syllabus-model";

const INFO = (
  <>
    <p>
      Each chapter has a progress from 0% to 100%. A chapter is done at 100%. A subject&rsquo;s percent is the average
      of its chapters, and the overall percent is the average of all chapters.
    </p>
    <p className="mt-2">Saving a session can only raise a chapter. Here you can also lower it.</p>
  </>
);

function SubjectItem({
  row,
  open,
  onToggle,
  weakest,
  today,
  colors,
  onDelete,
}: {
  row: SubjectRow;
  open: boolean;
  onToggle: () => void;
  weakest: boolean;
  today: string;
  colors: SubjectColorMap;
  onDelete: (chapter: Chapter) => void;
}) {
  const { state } = useStudy();
  const panelId = useId();
  const readiness = syllabusReadiness(state, row.key, today);
  const summary = row.total === 0 ? `${row.name} - no chapters yet` : subjectSummary(row);
  return (
    <li className="flex flex-col gap-1.5 py-2">
      <h3>
        <button
          type="button"
          aria-expanded={open}
          aria-controls={panelId}
          onClick={onToggle}
          className="group flex min-h-11 w-full items-center rounded-md text-left hover:bg-surface-3"
        >
          <span className="flex w-full items-center gap-2.5 text-sm font-medium text-ink">
            <span aria-hidden className="size-2.5 shrink-0 rounded-full" style={{ backgroundColor: subjectColorVar(row.name, colors) }} />
            <span className="min-w-0 flex-1 break-words">{summary}</span>
            <ChevronDown
              aria-hidden
              strokeWidth={ICON_STROKE}
              className="size-4 shrink-0 text-ink-subtle transition-transform duration-fast ease-out group-aria-expanded:rotate-180"
            />
          </span>
        </button>
      </h3>
      {/* No bar without chapters: there is no progress to show, and an empty bar would only add a 0%. */}
      {row.total > 0 ? (
        <SyllabusBar
          percent={row.percent}
          color={subjectColorVar(row.name, colors)}
          label={`${row.name} syllabus`}
          valueText={`${row.done} of ${row.total} chapters done, ${row.percent}%`}
        />
      ) : null}
      {readiness ? <ReadinessLine subjectName={row.name} readiness={readiness} weakest={weakest} /> : null}
      <div id={panelId}>
        {open ? (
          <ChapterChecklist subjectKey={row.key} subjectName={row.name} chapters={row.chapters} onDelete={onDelete} />
        ) : null}
      </div>
    </li>
  );
}

/**
 * Analytics "Syllabus & Chapters": overall percent, one bar per subject ("Mathematics - 3 of 5 done, 64%"),
 * a checklist per subject, and a syllabus readiness estimate next to (never replacing) Weakest subject.
 * Reads and changes chapters through the store only.
 */
export function SyllabusCard({ today }: { today: string }) {
  const { state, dispatch } = useStudy();
  const [openKeys, setOpenKeys] = useState<ReadonlySet<string>>(new Set());
  const [pendingDelete, setPendingDelete] = useState<Chapter | null>(null);

  const rows = useMemo(() => buildSubjectRows(state), [state]);
  const colors = useMemo(() => sessionSubjectColors(state.sessions), [state.sessions]);
  const weakest = useMemo(() => weakestSubject(state.sessions, today)?.subject, [state.sessions, today]);
  const totalDone = rows.reduce((sum, row) => sum + row.done, 0);
  const totalChapters = rows.reduce((sum, row) => sum + row.total, 0);
  const overall = overallSyllabusPercent(state.syllabus);

  const toggle = (key: string) =>
    setOpenKeys((current) => {
      const next = new Set(current);
      if (!next.delete(key)) next.add(key);
      return next;
    });

  const headline =
    totalChapters === 0
      ? "Add your chapters to see how much of the syllabus is done."
      : `${overall}% of your syllabus is done. ${totalDone} of ${totalChapters} ${totalChapters === 1 ? "chapter is" : "chapters are"} complete.`;

  return (
    <SectionCard title="Syllabus & Chapters" headline={headline} info={INFO} infoLabel="How syllabus progress is calculated">
      {rows.length === 0 ? (
        <EmptyState
          icon={BookOpenCheck}
          title="No subjects yet"
          description="Add a new session, then add the chapters of that subject here or in the New study session window."
          headingLevel={3}
        />
      ) : (
        <>
          {totalChapters > 0 ? (
            <div className="mb-2 flex flex-col gap-2">
              <p className="flex items-baseline gap-2 text-sm text-ink-muted">
                <span className="hero-number tnum text-3xl font-semibold text-ink">{overall}%</span>
                overall
              </p>
              <SyllabusBar
                percent={overall}
                label="Overall syllabus"
                valueText={`${totalDone} of ${totalChapters} chapters done, ${overall}%`}
              />
            </div>
          ) : (
            <p className="mb-2 text-sm text-ink-muted">
              No chapters yet. Open a subject and add its chapters, for example Algebra, Geometry.
            </p>
          )}
          <ul className="flex flex-col divide-y divide-line">
            {rows.map((row) => (
              <SubjectItem
                key={row.key}
                row={row}
                open={openKeys.has(row.key)}
                onToggle={() => toggle(row.key)}
                weakest={sameSubject(weakest, row.key)}
                today={today}
                colors={colors}
                onDelete={setPendingDelete}
              />
            ))}
          </ul>
        </>
      )}
      <ConfirmDialog
        open={pendingDelete !== null}
        onOpenChange={(next) => {
          if (!next) setPendingDelete(null);
        }}
        title="Delete this chapter?"
        description={
          pendingDelete
            ? `This removes the chapter "${pendingDelete.title}" and its progress. Your sessions stay as they are.`
            : ""
        }
        confirmLabel="Delete chapter"
        onConfirm={() => {
          if (pendingDelete) dispatch({ type: "REMOVE_CHAPTER", chapterId: pendingDelete.id });
          setPendingDelete(null);
        }}
      />
    </SectionCard>
  );
}
