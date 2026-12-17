"use client";

import { RotateCcw } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Field, useFieldControl } from "@/components/ui/field";
import { DateInput, TextInput, controlClasses } from "@/components/ui/input";
import type { SessionFilters } from "@/lib/selectors";

export interface SubjectOption {
  key: string;
  label: string;
}

export interface HistoryFiltersProps {
  /** Edited values of the four filters. Empty text means "not set". */
  filters: Required<SessionFilters>;
  subjects: readonly SubjectOption[];
  onChange: (next: Required<SessionFilters>) => void;
  /** Shown when From is later than To. */
  rangeError: string | null;
}

// A native select: reliable on phones and with a keyboard or screen reader. useFieldControl
// links it to its Field label, hint and error like the other form controls.
function SubjectSelect({
  value,
  subjects,
  onChange,
}: {
  value: string;
  subjects: readonly SubjectOption[];
  onChange: (subjectKey: string) => void;
}) {
  const field = useFieldControl();
  return (
    <select
      {...field}
      name="subjectKey"
      className={controlClasses}
      value={value}
      onChange={(event) => onChange(event.target.value)}
    >
      <option value="">All subjects</option>
      {subjects.map((subject) => (
        <option key={subject.key} value={subject.key}>
          {subject.label}
        </option>
      ))}
    </select>
  );
}

/** The filter fields. The count line and the Reset button live next to the results. */
export function HistoryFilters({ filters, subjects, onChange, rangeError }: HistoryFiltersProps) {
  return (
    <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
      <Field label="Search subject or topic">
        <TextInput
          type="search"
          name="query"
          autoComplete="off"
          value={filters.query}
          onChange={(event) => onChange({ ...filters, query: event.target.value })}
        />
      </Field>
      <Field label="Subject">
        <SubjectSelect
          value={filters.subjectKey}
          subjects={subjects}
          onChange={(subjectKey) => onChange({ ...filters, subjectKey })}
        />
      </Field>
      <Field label="From date">
        <DateInput
          name="from"
          value={filters.from}
          onChange={(event) => onChange({ ...filters, from: event.target.value })}
        />
      </Field>
      <Field label="To date" error={rangeError}>
        <DateInput
          name="to"
          value={filters.to}
          onChange={(event) => onChange({ ...filters, to: event.target.value })}
        />
      </Field>
    </div>
  );
}

export interface ResetFiltersButtonProps {
  onReset: () => void;
}

export function ResetFiltersButton({ onReset }: ResetFiltersButtonProps) {
  return (
    <Button variant="secondary" onClick={onReset}>
      <RotateCcw aria-hidden className="size-4" />
      Reset Filters
    </Button>
  );
}
