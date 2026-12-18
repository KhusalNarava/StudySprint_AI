"use client";

import { ChartScatter, Info } from "lucide-react";
import { useId } from "react";
import { buttonClasses } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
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
import { HowItWorks } from "./how-it-works";
import { MatrixChart } from "./matrix-chart";
import { QuadrantGlyph } from "./quadrant-glyph";
import { SectionEmpty, SectionHeader } from "./section-parts";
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
      className={buttonClasses("secondary", "sm")}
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
      <thead className="border-b border-line text-xs text-ink-subtle">
        <tr>
          <th scope="col" className="w-[18%] py-2 pl-4 pr-3 font-medium sm:pl-6">Subject</th>
          <th scope="col" className="w-[11%] py-2 pr-3 font-medium">Time</th>
          <th scope="col" className="w-[10%] py-2 pr-3 font-medium">Sessions</th>
          <th scope="col" className="w-[13%] py-2 pr-3 font-medium">Average confidence (of 5)</th>
          <th scope="col" className="py-2 pr-3 font-medium">Group and how it was decided</th>
          <th scope="col" className="w-28 py-2 pr-4 font-medium sm:pr-6">Entries</th>
        </tr>
      </thead>
      <tbody>
        {matrix.subjects.map((subject) => (
          <tr
            key={subject.subjectKey}
            className="border-b border-line align-top transition-colors duration-fast ease-out last:border-b-0 hover:bg-surface-2"
          >
            <th scope="row" className="break-words py-3 pl-4 pr-3 font-semibold text-ink sm:pl-6">{subject.subject}</th>
            <td className="tnum py-3 pr-3 text-ink">{formatTime(subject.minutes)}</td>
            <td className="tnum py-3 pr-3 text-ink">{subject.sessions}</td>
            <td className="tnum py-3 pr-3 text-ink">{formatAverage(subject.averageConfidence)}</td>
            <td className="py-3 pr-3">
              <Group subject={subject} />
              <p className="mt-1 text-ink-subtle">{describeMatrixReason(subject, matrix)}</p>
            </td>
            <td className="py-3 pr-4 sm:pr-6">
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
    <ul aria-labelledby={labelId} className="flex flex-col divide-y divide-line">
      {matrix.subjects.map((subject) => (
        <li key={subject.subjectKey} className="min-w-0 p-4">
          <p className="break-words font-semibold text-ink">{subject.subject}</p>
          <p className="mt-1 text-sm">
            <Group subject={subject} />
          </p>
          <dl className="tnum mt-3 grid grid-cols-3 gap-2 text-sm">
            <div>
              <dt className="text-xs text-ink-subtle">Time</dt>
              <dd className="text-ink">{formatTime(subject.minutes)}</dd>
            </div>
            <div>
              <dt className="text-xs text-ink-subtle">Sessions</dt>
              <dd className="text-ink">{subject.sessions}</dd>
            </div>
            <div>
              <dt className="text-xs text-ink-subtle">Average (of 5)</dt>
              <dd className="text-ink">{formatAverage(subject.averageConfidence)}</dd>
            </div>
          </dl>
          <details className="mt-1 text-sm">
            <summary className="inline-flex min-h-11 cursor-pointer items-center text-accent">
              Why this group
            </summary>
            <p className="text-ink-muted">{describeMatrixReason(subject, matrix)}</p>
          </details>
          <div className="mt-2">
            <HistoryLink subject={subject} />
          </div>
        </li>
      ))}
    </ul>
  );
}

function Legend({ matrix }: { matrix: EffortConfidenceMatrix }) {
  const present = new Set(matrix.subjects.map((subject) => subject.quadrant));
  const shown = QUADRANT_ORDER.filter((quadrant) => present.has(quadrant));
  const empty = QUADRANT_ORDER.filter((quadrant) => !present.has(quadrant));
  return (
    <div className="flex flex-col gap-3 text-sm">
      <ul aria-label="Groups" className="flex flex-col gap-3">
        {shown.map((quadrant) => (
          <li key={quadrant} className="flex min-w-0 items-start gap-2.5">
            <span className="mt-0.5">
              <QuadrantGlyph quadrant={quadrant} />
            </span>
            <span className="min-w-0">
              <span className="font-medium text-ink">{QUADRANT_LABEL[quadrant]}</span>
              <span className="block text-xs text-ink-subtle">{QUADRANT_MEANING[quadrant]}</span>
            </span>
          </li>
        ))}
      </ul>
      {empty.length > 0 ? (
        <p className="text-xs text-ink-subtle">
          None in this window: {empty.map((quadrant) => QUADRANT_LABEL[quadrant]).join(", ")}.
        </p>
      ) : null}
    </div>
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
    <section aria-labelledby={headingId} className="flex min-w-0 flex-col gap-4">
      <SectionHeader
        headingId={headingId}
        title="Effort vs. confidence"
        summary={
          <>
            Each subject is placed by the time you studied it and your average confidence in it. {windowSentence}.
          </>
        }
      >
        {matrix.subjects.length > 0 ? (
          <HowItWorks>
            <p className="text-ink">
              How high and low are decided in this window: more time means at or above the median of{" "}
              {formatTime(matrix.medianMinutes)} across your subjects. Low confidence means an average of {low} or lower,
              and high confidence means {high} or higher. Averages in between are shown as Developing.
            </p>
            <p>This is a planning aid, not a measure of ability. Time spent does not show how well it was spent.</p>
          </HowItWorks>
        ) : null}
      </SectionHeader>

      {matrix.subjects.length === 0 ? (
        <SectionEmpty icon={ChartScatter} title="Nothing to place yet">
          <p className="mt-1">
            No sessions fall inside this window, so there is nothing to place yet. Choose a longer window or log a
            session.
          </p>
        </SectionEmpty>
      ) : (
        <>
          {notPlaced ? (
            <p role="status" className="flex items-start gap-2 rounded-lg bg-info-soft px-3 py-2 text-sm text-info">
              <Info aria-hidden className="mt-0.5 size-4 shrink-0" />
              <span className="min-w-0">
                Not enough data yet. Groups need at least {matrix.minSubjects} subjects with {matrix.minSessionsPerSubject}{" "}
                or more sessions each in this window. Until then every subject is shown as Developing / not enough data.
              </span>
            </p>
          ) : null}

          <div className="grid min-w-0 gap-4 lg:grid-cols-[minmax(0,1fr)_16rem]">
            {showChart ? (
              <Card padding="none" className="flex min-w-0 flex-col">
                <figure className="flex min-w-0 flex-col gap-1 p-3 sm:p-4">
                  <figcaption className="px-1 text-xs text-ink-subtle">
                    Chart: time studied (minutes) against average confidence (1 to 5), one marker per subject
                  </figcaption>
                  <div
                    role="img"
                    aria-label={`Scatter chart with ${plural(matrix.subjects.length, "subject")}. The same numbers are in the table below.`}
                    className="min-w-0"
                  >
                    <MatrixChart matrix={matrix} height={wideChart ? undefined : 240} compact={!wideChart} />
                  </div>
                  {wideChart ? null : (
                    <p className="tnum px-1 text-xs text-ink-subtle">
                      Median {formatTime(matrix.medianMinutes)}. Low confidence is {low} or lower, high is {high} or higher.
                    </p>
                  )}
                </figure>
              </Card>
            ) : (
              <p className="max-w-prose text-sm text-ink-muted">
                The chart needs a wider screen. The list below has the same numbers.
              </p>
            )}
            <Card padding="sm" className="min-w-0 self-start">
              <Legend matrix={matrix} />
            </Card>
          </div>

          <Card padding="none" className="flex min-w-0 flex-col">
            <h3 id={tableLabelId} className="px-4 pb-2 pt-4 text-sm font-semibold text-ink sm:px-6">
              Subjects in this window
            </h3>
            {showTable ? <MatrixTable matrix={matrix} /> : <MatrixStack matrix={matrix} labelId={tableLabelId} />}
          </Card>
        </>
      )}
    </section>
  );
}
