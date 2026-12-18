"use client";

import { useId } from "react";
import { buttonClasses } from "@/components/ui/button";
import { formatAverage, type EffortConfidenceMatrix, type MatrixSubject } from "@/lib/analytics";
import {
  QUADRANT_LABEL,
  QUADRANT_MEANING,
  QUADRANT_ORDER,
  describeMatrixReason,
  formatTime,
  plural,
} from "./format";
import { historyHref } from "./history-link";
import { MatrixChart } from "./matrix-chart";
import { QuadrantGlyph } from "./quadrant-glyph";
import { useMinWidth } from "./use-min-width";

/** Below this width the chart is left out. Phones still get a shorter chart. */
export const CHART_MIN_WIDTH_PX = 320;
const WIDE_CHART_PX = 640;
const TABLE_MIN_WIDTH_PX = 768;

function HistoryLink({ subject }: { subject: MatrixSubject }) {
  return (
    <a
      href={historyHref(subject.subjectKey)}
      aria-label={`Show entries for ${subject.subject} in History`}
      className={buttonClasses("secondary", "md")}
    >
      History
    </a>
  );
}

function Group({ subject }: { subject: MatrixSubject }) {
  return (
    <span className="inline-flex items-center gap-2 font-medium text-ink">
      <QuadrantGlyph quadrant={subject.quadrant} />
      {QUADRANT_LABEL[subject.quadrant]}
    </span>
  );
}

function MatrixTable({ matrix }: { matrix: EffortConfidenceMatrix }) {
  return (
    <table className="w-full table-fixed border-collapse text-left text-sm">
      <caption className="sr-only">
        Time studied, average confidence and group for each subject in this window
      </caption>
      <thead className="border-b border-line-strong text-ink-muted">
        <tr>
          <th scope="col" className="w-[18%] py-2 pr-3 font-medium">Subject</th>
          <th scope="col" className="w-[11%] py-2 pr-3 font-medium">Time</th>
          <th scope="col" className="w-[10%] py-2 pr-3 font-medium">Sessions</th>
          <th scope="col" className="w-[13%] py-2 pr-3 font-medium">Average confidence (of 5)</th>
          <th scope="col" className="py-2 pr-3 font-medium">Group and how it was decided</th>
          <th scope="col" className="w-28 py-2 font-medium">Entries</th>
        </tr>
      </thead>
      <tbody>
        {matrix.subjects.map((subject) => (
          <tr key={subject.subjectKey} className="border-b border-line align-top">
            <th scope="row" className="break-words py-3 pr-3 font-semibold text-ink">{subject.subject}</th>
            <td className="tnum py-3 pr-3">{formatTime(subject.minutes)}</td>
            <td className="tnum py-3 pr-3">{subject.sessions}</td>
            <td className="tnum py-3 pr-3">{formatAverage(subject.averageConfidence)}</td>
            <td className="py-3 pr-3">
              <Group subject={subject} />
              <p className="mt-1 text-ink-muted">{describeMatrixReason(subject, matrix)}</p>
            </td>
            <td className="py-3">
              <HistoryLink subject={subject} />
            </td>
          </tr>
        ))}
      </tbody>
    </table>
  );
}

function MatrixStack({ matrix, labelId }: { matrix: EffortConfidenceMatrix; labelId: string }) {
  return (
    <ul aria-labelledby={labelId} className="flex flex-col gap-3">
      {matrix.subjects.map((subject) => (
        <li key={subject.subjectKey} className="min-w-0 rounded-lg border border-line bg-surface p-4">
          <p className="break-words font-semibold text-ink">{subject.subject}</p>
          <p className="mt-1 text-sm">
            <Group subject={subject} />
          </p>
          <dl className="tnum mt-2 grid grid-cols-3 gap-2 text-sm">
            <div>
              <dt className="text-xs text-ink-muted">Time</dt>
              <dd>{formatTime(subject.minutes)}</dd>
            </div>
            <div>
              <dt className="text-xs text-ink-muted">Sessions</dt>
              <dd>{subject.sessions}</dd>
            </div>
            <div>
              <dt className="text-xs text-ink-muted">Average (of 5)</dt>
              <dd>{formatAverage(subject.averageConfidence)}</dd>
            </div>
          </dl>
          <details className="mt-2 text-sm">
            <summary className="inline-flex min-h-11 cursor-pointer items-center text-accent">
              Why this group
            </summary>
            <p className="text-ink-muted">{describeMatrixReason(subject, matrix)}</p>
          </details>
          <div className="mt-3">
            <HistoryLink subject={subject} />
          </div>
        </li>
      ))}
    </ul>
  );
}

function Legend({ matrix }: { matrix: EffortConfidenceMatrix }) {
  const present = new Set(matrix.subjects.map((subject) => subject.quadrant));
  return (
    <ul aria-label="Groups" className="grid gap-x-6 gap-y-2 text-sm sm:grid-cols-2">
      {QUADRANT_ORDER.map((quadrant) => (
        <li key={quadrant} className="flex min-w-0 items-start gap-2">
          <span className="mt-1">
            <QuadrantGlyph quadrant={quadrant} />
          </span>
          <span className="min-w-0">
            <span className="font-medium text-ink">{QUADRANT_LABEL[quadrant]}</span>
            <span className="text-ink-muted">
              {": "}
              {QUADRANT_MEANING[quadrant]}
              {present.has(quadrant) ? "" : " (none in this window)"}
            </span>
          </span>
        </li>
      ))}
    </ul>
  );
}

export interface MatrixSectionProps {
  matrix: EffortConfidenceMatrix;
  /** Plain words for the window, for example "Last 30 days: 19 Nov to 18 Dec". */
  windowSentence: string;
}

/** Effort vs. Confidence: the chart, the rule that decides "high" and "low", and the table. */
export function MatrixSection({ matrix, windowSentence }: MatrixSectionProps) {
  const headingId = useId();
  const tableLabelId = useId();
  const showChart = useMinWidth(CHART_MIN_WIDTH_PX);
  const wideChart = useMinWidth(WIDE_CHART_PX);
  const showTable = useMinWidth(TABLE_MIN_WIDTH_PX);
  const low = formatAverage(matrix.lowThreshold);
  const high = formatAverage(matrix.highThreshold);
  const notPlaced = matrix.subjects.length > 0 && matrix.subjects.every((subject) => subject.reason === "not_enough_data");

  return (
    <section aria-labelledby={headingId} className="flex flex-col gap-4 border-t border-line pt-6">
      <div>
        <h2 id={headingId} className="font-serif text-xl font-semibold text-ink">
          Effort vs. confidence
        </h2>
        <p className="mt-1 max-w-prose text-sm text-ink-muted">
          Each subject is placed by the time you studied it and your average confidence in it.{" "}
          {windowSentence}.
        </p>
      </div>

      {matrix.subjects.length === 0 ? (
        <p className="max-w-prose rounded-lg border border-dashed border-line-strong px-4 py-6 text-sm text-ink-muted">
          No sessions fall inside this window, so there is nothing to place yet. Choose a longer window or add a
          study entry.
        </p>
      ) : (
        <>
          <div className="flex max-w-prose flex-col gap-2 text-sm text-ink">
            <p>
              How high and low are decided in this window: more time means at or above the median of{" "}
              {formatTime(matrix.medianMinutes)} across your subjects. Low confidence means an average of {low} or lower,
              and high confidence means {high} or higher. Averages in between are shown as Developing.
            </p>
            <p className="text-ink-muted">
              This is a planning aid, not a measure of ability. Time spent does not show how well it was spent.
            </p>
            {notPlaced ? (
              <p role="status" className="rounded-md bg-info-soft px-3 py-2 text-info">
                Not enough data yet. Groups need at least {matrix.minSubjects} subjects with {matrix.minSessionsPerSubject}{" "}
                or more sessions each in this window. Until then every subject is shown as Developing / not enough data.
              </p>
            ) : null}
          </div>

          {showChart ? (
            <figure className="flex min-w-0 flex-col gap-3">
              <figcaption className="text-sm font-medium text-ink">
                Chart: time studied (minutes) against average confidence (1 to 5), one marker per subject
              </figcaption>
              <div
                role="img"
                aria-label={`Scatter chart with ${plural(matrix.subjects.length, "subject")}. The same numbers are in the table below.`}
                className="min-w-0 rounded-lg border border-line bg-surface p-2"
              >
                <MatrixChart matrix={matrix} height={wideChart ? undefined : 240} />
              </div>
            </figure>
          ) : (
            <p className="max-w-prose text-sm text-ink-muted">
              The chart needs a wider screen. The list below has the same numbers.
            </p>
          )}

          <Legend matrix={matrix} />

          <div className="flex min-w-0 flex-col gap-2">
            <h3 id={tableLabelId} className="text-base font-semibold text-ink">
              Subjects in this window
            </h3>
            {showTable ? <MatrixTable matrix={matrix} /> : <MatrixStack matrix={matrix} labelId={tableLabelId} />}
          </div>
        </>
      )}
    </section>
  );
}
