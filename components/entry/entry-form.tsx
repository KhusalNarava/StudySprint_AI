"use client";

import { useEffect, useId, useRef, useState, type FormEvent } from "react";
import { Field } from "@/components/ui/field";
import { DateInput, NumberInput, TextInput } from "@/components/ui/input";
import { SegmentedRating } from "@/components/ui/segmented-rating";
import { MIN_DATE_KEY } from "@/lib/date";
import {
  MAX_SESSION_MINUTES,
  MIN_SESSION_MINUTES,
  validateStudyEntry,
  type FieldErrors,
  type StudyEntryData,
} from "@/lib/schemas";
import { ChapterRow, useChapterChoice, type ChapterChoiceResult } from "./chapter-row";

/** What the form holds while the student types. Everything is text until it is validated. */
export interface EntryFormValues {
  date: string;
  subject: string;
  topic: string;
  minutes: string;
  confidence: number | null;
}

type FieldName = "date" | "subject" | "topic" | "minutes" | "confidence";
// Top to bottom, as the fields appear. The first one with an error gets focus.
const FIELD_ORDER: readonly FieldName[] = ["date", "subject", "topic", "minutes", "confidence"];

export interface EntryFormProps {
  /** Id for the <form>, so a button outside it (the dialog footer) can submit it. */
  formId: string;
  initialValues: EntryFormValues;
  /** Today's local date key. The date cannot be later than this. */
  today: string;
  /** Subjects used before, offered as suggestions. Any new subject is still allowed. */
  subjectSuggestions: readonly string[];
  /** Shows the optional Chapter row (new sessions only; an edit never changes a chapter). */
  chapters?: boolean;
  /** Called only with data that passed validation. The second value is the chosen chapter, or null. */
  onValid: (entry: StudyEntryData, chapter: ChapterChoiceResult | null) => void;
}

export function EntryForm({
  formId,
  initialValues,
  today,
  subjectSuggestions,
  chapters = false,
  onValid,
}: EntryFormProps) {
  const [values, setValues] = useState<EntryFormValues>(initialValues);
  const [errors, setErrors] = useState<FieldErrors>({});
  const [focusRequest, setFocusRequest] = useState<{ field: FieldName } | null>(null);
  const formRef = useRef<HTMLFormElement>(null);
  const listId = useId();
  const chapterChoice = useChapterChoice(values.subject, chapters);

  // After a failed submit, move focus to the first field with a problem.
  useEffect(() => {
    if (!focusRequest) return;
    const target = formRef.current?.querySelector<HTMLElement>(`[name="${focusRequest.field}"]`);
    if (!target) return;
    // Bring the first invalid field into view inside the scrolling dialog body, then focus it.
    (target.closest("fieldset") ?? target).scrollIntoView?.({ block: "center", behavior: "auto" });
    target.focus({ preventScroll: true });
  }, [focusRequest]);

  function change<K extends FieldName>(name: K, value: EntryFormValues[K]) {
    setValues((current) => ({ ...current, [name]: value }));
    // The message is about the old value, so it goes away when the student changes it.
    setErrors((current) => {
      if (!(name in current)) return current;
      const next = { ...current };
      delete next[name];
      return next;
    });
  }

  function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const result = validateStudyEntry(
      {
        date: values.date,
        subject: values.subject,
        topic: values.topic,
        minutes: values.minutes,
        confidence: values.confidence,
      },
      today,
    );
    if (!result.ok) {
      setErrors(result.errors);
      const first = FIELD_ORDER.find((name) => result.errors[name] !== undefined);
      if (first) setFocusRequest({ field: first });
      return;
    }
    setErrors({});
    onValid(result.data, chapterChoice.result());
  }

  return (
    <form
      id={formId}
      ref={formRef}
      noValidate
      onSubmit={handleSubmit}
      className="grid gap-x-4 gap-y-3 sm:grid-cols-2 sm:gap-y-5"
    >
      <Field label="Date" requirement="required" error={errors.date}>
        <DateInput
          name="date"
          value={values.date}
          min={MIN_DATE_KEY}
          max={today}
          onChange={(event) => change("date", event.target.value)}
        />
      </Field>

      <Field
        label="Subject"
        requirement="required"
        hint="Pick a subject you used before or type a new one."
        error={errors.subject}
      >
        <TextInput
          name="subject"
          value={values.subject}
          list={listId}
          autoComplete="off"
          placeholder="For example Mathematics"
          onChange={(event) => change("subject", event.target.value)}
        />
        <datalist id={listId}>
          {subjectSuggestions.map((subject) => (
            <option key={subject} value={subject} />
          ))}
        </datalist>
      </Field>
      <Field
        label="Topic"
        requirement="optional"
        hint="What you worked on."
        error={errors.topic}
        className="sm:col-span-2"
      >
        <TextInput
          name="topic"
          value={values.topic}
          autoComplete="off"
          onChange={(event) => change("topic", event.target.value)}
        />
      </Field>

      <Field
        label="Minutes studied"
        requirement="required"
        hint={`Whole minutes, ${MIN_SESSION_MINUTES} to ${MAX_SESSION_MINUTES}.`}
        error={errors.minutes}
      >
        <NumberInput
          name="minutes"
          value={values.minutes}
          onChange={(event) => change("minutes", event.target.value)}
        />
      </Field>

      <SegmentedRating
        name="confidence"
        label="Confidence (required)"
        required
        className="sm:col-span-2"
        value={values.confidence}
        error={errors.confidence}
        onValueChange={(value) => change("confidence", value)}
      />

      {chapters ? <ChapterRow choice={chapterChoice} /> : null}
    </form>
  );
}
