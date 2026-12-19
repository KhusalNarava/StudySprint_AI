"use client";

import { Info } from "lucide-react";
import {
  createContext,
  useCallback,
  useContext,
  useId,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from "react";
import { useCelebration } from "@/components/dashboard/use-celebration";
import { useStudy } from "@/components/providers/study-provider";
import { Button } from "@/components/ui/button";
import { Dialog } from "@/components/ui/dialog";
import { useToast } from "@/components/ui/toast";
import { isFutureDate, isValidDateKey } from "@/lib/date";
import { currentStreak, loadDailyGoal } from "@/lib/consistency";
import { NEW_SESSION_TITLE } from "@/lib/labels";
import { MAX_STORED_SESSIONS, type StudyEntryData } from "@/lib/schemas";
import { subjectSuggestions } from "@/lib/selectors";
import { createSession, generateId, isSessionLimitReached } from "@/lib/store";
import type { StudySession } from "@/lib/types";
import type { ChapterChoiceResult } from "./chapter-row";
import { EntryForm, type EntryFormValues } from "./entry-form";

/** Values another screen can hand to the form (an alert, the timer). All are optional. */
export interface EntryPrefill {
  subject?: string;
  topic?: string;
  minutes?: number;
  /** Local date key. A missing, invalid or future date falls back to today. */
  date?: string;
}

interface EntryDialogApi {
  /** Opens an empty form, with optional starting values. */
  openNew: (prefill?: EntryPrefill) => void;
  /** Opens the form filled with a saved entry. Does nothing if the entry no longer exists. */
  openEdit: (sessionId: string) => void;
}

const EntryDialogContext = createContext<EntryDialogApi | null>(null);

export function useEntryDialog(): EntryDialogApi {
  const api = useContext(EntryDialogContext);
  if (!api) throw new Error("useEntryDialog must be used inside <EntryDialogProvider>.");
  return api;
}

/** Shown when the stored entry limit blocks a new entry (CONFLICT_LOG D6). */
export const SESSION_LIMIT_MESSAGE = `This browser already holds ${MAX_STORED_SESSIONS} sessions, which is the most the app keeps. Delete some older sessions in History, then add this one again. Nothing you typed has been lost.`;

/** How long "Session logged" stays, so Undo can be reached. */
const UNDO_TOAST_MS = 8000;

type Request =
  | { mode: "new"; prefill: EntryPrefill }
  | { mode: "edit"; sessionId: string };

function newValues(prefill: EntryPrefill, today: string): EntryFormValues {
  const date =
    prefill.date !== undefined && isValidDateKey(prefill.date) && !isFutureDate(prefill.date, today)
      ? prefill.date
      : today;
  return {
    date,
    subject: prefill.subject ?? "",
    topic: prefill.topic ?? "",
    minutes: prefill.minutes !== undefined ? String(prefill.minutes) : "",
    confidence: null,
  };
}

function editValues(session: StudySession): EntryFormValues {
  return {
    date: session.date,
    subject: session.subject,
    topic: session.topic,
    minutes: String(session.minutes),
    confidence: session.selfReportedConfidence,
  };
}

export function EntryDialogProvider({ children }: { children: ReactNode }) {
  const { state, dispatch, hydrated, today, now } = useStudy();
  const { toast, dismiss } = useToast();
  const celebration = useCelebration();
  const [request, setRequest] = useState<Request | null>(null);
  const formId = useId();
  // Set when a valid form is accepted. It stops a second Save from adding the same entry twice while the dialog closes.
  const accepted = useRef(false);
  const [saving, setSaving] = useState(false);
  const [limitMessage, setLimitMessage] = useState<string | null>(null);

  const startRequest = useCallback((next: Request) => {
    accepted.current = false;
    setSaving(false);
    setLimitMessage(null);
    setRequest(next);
  }, []);

  const openNew = useCallback(
    (prefill: EntryPrefill = {}) => startRequest({ mode: "new", prefill }),
    [startRequest],
  );

  const openEdit = useCallback(
    (sessionId: string) => {
      if (!state.sessions.some((session) => session.id === sessionId)) return;
      startRequest({ mode: "edit", sessionId });
    },
    [state.sessions, startRequest],
  );

  const api = useMemo(() => ({ openNew, openEdit }), [openNew, openEdit]);

  const editing =
    request?.mode === "edit"
      ? state.sessions.find((session) => session.id === request.sessionId)
      : undefined;
  // The form needs today's date and saved data, so it waits until they are loaded.
  const open = hydrated && request !== null && (request.mode === "new" || editing !== undefined);
  const close = () => setRequest(null);

  function handleValid(entry: StudyEntryData, chapter: ChapterChoiceResult | null) {
    if (!request || accepted.current) return;
    const summary = `${entry.subject}, ${entry.minutes} min`;
    if (request.mode === "new" && isSessionLimitReached(state)) {
      setLimitMessage(SESSION_LIMIT_MESSAGE);
      return;
    }
    accepted.current = true;
    setSaving(true);
    if (request.mode === "new") {
      // A chapter adds one optional id. Without one the saved session is exactly what it was before chapters.
      const base = createSession(entry, generateId(), now());
      const session: StudySession = chapter ? { ...base, chapterId: chapter.chapterId } : base;
      // Feedback first, while `state` still holds the sessions from before this save. It runs inside the submit handler, so the chime counts as a user gesture.
      const celebrated = celebration.celebrate(session);
      // Undo also closes the "Daily goal complete" toast, so it never stays up for a session that was removed.
      let dailyToastId: string | null = null;
      dispatch(chapter ? { type: "ADD_SESSION", session, chapterProgress: chapter.chapterProgress } : { type: "ADD_SESSION", session });
      toast({
        title: "Session logged",
        description: summary,
        tone: "success",
        duration: UNDO_TOAST_MS,
        action: {
          label: "Undo",
          altText: `Undo: remove the session ${summary}`,
          onAction: () => {
            dispatch({ type: "DELETE_SESSION", sessionId: session.id });
            celebration.undo(session, celebrated);
            if (dailyToastId) dismiss(dailyToastId);
          },
        },
      });
      if (celebrated.daily) {
        const streak = Math.max(currentStreak([...state.sessions, session], today, loadDailyGoal()), 1);
        dailyToastId = toast({ title: `Daily goal complete - ${streak}-day streak`, tone: "success" });
      }
      close();
      return;
    }
    dispatch({
      type: "UPDATE_SESSION",
      sessionId: request.sessionId,
      patch: {
        date: entry.date,
        subject: entry.subject,
        topic: entry.topic,
        minutes: entry.minutes,
        selfReportedConfidence: entry.confidence,
      },
    });
    toast({ title: `Updated: ${summary}`, tone: "success" });
    close();
  }

  const isEdit = request?.mode === "edit";

  return (
    <EntryDialogContext.Provider value={api}>
      {children}
      <Dialog
        open={open}
        onOpenChange={(next) => {
          if (!next) close();
        }}
        title={isEdit ? "Edit session" : NEW_SESSION_TITLE}
        description={
          isEdit
            ? "Change what you recorded. Nothing is saved until you press Save changes."
            : "Record what you studied. Fields marked required must be filled in."
        }
        className="sm:max-w-xl"
        footer={
          <>
            <p aria-hidden className="mr-auto hidden items-center text-xs text-ink-subtle sm:flex">
              Esc to close
            </p>
            <Button variant="secondary" onClick={close}>
              Cancel
            </Button>
            <Button type="submit" form={formId} disabled={saving}>
              {isEdit ? "Save changes" : "Save session"}
            </Button>
          </>
        }
      >
        {limitMessage ? (
          <p
            role="alert"
            className="mb-5 flex items-start gap-2.5 rounded-md border border-line-hover bg-surface-3 p-3 text-sm text-ink-muted"
          >
            <Info aria-hidden className="mt-0.5 size-4 shrink-0 text-info" strokeWidth={1.75} />
            <span className="min-w-0">{limitMessage}</span>
          </p>
        ) : null}
        {open && request ? (
          <EntryForm
            // The form exists only while the dialog is open, so each opening starts fresh.
            key={request.mode === "edit" ? request.sessionId : "new"}
            formId={formId}
            initialValues={editing ? editValues(editing) : newValues(request.mode === "new" ? request.prefill : {}, today)}
            today={today}
            subjectSuggestions={subjectSuggestions(state.sessions)}
            chapters={request.mode === "new"}
            onValid={handleValid}
          />
        ) : null}
      </Dialog>
    </EntryDialogContext.Provider>
  );
}
