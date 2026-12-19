"use client";

import { Trash2 } from "lucide-react";
import { useState, type FormEvent } from "react";
import { useStudy } from "@/components/providers/study-provider";
import { ICON_STROKE } from "@/components/system/icons";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { Field } from "@/components/ui/field";
import { TextInput } from "@/components/ui/input";
import { addChapters, chapterDone } from "@/lib/syllabus";
import type { Chapter } from "@/lib/types";

export interface ChapterChecklistProps {
  subjectKey: string;
  subjectName: string;
  chapters: readonly Chapter[];
  /** Asks the card to confirm before a chapter is deleted. */
  onDelete: (chapter: Chapter) => void;
}

/**
 * The chapters of one subject: a tick (sets 100%, untick sets 0%), a small slider for any value, and a delete
 * button. Below the list, one input adds a single chapter or several separated by commas.
 */
export function ChapterChecklist({ subjectKey, subjectName, chapters, onDelete }: ChapterChecklistProps) {
  const { state, dispatch } = useStudy();
  const [draft, setDraft] = useState("");
  const [note, setNote] = useState<string | null>(null);

  const setProgress = (chapter: Chapter, progress: number) =>
    dispatch({ type: "SET_CHAPTER_PROGRESS", chapterId: chapter.id, progress });

  function onAdd(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (draft.trim() === "") {
      setNote("Type a chapter title first.");
      return;
    }
    // The lib returns the same object when nothing new would be added (only titles that already exist).
    if (addChapters(state.syllabus, subjectKey, draft, () => "probe") === state.syllabus) {
      setNote("Those chapters are already in the list.");
      return;
    }
    setNote(null);
    dispatch({ type: "ADD_CHAPTERS", subjectKey, input: draft });
    setDraft("");
  }

  return (
    <div role="group" aria-label={`${subjectName} chapters`} className="flex animate-rise-in flex-col gap-3 pb-2 pt-1">
      {chapters.length === 0 ? (
        <p className="text-sm text-ink-muted">No chapters for {subjectName} yet. Add the first one below.</p>
      ) : (
        <ul className="flex flex-col divide-y divide-line">
          {chapters.map((chapter) => (
            <li key={chapter.id} className="flex flex-wrap items-center gap-x-3 gap-y-0.5 py-1.5">
              <Checkbox
                label={<span className="break-words">{chapter.title}</span>}
                checked={chapterDone(chapter)}
                onChange={() => setProgress(chapter, chapterDone(chapter) ? 0 : 100)}
                className="min-w-0 basis-full sm:basis-0 sm:flex-1"
              />
              <input
                type="range"
                min={0}
                max={100}
                step={1}
                value={chapter.progress}
                aria-label={`Progress for ${chapter.title}`}
                aria-valuetext={`${chapter.progress} percent`}
                onChange={(event) => setProgress(chapter, Number(event.target.value))}
                className="h-11 min-w-0 flex-1 cursor-pointer accent-accent-solid sm:max-w-48"
              />
              <span aria-hidden className="tnum w-10 shrink-0 text-right text-sm text-ink-muted">
                {chapter.progress}%
              </span>
              <Button
                variant="ghost"
                aria-label={`Delete chapter ${chapter.title}`}
                onClick={() => onDelete(chapter)}
                className="size-9 px-0 pointer-coarse:size-11"
              >
                <Trash2 aria-hidden className="size-4" strokeWidth={ICON_STROKE} />
              </Button>
            </li>
          ))}
        </ul>
      )}
      <form onSubmit={onAdd} noValidate>
        <Field
          label="Add chapter"
          hint="One title, or several separated by commas."
          error={note ?? undefined}
        >
          <div className="flex items-start gap-2">
            <TextInput
              name={`newChapter-${subjectKey}`}
              value={draft}
              autoComplete="off"
              onChange={(event) => {
                setDraft(event.target.value);
                setNote(null);
              }}
            />
            <Button type="submit" variant="secondary" className="min-h-10 pointer-coarse:min-h-11">
              Add
            </Button>
          </div>
        </Field>
      </form>
    </div>
  );
}
