"use client";

import { ChevronDown, RotateCcw, Search } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { cn } from "@/components/ui/cn";
import { Field, useFieldControl } from "@/components/ui/field";
import { DateInput, TextInput, controlClasses } from "@/components/ui/input";
import type { SessionFilters } from "@/lib/selectors";
import { normaliseSubjectDisplay } from "@/lib/subject-color";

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
  /** Changes on Reset: remounts the date fields so a half-typed date is cleared too. */
  resetNonce?: number;
  /** True while a date field holds text the browser cannot read yet (a half-typed date). */
  onPartialDate?: (partial: boolean) => void;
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
    <div className="relative">
      <select
        {...field}
        name="subjectKey"
        className={cn(controlClasses, "appearance-none pr-9")}
        value={value}
        onChange={(event) => onChange(event.target.value)}
      >
        <option value="">All subjects</option>
        {subjects.map((subject) => (
          <option key={subject.key} value={subject.key}>
            {normaliseSubjectDisplay(subject.label) || subject.label}
          </option>
        ))}
      </select>
      <ChevronDown
        aria-hidden
        className="pointer-events-none absolute right-3 top-1/2 size-4 -translate-y-1/2 text-ink-subtle"
      />
    </div>
  );
}

/**
 * The filter fields as one toolbar: search, subject and a date range on a single row from the
 * medium breakpoint up, stacked on a phone. The count line and the Reset button live next to the
 * results.
 */
export function HistoryFilters({ filters, subjects, onChange, rangeError, resetNonce = 0, onPartialDate }: HistoryFiltersProps) {
  return (
    <Card
      lift={false}
      padding="sm"
      className={
        "grid items-start gap-3 sm:grid-cols-2 " +
        "md:grid-cols-[minmax(0,1.4fr)_minmax(0,1fr)_minmax(10.5rem,0.9fr)_minmax(10.5rem,0.9fr)] " +
        // The shared Field label is 14 px ink; in a toolbar it reads as a quiet caption.
        "[&_label]:text-xs [&_label]:text-ink-subtle"
      }
    >
      <Field label="Search subject or topic" className="sm:col-span-2 md:col-span-1">
        <div className="relative">
          <Search
            aria-hidden
            className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-ink-subtle"
          />
          <TextInput
            type="search"
            name="query"
            autoComplete="off"
            className="pl-9"
            value={filters.query}
            onChange={(event) => onChange({ ...filters, query: event.target.value })}
          />
        </div>
      </Field>
      <Field label="Subject" className="sm:col-span-2 md:col-span-1">
        <SubjectSelect
          value={filters.subjectKey}
          subjects={subjects}
          onChange={(subjectKey) => onChange({ ...filters, subjectKey })}
        />
      </Field>
      <Field label="From date">
        <DateInput
          key={`from-${resetNonce}`}
          name="from"
          value={filters.from}
          onChange={(event) => {
            onPartialDate?.(event.target.validity.badInput);
            onChange({ ...filters, from: event.target.value });
          }}
        />
      </Field>
      <Field label="To date" error={rangeError}>
        <DateInput
          key={`to-${resetNonce}`}
          name="to"
          value={filters.to}
          onChange={(event) => {
            onPartialDate?.(event.target.validity.badInput);
            onChange({ ...filters, to: event.target.value });
          }}
        />
      </Field>
    </Card>
  );
}

export interface ResetFiltersButtonProps {
  onReset: () => void;
}

export function ResetFiltersButton({ onReset }: ResetFiltersButtonProps) {
  return (
    <Button variant="secondary" size="sm" onClick={onReset}>
      <RotateCcw aria-hidden className="size-4" />
      Reset filters
    </Button>
  );
}
