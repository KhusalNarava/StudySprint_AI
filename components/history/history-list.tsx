"use client";

import { Pencil, Trash2 } from "lucide-react";
import { useSyncExternalStore } from "react";
import { Badge } from "@/components/ui/badge";
import { IconButton } from "@/components/ui/button";
import { isSampleSession } from "@/lib/store";
import type { StudySession } from "@/lib/types";
import {
  describeEntry,
  formatConfidence,
  formatDisplayDate,
  formatMinutes,
} from "./format";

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
  onEdit: (session: StudySession) => void;
  onDelete: (session: StudySession) => void;
}

/**
 * A real table from 768px up and stacked rows below, so nothing is clipped or scrolls
 * sideways on a phone. Only one of the two is rendered at a time.
 */
export function HistoryList(props: HistoryListProps) {
  const wide = useSyncExternalStore(subscribeToWidth, getWide, getServerWide);
  return wide ? <HistoryTable {...props} /> : <HistoryStack {...props} />;
}

function RowActions({
  session,
  onEdit,
  onDelete,
}: {
  session: StudySession;
  onEdit: (session: StudySession) => void;
  onDelete: (session: StudySession) => void;
}) {
  const name = describeEntry(session);
  return (
    <div className="flex shrink-0 items-center gap-1">
      <IconButton
        aria-label={`Edit entry: ${name}`}
        icon={<Pencil aria-hidden className="size-4" />}
        size="md"
        onClick={() => onEdit(session)}
      />
      <IconButton
        aria-label={`Delete entry: ${name}`}
        icon={<Trash2 aria-hidden className="size-4" />}
        size="md"
        onClick={() => onDelete(session)}
      />
    </div>
  );
}

function Time({ minutes }: { minutes: number }) {
  const text = formatMinutes(minutes);
  return (
    <>
      <span className="tnum">{text.minutes}</span>
      {text.hours ? <span className="tnum block text-xs text-ink-muted">{text.hours}</span> : null}
    </>
  );
}

function SampleBadge({ session }: { session: StudySession }) {
  return isSampleSession(session) ? <Badge variant="sample">Sample</Badge> : null;
}

function HistoryTable({ sessions, onEdit, onDelete }: HistoryListProps) {
  return (
    <table className="w-full border-collapse text-left text-sm">
      <caption className="sr-only">Study entries, newest first</caption>
      <thead>
        <tr className="border-b border-line-strong text-xs font-medium text-ink-muted">
          <th scope="col" className="px-2 py-2 font-medium">
            Date
          </th>
          <th scope="col" className="px-2 py-2 font-medium">
            Subject
          </th>
          <th scope="col" className="px-2 py-2 font-medium">
            Topic
          </th>
          <th scope="col" className="px-2 py-2 font-medium">
            Time
          </th>
          <th scope="col" className="px-2 py-2 font-medium">
            Confidence
          </th>
          <th scope="col" className="px-2 py-2 font-medium">
            <span className="sr-only">Actions</span>
          </th>
        </tr>
      </thead>
      <tbody>
        {sessions.map((session) => (
          <tr key={session.id} className="border-b border-line align-top">
            <td className="tnum px-2 py-2">
              <time dateTime={session.date}>{formatDisplayDate(session.date)}</time>
            </td>
            <th scope="row" className="px-2 py-2 font-medium text-ink wrap-anywhere">
              <span>{session.subject}</span>{" "}
              <SampleBadge session={session} />
            </th>
            <td className="px-2 py-2 text-ink wrap-anywhere">
              {session.topic !== "" ? (
                session.topic
              ) : (
                <span className="text-ink-muted">
                  <span aria-hidden>-</span>
                  <span className="sr-only">No topic</span>
                </span>
              )}
            </td>
            <td className="px-2 py-2">
              <Time minutes={session.minutes} />
            </td>
            <td className="px-2 py-2">{formatConfidence(session)}</td>
            <td className="px-2 py-1">
              <RowActions session={session} onEdit={onEdit} onDelete={onDelete} />
            </td>
          </tr>
        ))}
      </tbody>
    </table>
  );
}

function HistoryStack({ sessions, onEdit, onDelete }: HistoryListProps) {
  return (
    <ul aria-label="Study entries, newest first" className="flex flex-col gap-2">
      {sessions.map((session) => (
        <li key={session.id} className="min-w-0 rounded-lg border border-line bg-surface p-3">
          <div className="flex items-start justify-between gap-2">
            <div className="min-w-0">
              <p className="font-medium text-ink wrap-anywhere">
                {session.subject} <SampleBadge session={session} />
              </p>
              {session.topic !== "" ? (
                <p className="mt-0.5 text-sm text-ink-muted wrap-anywhere">{session.topic}</p>
              ) : null}
            </div>
            <RowActions session={session} onEdit={onEdit} onDelete={onDelete} />
          </div>
          <dl className="mt-2 grid grid-cols-[auto_1fr] gap-x-3 gap-y-1 text-sm">
            <dt className="text-ink-muted">Date</dt>
            <dd className="tnum">
              <time dateTime={session.date}>{formatDisplayDate(session.date)}</time>
            </dd>
            <dt className="text-ink-muted">Time</dt>
            <dd>
              <Time minutes={session.minutes} />
            </dd>
            <dt className="text-ink-muted">Confidence</dt>
            <dd>{formatConfidence(session)}</dd>
          </dl>
        </li>
      ))}
    </ul>
  );
}
