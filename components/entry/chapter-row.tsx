"use client";

import { ChevronDown } from "lucide-react";
import { useId, useState, type KeyboardEvent } from "react";
import { useStudy } from "@/components/providers/study-provider";
import { ICON_STROKE } from "@/components/system/icons";
import { Button } from "@/components/ui/button";
import { cn } from "@/components/ui/cn";
import { Field, useFieldControl } from "@/components/ui/field";
import { TextInput, controlClasses } from "@/components/ui/input";
import { makeSubjectKey } from "@/lib/schemas";
import { addChapters, chaptersOf } from "@/lib/syllabus";
import type { Chapter } from "@/lib/types";

/** What a save sends to the store when a chapter is chosen. */
export interface ChapterChoiceResult {
  chapterId: string;
  /** The "Chapter progress now" value. The store only raises a chapter, never lowers it. */
  chapterProgress: number;
}

export interface ChapterChoice {
  /** True once a subject is typed. The row is hidden before that. */
  visible: boolean;
  subjectKey: string;
  chapters: readonly Chapter[];
  selected: Chapter | null;
  progress: number;
  /** Set when the last "Add" had nothing new to add (every title already exists). */
  addNote: string | null;
  select: (chapterId: string | null) => void;
  setProgress: (value: number) => void;
  add: (input: string) => void;
  /** The chapter data to save with the session, or null when no chapter is chosen. */
  result: () => ChapterChoiceResult | null;
}

/**
 * Holds the optional chapter choice of the Log a session form. The form reads `result()` on save.
 * Chapters are added through the store at once (they are the student's syllabus, not part of the session).
 */
export function useChapterChoice(subject: string, enabled: boolean): ChapterChoice {
  const { state, dispatch } = useStudy();
  const subjectKey = makeSubjectKey(subject);
  const visible = enabled && subjectKey !== "";
  const chapters = visible ? chaptersOf(state.syllabus, subjectKey) : [];
  const [chapterId, setChapterId] = useState<string | null>(null);
  const [progressEdit, setProgressEdit] = useState<number | null>(null);
  // Chapters that existed before the last "Add", so the new one can be picked for the student.
  const [pending, setPending] = useState<{ key: string; ids: ReadonlySet<string> } | null>(null);
  const [addNote, setAddNote] = useState<string | null>(null);

  const added =
    pending && pending.key === subjectKey ? chapters.find((chapter) => !pending.ids.has(chapter.id)) : undefined;
  const selected = chapters.find((chapter) => chapter.id === chapterId) ?? added ?? null;
  const progress = selected ? (progressEdit ?? selected.progress) : 0;

  return {
    visible,
    subjectKey,
    chapters,
    selected,
    progress,
    addNote,
    select(id) {
      setPending(null);
      setChapterId(id);
      setProgressEdit(null);
    },
    setProgress: setProgressEdit,
    add(input) {
      if (!visible) return;
      // The lib returns the same object when nothing new was added (empty input or only titles that exist).
      if (addChapters(state.syllabus, subjectKey, input, () => "probe") === state.syllabus) {
        setAddNote(input.trim() === "" ? "Type a chapter title first." : "Those chapters are already in the list.");
        return;
      }
      setAddNote(null);
      setPending({ key: subjectKey, ids: new Set(chapters.map((chapter) => chapter.id)) });
      setChapterId(null);
      setProgressEdit(null);
      dispatch({ type: "ADD_CHAPTERS", subjectKey, input });
    },
    result: () => (selected ? { chapterId: selected.id, chapterProgress: progress } : null),
  };
}

const NO_CHAPTER = "";

function ChapterSelect({ choice }: { choice: ChapterChoice }) {
  const field = useFieldControl();
  return (
    <div className="relative">
      <select
        {...field}
        name="chapterId"
        className={cn(controlClasses, "appearance-none pr-9")}
        value={choice.selected?.id ?? NO_CHAPTER}
        onChange={(event) => choice.select(event.target.value === NO_CHAPTER ? null : event.target.value)}
      >
        <option value={NO_CHAPTER}>No chapter</option>
        {choice.chapters.map((chapter) => (
          <option key={chapter.id} value={chapter.id}>
            {chapter.title} ({chapter.progress}%)
          </option>
        ))}
      </select>
      <ChevronDown
        aria-hidden
        strokeWidth={ICON_STROKE}
        className="pointer-events-none absolute right-3 top-1/2 size-4 -translate-y-1/2 text-ink-subtle"
      />
    </div>
  );
}

// A native range input keeps keyboard, touch and screen reader behaviour. accent-color paints it with the cobalt token.
function ProgressSlider({ value, onChange }: { value: number; onChange: (value: number) => void }) {
  const field = useFieldControl();
  return (
    <div className="flex items-center gap-3">
      <input
        {...field}
        type="range"
        name="chapterProgress"
        min={0}
        max={100}
        step={1}
        value={value}
        aria-valuetext={`${value} percent`}
        onChange={(event) => onChange(Number(event.target.value))}
        className="h-11 min-w-0 flex-1 cursor-pointer accent-accent-solid"
      />
      <output aria-hidden className="tnum w-12 shrink-0 text-right text-sm font-medium text-ink">
        {value}%
      </output>
    </div>
  );
}

/**
 * One collapsed optional row of the Log a session form: pick a chapter of the subject, add chapters, and say
 * how far the chapter is now. It is shown only after a subject is typed.
 */
export function ChapterRow({ choice }: { choice: ChapterChoice }) {
  const [open, setOpen] = useState(false);
  const [draft, setDraft] = useState("");
  const panelId = useId();
  if (!choice.visible) return null;

  function submitDraft() {
    choice.add(draft);
    // Clear only when something was added, so a typo stays editable.
    if (draft.trim() !== "") setDraft("");
  }

  function onDraftKeyDown(event: KeyboardEvent<HTMLInputElement>) {
    if (event.key !== "Enter") return;
    // Enter here adds the chapter. It must not save the whole session.
    event.preventDefault();
    submitDraft();
  }

  const summary = choice.selected ? choice.selected.title : null;

  return (
    <div className="min-w-0 rounded-md border border-line bg-surface-2/40 sm:col-span-2" data-chapter-row>
      <button
        type="button"
        aria-expanded={open}
        aria-controls={panelId}
        onClick={() => setOpen((current) => !current)}
        className="group flex min-h-11 w-full items-center justify-between gap-3 rounded-md px-3 text-left text-sm font-medium text-ink hover:bg-surface-3"
      >
        <span className="min-w-0 truncate">
          Chapter <span className="font-normal text-ink-muted">(optional)</span>
          {summary ? <span className="ml-2 font-normal text-ink-subtle">{summary}</span> : null}
        </span>
        <ChevronDown
          aria-hidden
          strokeWidth={ICON_STROKE}
          className="size-4 shrink-0 text-ink-subtle transition-transform duration-fast ease-out group-aria-expanded:rotate-180"
        />
      </button>
      {open ? (
        <div id={panelId} className="grid gap-3 border-t border-line p-3 sm:gap-4">
          {choice.chapters.length === 0 ? (
            <p className="text-sm text-ink-muted">No chapters for this subject yet.</p>
          ) : (
            <Field label="Chapter">
              <ChapterSelect choice={choice} />
            </Field>
          )}
          <Field
            label="Add chapter"
            hint="One title, or several separated by commas."
            error={choice.addNote ?? undefined}
          >
            <div className="flex items-start gap-2">
              <TextInput
                name="newChapter"
                value={draft}
                autoComplete="off"
                onChange={(event) => setDraft(event.target.value)}
                onKeyDown={onDraftKeyDown}
              />
              <Button variant="secondary" onClick={submitDraft} className="min-h-10 pointer-coarse:min-h-11">
                Add
              </Button>
            </div>
          </Field>
          {choice.selected ? (
            <Field
              label="Chapter progress now"
              hint="Progress only goes up when you save a session; edit it in Analytics to lower it."
            >
              <ProgressSlider value={choice.progress} onChange={choice.setProgress} />
            </Field>
          ) : null}
        </div>
      ) : null}
    </div>
  );
}
