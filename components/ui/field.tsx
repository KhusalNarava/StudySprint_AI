"use client";

import { AlertCircle } from "lucide-react";
import { createContext, useContext, useId, type ReactNode } from "react";
import { ICON_STROKE } from "@/components/system/icons";
import { cn } from "./cn";

interface FieldContextValue {
  id: string;
  describedBy: string | undefined;
  invalid: boolean;
  required: boolean;
}

const FieldContext = createContext<FieldContextValue | null>(null);

/** Props a form control needs to be wired to its Field (id, description, validity). */
export function useFieldControl(): {
  id?: string;
  "aria-describedby"?: string;
  "aria-invalid"?: true;
  "aria-required"?: true;
} {
  const ctx = useContext(FieldContext);
  if (!ctx) return {};
  return {
    id: ctx.id,
    "aria-describedby": ctx.describedBy,
    "aria-invalid": ctx.invalid ? true : undefined,
    "aria-required": ctx.required ? true : undefined,
  };
}

export interface FieldProps {
  label: ReactNode;
  /** Marks the field in the label text. Omit for no marker. */
  requirement?: "required" | "optional";
  /** Help text shown under the control. */
  hint?: ReactNode;
  /** Error text. When set, the control gets aria-invalid and the text is linked with aria-describedby. */
  error?: ReactNode;
  className?: string;
  /** Exactly one form control (TextInput, NumberInput, DateInput, Select). */
  children: ReactNode;
}

export function Field({
  label,
  requirement,
  hint,
  error,
  className,
  children,
}: FieldProps) {
  const uid = useId();
  const id = `field-${uid}`;
  const hintId = `${id}-hint`;
  const errorId = `${id}-error`;
  const hasHint = hint != null && hint !== false && hint !== "";
  const hasError = error != null && error !== false && error !== "";
  const describedBy =
    [hasHint ? hintId : null, hasError ? errorId : null]
      .filter(Boolean)
      .join(" ") || undefined;

  return (
    <FieldContext.Provider
      value={{
        id,
        describedBy,
        invalid: hasError,
        required: requirement === "required",
      }}
    >
      <div className={cn("flex min-w-0 flex-col gap-1.5", className)}>
        <label htmlFor={id} className="text-sm font-medium text-ink">
          {label}
          {requirement ? (
            <span className="ml-1 font-normal text-ink-muted">
              ({requirement})
            </span>
          ) : null}
        </label>
        {children}
        {hasHint ? (
          <p id={hintId} className="text-xs text-ink-subtle">
            {hint}
          </p>
        ) : null}
        {hasError ? (
          <p
            id={errorId}
            className="flex items-start gap-1.5 text-sm text-danger"
          >
            <AlertCircle
              aria-hidden
              className="mt-0.5 size-4 shrink-0"
              strokeWidth={ICON_STROKE}
            />
            <span className="min-w-0">{error}</span>
          </p>
        ) : null}
      </div>
    </FieldContext.Provider>
  );
}
