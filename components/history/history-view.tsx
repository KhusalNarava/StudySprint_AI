"use client";

import { History as HistoryIcon, Plus, SearchX, SlidersHorizontal } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { readSubjectFromHash } from "@/components/analytics/history-link";
import { useMinWidth } from "@/components/analytics/use-min-width";
import { useEntryDialog } from "@/components/entry/entry-dialog";
import { useStudy } from "@/components/providers/study-provider";
import { Button } from "@/components/ui/button";
import { EmptyState } from "@/components/ui/empty-state";
import { Skeleton } from "@/components/ui/skeleton";
import { useToast } from "@/components/ui/toast";
import { VisuallyHidden } from "@/components/ui/visually-hidden";
import { isDateRangeBackwards } from "@/lib/date";
import {
  activeFilterCount,
  filterSessions,
  groupBySubject,
  sortHistory,
  type SessionFilters,
} from "@/lib/selectors";
import { RECOVERY_KEY } from "@/lib/storage";
import { isSampleSession } from "@/lib/store";
import { sessionSubjectColors } from "@/lib/subject-color";
import { titleCaseSubject } from "@/lib/subject-name";
import type { StudySession } from "@/lib/types";
import { DataControls, SampleBanner, useDataActions } from "./data-controls";
import { describeSession, formatDisplayDate } from "./format";
import { HistoryFilters, ResetFiltersButton } from "./history-filters";
import { HistoryList } from "./history-list";

/** How long the Undo message stays after a delete (CONFLICT_LOG D1). */
export const UNDO_TOAST_DURATION_MS = 8000;

const NO_FILTERS: Required<SessionFilters> = { subjectKey: "", from: "", to: "", query: "" };

const RANGE_ERROR = "The From date is after the To date. Change one of them to see sessions.";

function HistorySkeleton() {
  return (
    <div role="status">
      <VisuallyHidden>Loading your study history</VisuallyHidden>
      <div className="flex flex-col gap-3">
        <Skeleton className="h-12" />
        <Skeleton className="h-11" />
        <Skeleton className="h-11" />
        <Skeleton className="h-11" />
        <Skeleton className="h-11" />
      </div>
    </div>
  );
}

/** True when unreadable data was kept aside: Clear all data is then the way to remove it. */
function hasRecoveryCopy(): boolean {
  try {
    return window.localStorage.getItem(RECOVERY_KEY) !== null;
  } catch {
    return false;
  }
}

/** F2 to F4: the saved entries, with edit, delete with Undo, filters and data controls. */
export function HistoryView() {
  const { state, dispatch, hydrated, today } = useStudy();
  const { openNew, openEdit } = useEntryDialog();
  const { toast } = useToast();
  const data = useDataActions();
  // A link such as "#history?subject=physics" starts with that subject chosen. The filter
  // stays editable; an unknown subject counts as "All" (see `effective` below).
  const [filters, setFilters] = useState<Required<SessionFilters>>(() => ({
    ...NO_FILTERS,
    subjectKey: typeof window === "undefined" ? "" : readSubjectFromHash(window.location.hash),
  }));
  const [filtersOpen, setFiltersOpen] = useState(false);
  // Bumped on Reset so the date fields remount and drop a half-typed date the browser keeps hidden.
  const [resetNonce, setResetNonce] = useState(0);
  const [partialDate, setPartialDate] = useState(false);
  const wideFilters = useMinWidth(768);
  const countRef = useRef<HTMLParagraphElement>(null);
  const rootRef = useRef<HTMLDivElement>(null);

  // Following another subject link while this view is open picks that subject too.
  useEffect(() => {
    const onHashChange = () => {
      const subjectKey = readSubjectFromHash(window.location.hash);
      if (subjectKey !== "") setFilters((current) => ({ ...current, subjectKey }));
    };
    window.addEventListener("hashchange", onHashChange);
    return () => window.removeEventListener("hashchange", onHashChange);
  }, []);

  // A session that appears while this view is open (saved from the dialog, or restored by Undo) slides
  // in with a brief highlight. Sample data and bulk changes never highlight; the first look at the
  // list marks nothing as new.
  const seenIds = useRef<ReadonlySet<string> | null>(null);
  const [highlightIds, setHighlightIds] = useState<ReadonlySet<string>>(new Set());
  const sessions = state.sessions;
  useEffect(() => {
    if (!hydrated) return;
    const previous = seenIds.current;
    seenIds.current = new Set(sessions.map((session) => session.id));
    if (previous === null) return;
    const added = sessions.filter((session) => !previous.has(session.id) && !isSampleSession(session));
    if (added.length === 1) setHighlightIds(new Set([added[0].id]));
  }, [hydrated, sessions]);
  const clearHighlight = (id: string) =>
    setHighlightIds((current) => {
      if (!current.has(id)) return current;
      const next = new Set(current);
      next.delete(id);
      return next;
    });

  if (!hydrated) return <HistorySkeleton />;

  const total = state.sessions.length;
  const colors = sessionSubjectColors(state.sessions);
  const subjects = groupBySubject(state.sessions).map((group) => ({
    key: group.subjectKey,
    label: group.subject,
  }));
  // A subject that no longer exists (for example after Remove sample data) counts as "All".
  const effective: Required<SessionFilters> = subjects.some((subject) => subject.key === filters.subjectKey)
    ? filters
    : { ...filters, subjectKey: "" };
  const visible = filterSessions(sortHistory(state.sessions), effective);
  const activeCount = activeFilterCount(effective);
  const filtersShown = wideFilters || filtersOpen || activeCount > 0;
  const rangeBackwards = isDateRangeBackwards(effective.from, effective.to);

  // Whatever was focused (a deleted row, the Reset button) is gone, so keep focus on the page.
  const keepFocus = () => (countRef.current ?? rootRef.current)?.focus();

  function handleDelete(session: StudySession) {
    dispatch({ type: "DELETE_SESSION", sessionId: session.id });
    toast({
      title: `Deleted: ${titleCaseSubject(session.subject)}`,
      description: `${formatDisplayDate(session.date)}, ${session.minutes} min.`,
      duration: UNDO_TOAST_DURATION_MS,
      action: {
        label: "Undo",
        altText: `Undo deleting the session: ${describeSession(session)}`,
        // The original record goes back with its own id, so it returns to the same place.
        onAction: () => dispatch({ type: "RESTORE_SESSION", session }),
      },
    });
    // Deleting the last session swaps the list for the empty state, so the count line goes away.
    (total === 1 ? rootRef.current : (countRef.current ?? rootRef.current))?.focus();
  }

  function handleReset() {
    setFilters(NO_FILTERS);
    setResetNonce((n) => n + 1);
    setPartialDate(false);
    keepFocus();
  }

  return (
    <div ref={rootRef} tabIndex={-1} className="flex flex-col gap-6">
      {data.sampleCount > 0 ? <SampleBanner onRemove={data.requestRemoveSample} /> : null}

      {total === 0 ? (
        <EmptyState
          icon={HistoryIcon}
          title="No sessions yet"
          description="Log your first session to start your history, or load fictional sample data to see how the app works."
          action={
            <div className="flex flex-wrap justify-center gap-2">
              <Button size="lg" onClick={() => openNew()}>
                <Plus aria-hidden className="size-5" />
                Add your first session
              </Button>
              <Button size="lg" variant="secondary" onClick={data.requestLoadSample}>
                Load sample data
              </Button>
            </div>
          }
        />
      ) : (
        <>
          <section aria-labelledby="history-filters-heading" className="flex flex-col gap-3">
            <h2 id="history-filters-heading" className="sr-only">
              Filters
            </h2>
            {wideFilters ? null : (
              <Button
                variant="secondary"
                className="w-full justify-start"
                aria-expanded={filtersShown}
                onClick={() => setFiltersOpen((open) => !open)}
              >
                <SlidersHorizontal aria-hidden className="size-4" />
                Filters ({activeCount})
              </Button>
            )}
            {filtersShown ? (
              <HistoryFilters
                filters={effective}
                subjects={subjects}
                onChange={setFilters}
                rangeError={rangeBackwards ? RANGE_ERROR : null}
                resetNonce={resetNonce}
                onPartialDate={setPartialDate}
              />
            ) : null}
          </section>

          <section aria-labelledby="history-entries-heading" className="flex flex-col gap-3">
            <h2 id="history-entries-heading" className="sr-only">
              Study sessions
            </h2>
            <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-2">
              <p
                ref={countRef}
                tabIndex={-1}
                aria-live="polite"
                className="tnum text-sm text-ink-subtle"
              >
                Showing {visible.length} of {total} {total === 1 ? "session" : "sessions"}
                {activeCount > 0 ? <span>.</span> : null}
                {activeCount > 0 ? (
                  <span>
                    {" "}
                    {activeCount} {activeCount === 1 ? "filter" : "filters"} active.
                  </span>
                ) : null}
              </p>
              {activeCount > 0 || partialDate ? <ResetFiltersButton onReset={handleReset} /> : null}
            </div>

            {visible.length === 0 ? (
              <EmptyState
                icon={SearchX}
                title="No sessions match these filters"
                description={
                  rangeBackwards
                    ? "The date range is backwards, so nothing can match. Fix the From and To dates, or reset the filters."
                    : "Your sessions are still saved. Change the filters or use Reset filters to see them again."
                }
              />
            ) : (
              <HistoryList
                sessions={visible}
                today={today}
                highlightIds={highlightIds}
                colors={colors}
                onHighlightDone={clearHighlight}
                onEdit={(session) => openEdit(session.id)}
                onDelete={handleDelete}
              />
            )}
          </section>
        </>
      )}

      <DataControls
        canLoadSample={total > 0 && data.sampleCount === 0}
        onLoadSample={data.requestLoadSample}
        onClearAll={data.requestClearAll}
        canClear={total > 0 || hasRecoveryCopy()}
      />
      {data.dialogs}
    </div>
  );
}
