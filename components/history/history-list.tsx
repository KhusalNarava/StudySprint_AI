"use client";

import { AnimatePresence, motion } from "framer-motion";
import { Pencil, Trash2 } from "lucide-react";
import type { ReactNode } from "react";
import { DURATION_BASE, DURATION_COUNT, DURATION_FAST, EASE_OUT } from "@/components/system/motion-tokens";
import { usePrefersReducedMotion } from "@/components/system/motion";
import { Badge } from "@/components/ui/badge";
import { IconButton } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { cn } from "@/components/ui/cn";
import { addLocalDays } from "@/lib/date";
import { isSampleSession } from "@/lib/store";
import type { StudySession } from "@/lib/types";
import { describeSession, formatConfidence, formatConfidenceShort, formatDisplayDate, formatMinutes } from "./format";
import type { SubjectColorMap } from "@/lib/subject-color";
import { SubjectChip } from "./subject-chip";

export interface HistoryListProps {
  /** Already filtered and sorted newest first. */
  sessions: readonly StudySession[];
  /** Today's date key (YYYY-MM-DD), for the "Today" and "Yesterday" group labels. */
  today: string;
  /** Ids of rows that were just added: they get a brief highlight. */
  highlightIds?: ReadonlySet<string>;
  onHighlightDone?: (id: string) => void;
  /** Colours for every subject in the history, so filtering never recolours a subject. */
  colors?: SubjectColorMap;
  onEdit: (session: StudySession) => void;
  onDelete: (session: StudySession) => void;
}

function groupLabel(date: string, today: string): string {
  if (date === today) return "Today";
  if (date === addLocalDays(today, -1)) return "Yesterday";
  return formatDisplayDate(date);
}

// Sticky below the 56 px app header (top-14). The wrapping card has no overflow clip, so sticky
// works. The headers are a visual aid only (aria-hidden): every row still carries its own date.
const groupHeaderClass =
  "sticky top-14 z-10 border-b border-line bg-surface-2 px-4 py-1.5 text-xs font-medium text-ink-subtle";

// Phone: line 1 subject and time, line 2 topic, line 3 confidence and actions. From md: one row of
// five columns. The grid areas are set by explicit starts so the DOM order stays the reading order.
const rowGrid =
  "grid grid-cols-[minmax(0,1fr)_auto] items-center gap-x-3 gap-y-1.5 " +
  "md:grid-cols-[minmax(0,13rem)_minmax(0,1fr)_5.5rem_8rem_auto] md:gap-y-0";

function RowActions({
  session,
  onEdit,
  onDelete,
}: {
  session: StudySession;
  onEdit: (session: StudySession) => void;
  onDelete: (session: StudySession) => void;
}) {
  const name = describeSession(session);
  // 44 px on a phone and on any touch screen; compact with a mouse from md up.
  const size = "min-h-11 min-w-11 md:min-h-9 md:min-w-9 pointer-coarse:min-h-11 pointer-coarse:min-w-11";
  return (
    <div
      className={cn(
        "col-start-2 row-start-3 flex shrink-0 items-center justify-end gap-1 md:col-start-auto md:row-start-auto",
        // Visible at rest on a phone and on touch; on a mouse they appear on hover and on focus.
        "transition-opacity duration-fast ease-out md:opacity-0 md:group-hover:opacity-100 md:group-focus-within:opacity-100 pointer-coarse:opacity-100",
      )}
    >
      <IconButton
        aria-label={`Edit session: ${name}`}
        icon={<Pencil aria-hidden className="size-4" />}
        size="md"
        className={size}
        onClick={() => onEdit(session)}
      />
      <IconButton
        aria-label={`Delete session: ${name}`}
        icon={<Trash2 aria-hidden className="size-4" />}
        size="md"
        className={cn("hover:text-danger", size)}
        onClick={() => onDelete(session)}
      />
    </div>
  );
}

/** Five small marks for the self-reported level, then the short reading. Full wording for screen readers. */
function Confidence({ session }: { session: StudySession }) {
  return (
    <span
      title={formatConfidence(session)}
      className="col-start-1 row-start-3 inline-flex items-center gap-2 md:col-start-auto md:row-start-auto md:justify-end"
    >
      <span aria-hidden className="flex shrink-0 items-end gap-0.5">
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
      <span aria-hidden className="num text-xs text-ink-subtle">
        {formatConfidenceShort(session)}
      </span>
      <span className="sr-only">{formatConfidence(session)}</span>
    </span>
  );
}

function SessionRow({
  session,
  highlighted,
  onHighlightDone,
  reduced,
  colors,
  onEdit,
  onDelete,
}: {
  session: StudySession;
  highlighted: boolean;
  onHighlightDone?: (id: string) => void;
  reduced: boolean;
  colors?: SubjectColorMap;
  onEdit: (session: StudySession) => void;
  onDelete: (session: StudySession) => void;
}) {
  return (
    <motion.li
      layout={reduced ? false : "position"}
      data-history-row
      data-session-id={session.id}
      initial={reduced ? false : { opacity: 0, y: 8 }}
      animate={{ opacity: 1, y: 0 }}
      exit={{ opacity: 0, transition: { duration: reduced ? 0 : DURATION_FAST, ease: EASE_OUT } }}
      transition={{ duration: reduced ? 0 : DURATION_BASE, ease: EASE_OUT }}
      className={cn(
        "group relative min-w-0 border-b border-line px-4 py-3 last:border-b-0 md:py-2.5",
        "transition-colors duration-fast ease-out hover:bg-surface-2 focus-within:bg-surface-2",
        rowGrid,
      )}
    >
      {highlighted && !reduced ? (
        // A soft accent wash that fades out; opacity only.
        <motion.span
          aria-hidden
          className="pointer-events-none absolute inset-0 bg-accent-solid/15"
          initial={{ opacity: 1 }}
          animate={{ opacity: 0 }}
          transition={{ duration: DURATION_COUNT, delay: DURATION_BASE, ease: EASE_OUT }}
          onAnimationComplete={() => onHighlightDone?.(session.id)}
        />
      ) : null}
      <span className="col-start-1 row-start-1 flex min-w-0 flex-wrap items-center gap-1.5 md:col-start-auto md:row-start-auto">
        <SubjectChip subject={session.subject} colors={colors} />
        {isSampleSession(session) ? <Badge variant="sample">Sample</Badge> : null}
        <time dateTime={session.date} className="sr-only">
          {formatDisplayDate(session.date)}
        </time>
      </span>
      {session.topic !== "" ? (
        <p className="col-span-2 row-start-2 min-w-0 text-sm text-ink-muted wrap-anywhere md:col-span-1 md:col-start-auto md:row-start-auto">
          {session.topic}
        </p>
      ) : (
        <p className="col-span-2 row-start-2 max-md:hidden md:col-span-1 md:col-start-auto md:row-start-auto">
          <span aria-hidden className="text-ink-faint">-</span>
          <span className="sr-only">No topic</span>
        </p>
      )}
      <span className="num col-start-2 row-start-1 whitespace-nowrap text-right text-sm font-medium text-ink md:col-start-auto md:row-start-auto">
        {formatMinutes(session.minutes)}
      </span>
      <Confidence session={session} />
      <RowActions session={session} onEdit={onEdit} onDelete={onDelete} />
    </motion.li>
  );
}

/**
 * One list for every screen width: rows are a grid that folds to three lines on a phone, so
 * nothing is clipped or scrolls sideways. Sessions sit under quiet sticky date headers. Rows
 * slide in, out and into their new place when sessions are added, removed or filtered
 * (framer-motion layout; transform and opacity only, and off under reduced motion).
 */
export function HistoryList({ sessions, today, highlightIds, onHighlightDone, colors, onEdit, onDelete }: HistoryListProps) {
  const reduced = usePrefersReducedMotion();
  const children: ReactNode[] = [];
  sessions.forEach((session, index) => {
    if (index === 0 || sessions[index - 1].date !== session.date) {
      children.push(
        <li key={`group-${session.date}`} aria-hidden="true" className={groupHeaderClass}>
          {groupLabel(session.date, today)}
        </li>,
      );
    }
    children.push(
      <SessionRow
        key={session.id}
        session={session}
        highlighted={highlightIds?.has(session.id) ?? false}
        onHighlightDone={onHighlightDone}
        reduced={reduced}
        colors={colors}
        onEdit={onEdit}
        onDelete={onDelete}
      />,
    );
  });
  return (
    <Card as="div" lift={false} padding="none">
      <ul aria-label="Study sessions, newest first" className="relative">
        <AnimatePresence initial={false} mode="popLayout">
          {children}
        </AnimatePresence>
      </ul>
    </Card>
  );
}
