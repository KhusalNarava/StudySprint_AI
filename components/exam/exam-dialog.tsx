"use client";

import { useEffect, useId, useRef, useState, type FormEvent } from "react";
import { Button } from "@/components/ui/button";
import { Dialog } from "@/components/ui/dialog";
import { Field, useFieldControl } from "@/components/ui/field";
import { DateInput, NumberInput, TextInput, controlClasses } from "@/components/ui/input";
import { MIN_DATE_KEY } from "@/lib/date";
import { MAX_SESSION_MINUTES, validateExamProfile, type FieldErrors } from "@/lib/schemas";
import type { ExamProfile, Intensity } from "@/lib/types";

const INTENSITIES: readonly { value: Intensity; label: string }[] = [
  { value: "steady", label: "Steady: a calm, regular pace" },
  { value: "moderate", label: "Moderate: a balanced pace" },
  { value: "intensive", label: "Intensive: a high-effort push" },
];

interface FormValues {
  examName: string;
  examDate: string;
  targetOutcome: string;
  intensity: Intensity;
  dailyAvailableMinutes: string;
}

type FieldName = keyof FormValues;
const FIELD_ORDER: readonly FieldName[] = [
  "examName",
  "examDate",
  "targetOutcome",
  "intensity",
  "dailyAvailableMinutes",
];

// Minutes are typed as text. Anything that is not plain digits goes on as NaN, so the schema
// gives its own message. An empty field goes on as undefined for the same reason.
const DIGITS = /^\d+(\.\d*)?$/;
function minutesValue(text: string): number | undefined {
  const trimmed = text.trim();
  if (trimmed === "") return undefined;
  return DIGITS.test(trimmed) ? Number(trimmed) : Number.NaN;
}

// A removed exam (enabled false) opens as a blank form, so old text does not come back.
function initialValues(profile: ExamProfile): FormValues {
  const active = profile.enabled;
  return {
    examName: active ? profile.examName : "",
    examDate: active ? (profile.examDate ?? "") : "",
    targetOutcome: active ? profile.targetOutcome : "",
    intensity: profile.intensity,
    dailyAvailableMinutes: String(profile.dailyAvailableMinutes),
  };
}

function IntensitySelect({
  value,
  onChange,
}: {
  value: Intensity;
  onChange: (value: Intensity) => void;
}) {
  const field = useFieldControl();
  return (
    <select
      {...field}
      name="intensity"
      className={controlClasses}
      value={value}
      onChange={(event) => {
        const next = INTENSITIES.find((item) => item.value === event.target.value);
        if (next) onChange(next.value);
      }}
    >
      {INTENSITIES.map((item) => (
        <option key={item.value} value={item.value}>
          {item.label}
        </option>
      ))}
    </select>
  );
}

export interface ExamDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  /** The saved profile. Its weakness notes are carried through unchanged on save. */
  profile: ExamProfile;
  /** Called only with a profile that passed validation, with enabled set to true. */
  onSave: (profile: ExamProfile) => void;
}

/** PRD 12.2: exam name, optional date, target, intensity and daily time. Nothing here blocks logging. */
export function ExamDialog({ open, onOpenChange, profile, onSave }: ExamDialogProps) {
  const formId = useId();
  return (
    <Dialog
      open={open}
      onOpenChange={onOpenChange}
      title={profile.enabled ? "Edit exam" : "Add an exam"}
      description="The exam date is optional. A past date is allowed and shows as passed."
      footer={
        <>
          <Button variant="secondary" onClick={() => onOpenChange(false)}>
            Cancel
          </Button>
          <Button type="submit" form={formId}>
            Save exam
          </Button>
        </>
      }
    >
      {open ? <ExamForm formId={formId} profile={profile} onSave={onSave} /> : null}
    </Dialog>
  );
}

function ExamForm({
  formId,
  profile,
  onSave,
}: {
  formId: string;
  profile: ExamProfile;
  onSave: (profile: ExamProfile) => void;
}) {
  const [values, setValues] = useState<FormValues>(() => initialValues(profile));
  const [errors, setErrors] = useState<FieldErrors>({});
  const [focusRequest, setFocusRequest] = useState<{ field: FieldName } | null>(null);
  const formRef = useRef<HTMLFormElement>(null);

  useEffect(() => {
    if (!focusRequest) return;
    formRef.current?.querySelector<HTMLElement>(`[name="${focusRequest.field}"]`)?.focus();
  }, [focusRequest]);

  function change<K extends FieldName>(name: K, value: FormValues[K]) {
    setValues((current) => ({ ...current, [name]: value }));
    setErrors((current) => {
      if (!(name in current)) return current;
      const next = { ...current };
      delete next[name];
      return next;
    });
  }

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const result = validateExamProfile({
      enabled: true,
      examName: values.examName,
      examDate: values.examDate.trim() === "" ? null : values.examDate.trim(),
      targetOutcome: values.targetOutcome,
      intensity: values.intensity,
      dailyAvailableMinutes: minutesValue(values.dailyAvailableMinutes),
      // The reducer replaces the whole profile, so the saved notes must travel with it.
      weaknessNotes: profile.weaknessNotes,
    });
    if (!result.ok) {
      // The schema checks the name only after every other field is valid, so a blank name
      // would stay unmentioned while another field is wrong. Report both at once.
      const found: FieldErrors = { ...result.errors };
      if (values.examName.trim() === "" && found.examName === undefined) found.examName = "Enter the exam name.";
      setErrors(found);
      const first = FIELD_ORDER.find((name) => found[name] !== undefined);
      if (first) setFocusRequest({ field: first });
      return;
    }
    setErrors({});
    onSave(result.data);
  }

  return (
    <form id={formId} ref={formRef} noValidate onSubmit={submit} className="flex flex-col gap-4">
      <Field label="Exam name" requirement="required" error={errors.examName}>
        <TextInput
          name="examName"
          value={values.examName}
          autoComplete="off"
          placeholder="For example Final physics exam"
          onChange={(event) => change("examName", event.target.value)}
        />
      </Field>
      <Field
        label="Exam date"
        requirement="optional"
        hint="Leave it empty if you do not know the date yet."
        error={errors.examDate}
      >
        <DateInput
          name="examDate"
          value={values.examDate}
          min={MIN_DATE_KEY}
          onChange={(event) => change("examDate", event.target.value)}
        />
      </Field>
      <Field
        label="Target outcome"
        requirement="optional"
        hint="In your own words and units, for example 85 percent or grade B."
        error={errors.targetOutcome}
      >
        <TextInput
          name="targetOutcome"
          value={values.targetOutcome}
          autoComplete="off"
          onChange={(event) => change("targetOutcome", event.target.value)}
        />
      </Field>
      <Field label="Study intensity" error={errors.intensity}>
        <IntensitySelect value={values.intensity} onChange={(value) => change("intensity", value)} />
      </Field>
      <Field
        label="Daily study time (minutes)"
        requirement="required"
        hint={`Whole minutes you can study each day, 1 to ${MAX_SESSION_MINUTES}.`}
        error={errors.dailyAvailableMinutes}
      >
        <NumberInput
          name="dailyAvailableMinutes"
          value={values.dailyAvailableMinutes}
          onChange={(event) => change("dailyAvailableMinutes", event.target.value)}
        />
      </Field>
    </form>
  );
}
