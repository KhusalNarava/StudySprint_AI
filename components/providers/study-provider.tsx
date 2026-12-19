"use client";

import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useReducer,
  useRef,
  useState,
  type ReactNode,
} from "react";
import { todayLocalKey } from "@/lib/date";
import {
  STORAGE_KEY,
  clearTimerKey,
  createInitialState,
  loadState,
  saveState,
} from "@/lib/storage";
import { reduce, type StudyAction } from "@/lib/store";
import type { StudySprintState } from "@/lib/types";
import { clearAllAppKeys } from "./clear-app-keys";
import { StorageNotices } from "./storage-notices";

/** Returns the current time. Tests pass a fixed clock; the app uses the real one. */
export type Clock = () => Date;

const systemClock: Clock = () => new Date();

export const SAVE_FAILED_MESSAGE =
  "Your latest changes could not be saved in this browser. They are only kept for this visit, so reloading or closing this page will lose them.";

interface StudyContextValue {
  state: StudySprintState;
  /** The only way to change data. Actions are checked and applied by `reduce` in lib/store.ts. */
  dispatch: (action: StudyAction) => void;
  /** False until saved data has been read from this browser. Show a skeleton until then. */
  hydrated: boolean;
  /** Today's local date key (YYYY-MM-DD). It is "" until `hydrated` is true. */
  today: string;
  /** The clock the provider uses. Use it when you need a timestamp for a new record. */
  now: Clock;
  /** Goes up by one each time Clear All runs. A screen that holds its own copy of cleared data uses it as a React key to start fresh. */
  clearEpoch: number;
  /** Goes up by one when another tab clears all data. Messages that could bring cleared data back (Undo) are closed when it changes. */
  externalClearEpoch: number;
}

const StudyContext = createContext<StudyContextValue | null>(null);

// ---------------------------------------------------------------- model

interface Model {
  state: StudySprintState;
  hydrated: boolean;
  today: string;
  /** Plain-words notice from loading (unreadable data, saving turned off). Null when none. */
  notice: string | null;
  saveFailed: boolean;
  /** The student closed the save warning. It comes back after a later successful save fails again. */
  saveWarningDismissed: boolean;
  clearEpoch: number;
  externalClearEpoch: number;
}

type ModelAction =
  | { type: "LOADED"; state: StudySprintState; notice: string | null; today: string; clearedElsewhere?: boolean }
  | { type: "STUDY"; action: StudyAction; now: Date }
  | { type: "SET_TODAY"; today: string }
  | { type: "SAVE_RESULT"; ok: boolean }
  | { type: "DISMISS_NOTICE" }
  | { type: "DISMISS_SAVE_WARNING" };

function initialModel(): Model {
  return {
    state: createInitialState(),
    hydrated: false,
    today: "",
    notice: null,
    saveFailed: false,
    saveWarningDismissed: false,
    clearEpoch: 0,
    externalClearEpoch: 0,
  };
}

function modelReducer(model: Model, action: ModelAction): Model {
  switch (action.type) {
    case "LOADED":
      return {
        ...model,
        state: action.state,
        hydrated: true,
        today: action.today,
        notice: action.notice ?? model.notice,
        ...(action.clearedElsewhere
          ? { clearEpoch: model.clearEpoch + 1, externalClearEpoch: model.externalClearEpoch + 1 }
          : {}),
      };
    case "STUDY": {
      // Nothing may change data before the saved data has been read, or it would be overwritten.
      if (!model.hydrated) return model;
      const next = reduce(model.state, action.action, action.now);
      if (next === model.state) return model;
      return action.action.type === "CLEAR_ALL_DATA"
        ? { ...model, state: next, clearEpoch: model.clearEpoch + 1 }
        : { ...model, state: next };
    }
    case "SET_TODAY":
      return model.today === action.today ? model : { ...model, today: action.today };
    case "SAVE_RESULT":
      if (action.ok) {
        return model.saveFailed || model.saveWarningDismissed
          ? { ...model, saveFailed: false, saveWarningDismissed: false }
          : model;
      }
      return model.saveFailed ? model : { ...model, saveFailed: true };
    case "DISMISS_NOTICE":
      return { ...model, notice: null };
    case "DISMISS_SAVE_WARNING":
      return { ...model, saveWarningDismissed: true };
    default:
      return model;
  }
}

// Milliseconds from `now` to the next local midnight, plus a second of margin.
function msUntilNextMidnight(now: Date): number {
  const next = new Date(now.getFullYear(), now.getMonth(), now.getDate() + 1, 0, 0, 0, 0);
  return Math.max(1000, next.getTime() - now.getTime() + 1000);
}

// ---------------------------------------------------------------- provider

export interface StudyProviderProps {
  children: ReactNode;
  /** Injectable clock for tests. Defaults to the real time. */
  now?: Clock;
}

/**
 * Holds the whole app state. The first render never reads localStorage, so server and
 * client markup match; saved data is read once in an effect (`hydrated` turns true).
 */
export function StudyProvider({ children, now: clockProp = systemClock }: StudyProviderProps) {
  // The clock is fixed for the life of the provider, so a new function each render cannot reload data.
  const [now] = useState<Clock>(() => clockProp);
  const [model, modelDispatch] = useReducer(modelReducer, undefined, initialModel);
  // The last state object known to be in storage, so loading never triggers a pointless write.
  const persisted = useRef<StudySprintState | null>(null);

  const dispatch = useCallback(
    (action: StudyAction) => {
      // Clear All also removes the recovery copy, the timer and the other keys the app owns, which the reducer cannot reach.
      if (action.type === "CLEAR_ALL_DATA") clearAllAppKeys();
      modelDispatch({ type: "STUDY", action, now: now() });
    },
    [now],
  );

  // Read saved data once, after the first render.
  useEffect(() => {
    const result = loadState(undefined, now());
    persisted.current = result.state;
    modelDispatch({
      type: "LOADED",
      state: result.state,
      notice: result.notice ?? null,
      today: todayLocalKey(now()),
    });
  }, [now]);

  // Save after every change. A failed save keeps the data in memory and shows a warning.
  const { state, hydrated } = model;
  useEffect(() => {
    if (!hydrated || persisted.current === state) return;
    persisted.current = state;
    modelDispatch({ type: "SAVE_RESULT", ok: saveState(state).ok });
  }, [state, hydrated]);

  // Another tab changed the saved data: take its version (best effort, last write wins).
  useEffect(() => {
    if (!hydrated) return;
    const onStorage = (event: StorageEvent) => {
      if (event.key !== null && event.key !== STORAGE_KEY) return;
      // The saved data was removed (Clear All in another tab): this tab's running timer and Undo messages are stale too.
      const clearedElsewhere = event.key === null || event.newValue === null;
      if (clearedElsewhere) clearTimerKey();
      const result = loadState(undefined, now());
      persisted.current = result.state;
      modelDispatch({
        type: "LOADED",
        state: result.state,
        notice: result.source === "recovered" ? result.notice : null,
        today: todayLocalKey(now()),
        clearedElsewhere,
      });
    };
    window.addEventListener("storage", onStorage);
    return () => window.removeEventListener("storage", onStorage);
  }, [hydrated, now]);

  // Keep "today" right: refresh at local midnight and when the tab becomes visible again.
  useEffect(() => {
    if (!hydrated) return;
    let timer: ReturnType<typeof setTimeout> | undefined;
    const refresh = () => modelDispatch({ type: "SET_TODAY", today: todayLocalKey(now()) });
    const schedule = () => {
      if (timer !== undefined) clearTimeout(timer);
      timer = setTimeout(() => {
        refresh();
        schedule();
      }, msUntilNextMidnight(now()));
    };
    const onVisible = () => {
      if (document.visibilityState !== "visible") return;
      refresh();
      schedule();
    };
    schedule();
    document.addEventListener("visibilitychange", onVisible);
    return () => {
      if (timer !== undefined) clearTimeout(timer);
      document.removeEventListener("visibilitychange", onVisible);
    };
  }, [hydrated, now]);

  const value = useMemo<StudyContextValue>(
    () => ({ state, dispatch, hydrated, today: model.today, now, clearEpoch: model.clearEpoch, externalClearEpoch: model.externalClearEpoch }),
    [state, dispatch, hydrated, model.today, now, model.clearEpoch, model.externalClearEpoch],
  );

  return (
    <StudyContext.Provider value={value}>
      <StorageNotices
        loadNotice={model.notice}
        onDismissLoadNotice={() => modelDispatch({ type: "DISMISS_NOTICE" })}
        saveWarning={model.saveFailed && !model.saveWarningDismissed ? SAVE_FAILED_MESSAGE : null}
        onDismissSaveWarning={() => modelDispatch({ type: "DISMISS_SAVE_WARNING" })}
      />
      {children}
    </StudyContext.Provider>
  );
}

/** The app state, the dispatcher, whether saved data has loaded, and today's date key. */
export function useStudy(): StudyContextValue {
  const value = useContext(StudyContext);
  if (!value) throw new Error("useStudy must be used inside <StudyProvider>.");
  return value;
}

/** Today's local date key (YYYY-MM-DD). Updates at local midnight and when the tab is shown again. "" until loaded. */
export function useToday(): string {
  return useStudy().today;
}
