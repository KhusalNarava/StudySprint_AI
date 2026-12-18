"use client";

import { Pencil, Trash2 } from "lucide-react";
import { Fragment, useSyncExternalStore } from "react";
import { Badge } from "@/components/ui/badge";
import { IconButton } from "@/components/ui/button";
import { cn } from "@/components/ui/cn";
import { addLocalDays } from "@/lib/date";
import { isSampleSession } from "@/lib/store";
import type { StudySession } from "@/lib/types";
import {
  describeEntry,
  formatConfidence,
  formatDisplayDate,
  formatMinutes,
} from "./format";
import { SubjectChip } from "./subject-chip";

const WIDE_QUERY = "(min-width: 768px)";

function subscribeToWidth(onChange: () => void): () => void {
  if (typeof window.matchMedia !== "function") return () => {};
  const query = window.matchMedia(WIDE_QUERY);
  query.addEventListener("change", onChange);
  return () => query.removeEventListener("change", onChange);
}

// Without matchMedia (very old browsers, some test setups) the table layout is used.
const getWide = () =>
  typeof window.matchMedia !== "function" || window.matchMedia(WIDE_QUERY).matches;
const getServerWide = () => true;

export interface HistoryListProps {
  /** Already filtered and sorted newest first. */
  sessions: readonly StudySession[];
  /** Today's date key (YYYY-MM-DD), for the "Today" and "Yesterday" group labels. */
  today: string;
  onEdit: (session: StudySession) => void;
  onDelete: (session: StudySession) => void;
}

/**
 * A real table from 768px up and stacked rows below, so nothing is clipped or scrolls
 * sideways on a phone. Only one of the two is rendered at a time. Both group the entries
 * under quiet sticky date headers. Those headers are a visual aid only (aria-hidden): every
 * row still carries its own date.
 */
export function HistoryList(props: HistoryListProps) {
  const wide = useSyncExternalStore(subscribeToWidth, getWide, getServerWide);
  return wide ? <HistoryTable {...props} /> : <HistoryStack {...props} />;
}

function groupLabel(date: string, today: string): string {
  if (date === today) return "Today";
  if (date === addLocalDays(today, -1)) return "Yesterday";
  return formatDisplayDate(date);
}

function startsGroup(sessions: readonly StudySession[], index: number): boolean {
  return index === 0 || sessions[index - 1].date !== sessions[index].date;
}

// Sticky below the 56 px app header (top-14). The wrapping card uses overflow-clip, which does
// not create a scroll container, so sticky keeps working inside its rounded corners.
const groupHeaderClass =
  "sticky top-14 z-10 border-b border-line bg-canvas px-3 py-1.5 text-xs font-medium text-ink-subtle";

const rowHover = "transition-colors duration-fast ease-out hover:bg-surface-2 focus-within:bg-surface-2";

function RowActions({
  session,
  onEdit,
  onDelete,
  alwaysVisible,
}: {
  session: StudySession;
  onEdit: (session: StudySession) => void;
  onDelete: (session: StudySession) => void;
  /** The phone list always shows them. The table shows them on hover, on focus and on touch screens. */
  alwaysVisible?: boolean;
}) {
  const name = describeEntry(session);
  const touchSize = alwaysVisible ? "min-h-11 min-w-11" : undefined;
  return (
    <div
      className={cn(
        "flex shrink-0 items-center justify-end gap-1 transition-opacity duration-fast ease-out",
        !alwaysVisible &&
          "opacity-0 group-hover:opacity-100 group-focus-within:opacity-100 pointer-coarse:opacity-100",
      )}
    >
      <IconButton
        aria-label={`Edit entry: ${name}`}
        icon={<Pencil aria-hidden className="size-4" />}
        size="md"
        className={touchSize}
        onClick={() => onEdit(session)}
      />
      <IconButton
        aria-label={`Delete entry: ${name}`}
        icon={<Trash2 aria-hidden className="size-4" />}
        size="md"
        className={cn("hover:text-danger", touchSize)}
        onClick={() => onDelete(session)}
      />
    </div>
  );
}

function Time({ minutes }: { minutes: number }) {
  return <span className="tnum">{formatMinutes(minutes)}</span>;
}

function SampleBadge({ session }: { session: StudySession }) {
  return isSampleSession(session) ? <Badge variant="sample">Sample</Badge> : null;
}

/** Five small marks for the self-reported level, then the full wording. The marks are decoration. */
function Confidence({ session }: { session: StudySession }) {
  return (
    <span className="inline-flex items-center justify-end gap-2">
      <span aria-hidden className="flex shrink-0 gap-0.5">
        {[1, 2, 3, 4, 5].map((step) => (
          <span
            key={step}
            className={cn(
              "h-3 w-1 rounded-full",
              step <= session.selfReportedConfidence ? "bg-ink-subtle" : "bg-surface-4",
            )}
          />
        ))}
      </span>
      <span className="tnum text-xs text-ink-subtle">{formatConfidence(session)}</span>
    </span>
  );
}

const headCell = "px-3 py-2 text-xs font-medium text-ink-subtle";
const cell = "px-3 py-2.5 align-middle";

function HistoryTable({ sessions, today, onEdit, onDelete }: HistoryListProps) {
  return (
    <div className="overflow-clip rounded-lg border border-line bg-surface shadow-card">
      <table className="w-full border-separate border-spacing-0 text-left text-sm">
        <caption className="sr-only">Study entries, newest first</caption>
        <thead>
          <tr>
            <th scope="col" className={cn(headCell, "w-32 border-b border-line")}>
              Date
            </th>
            <th scope="col" className={cn(headCell, "border-b border-line")}>
              Subject
            </th>
            <th scope="col" className={cn(headCell, "border-b border-line")}>
              Topic
            </th>
            <th scope="col" className={cn(headCell, "w-28 border-b border-line text-right")}>
              Time
            </th>
            <th scope="col" className={cn(headCell, "border-b border-line text-right")}>
              Confidence
            </th>
            <th scope="col" className={cn(headCell, "w-24 border-b border-line")}>
              <span className="sr-only">Actions</span>
            </th>
          </tr>
        </thead>
        <tbody>
          {sessions.map((session, index) => (
            <Fragment key={session.id}>
              {startsGroup(sessions, index) ? (
                <tr aria-hidden="true">
                  <td colSpan={6} className={groupHeaderClass}>
                    {groupLabel(session.date, today)}
                  </td>
                </tr>
              ) : null}
              <tr
                data-history-row
                className={cn("group align-middle [&>*]:border-b [&>*]:border-line last:[&>*]:border-b-0", rowHover)}
              >
                <td className={cn(cell, "tnum whitespace-nowrap text-ink-subtle")}>
                  <time dateTime={session.date}>{formatDisplayDate(session.date)}</time>
                </td>
                <th scope="row" className={cn(cell, "font-medium text-ink")}>
                  <span className="flex flex-wrap items-center gap-1.5">
                    <SubjectChip subject={session.subject} />
                    <SampleBadge session={session} />
                  </span>
                </th>
                <td className={cn(cell, "text-ink-muted wrap-anywhere")}>
                  {session.topic !== "" ? (
                    session.topic
                  ) : (
                    <span className="text-ink-subtle">
                      <span aria-hidden>-</span>
                      <span className="sr-only">No topic</span>
                    </span>
                  )}
                </td>
                <td className={cn(cell, "whitespace-nowrap text-right font-medium text-ink")}>
                  <Time minutes={session.minutes} />
                </td>
                <td className={cn(cell, "text-right")}>
                  <Confidence session={session} />
                </td>
                <td className="px-2 py-1 align-middle">
                  <RowActions session={session} onEdit={onEdit} onDelete={onDelete} />
                </td>
              </tr>
            </Fragment>
          ))}
        </tbody>
      </table>
    </div>
  );
}

function HistoryStack({ sessions, today, onEdit, onDelete }: HistoryListProps) {
  return (
    <ul
      aria-label="Study entries, newest first"
      className="overflow-clip rounded-lg border border-line bg-surface shadow-card"
    >
      {sessions.map((session, index) => (
        <Fragment key={session.id}>
          {startsGroup(sessions, index) ? (
            <li aria-hidden="true" className={groupHeaderClass}>
              {groupLabel(session.date, today)}
            </li>
          ) : null}
          <li data-history-row className="min-w-0 border-b border-line px-3 py-2.5 last:border-b-0">
            <div className="flex items-start justify-between gap-3">
              <span className="flex min-w-0 flex-wrap items-center gap-1.5">
                <SubjectChip subject={session.subject} />
                <SampleBadge session={session} />
              </span>
              <span className="shrink-0 text-sm font-medium text-ink">
                <Time minutes={session.minutes} />
              </span>
            </div>
            {session.topic !== "" ? (
              <p className="mt-1 text-sm text-ink-muted wrap-anywhere">{session.topic}</p>
            ) : null}
            <div className="mt-1 flex items-center justify-between gap-2">
              <p className="tnum min-w-0 text-xs text-ink-subtle">
                <time dateTime={session.date}>{formatDisplayDate(session.date)}</time>
                <br />
                {formatConfidence(session)}
              </p>
              <RowActions session={session} onEdit={onEdit} onDelete={onDelete} alwaysVisible />
            </div>
          </li>
        </Fragment>
      ))}
    </ul>
  );
}
