"use client";

import * as RadixSelect from "@radix-ui/react-select";
import { Check, ChevronDown } from "lucide-react";
import { ICON_STROKE } from "@/components/system/icons";
import { cn } from "./cn";
import { controlClasses } from "./input";
import { useFieldControl } from "./field";

export interface SelectOption {
  /** Must not be an empty string (Radix reserves it for "no selection"). */
  value: string;
  label: string;
}

export interface SelectProps {
  options: readonly SelectOption[];
  value?: string;
  defaultValue?: string;
  onValueChange?: (value: string) => void;
  placeholder?: string;
  disabled?: boolean;
  name?: string;
  className?: string;
  "aria-label"?: string;
}

export function Select({
  options,
  value,
  defaultValue,
  onValueChange,
  placeholder = "Select an option",
  disabled,
  name,
  className,
  "aria-label": ariaLabel,
}: SelectProps) {
  const field = useFieldControl();
  return (
    <RadixSelect.Root
      value={value}
      defaultValue={defaultValue}
      onValueChange={onValueChange}
      disabled={disabled}
      name={name}
    >
      <RadixSelect.Trigger
        {...field}
        aria-label={ariaLabel}
        className={cn(
          controlClasses,
          "group flex cursor-pointer items-center justify-between gap-2 text-left data-[placeholder]:text-ink-subtle data-[state=open]:border-accent",
          className,
        )}
      >
        <span className="min-w-0 truncate">
          <RadixSelect.Value placeholder={placeholder} />
        </span>
        <RadixSelect.Icon>
          <ChevronDown aria-hidden strokeWidth={ICON_STROKE} className="size-4 shrink-0 text-ink-subtle transition-transform duration-fast ease-out group-data-[state=open]:rotate-180" />
        </RadixSelect.Icon>
      </RadixSelect.Trigger>
      <RadixSelect.Portal>
        <RadixSelect.Content
          position="popper"
          sideOffset={4}
          className="z-(--z-popover) max-h-[min(20rem,var(--radix-select-content-available-height))] w-[var(--radix-select-trigger-width)] origin-(--radix-select-content-transform-origin) overflow-hidden rounded-lg border border-line-hover bg-surface-overlay text-ink shadow-overlay data-[state=open]:animate-scale-in"
        >
          <RadixSelect.Viewport className="p-1">
            {options.map((option) => (
              <RadixSelect.Item
                key={option.value}
                value={option.value}
                className="relative flex min-h-9 cursor-pointer select-none items-center rounded-sm py-1.5 pl-8 pr-3 text-sm text-ink-muted pointer-coarse:min-h-11 pointer-coarse:text-base data-[highlighted]:bg-surface-4 data-[highlighted]:text-ink data-[state=checked]:font-medium data-[state=checked]:text-ink data-[disabled]:opacity-50"
              >
                <span className="absolute left-2 inline-flex size-4 items-center justify-center text-accent">
                  <RadixSelect.ItemIndicator>
                    <Check aria-hidden strokeWidth={ICON_STROKE} className="size-4" />
                  </RadixSelect.ItemIndicator>
                </span>
                <RadixSelect.ItemText>{option.label}</RadixSelect.ItemText>
              </RadixSelect.Item>
            ))}
          </RadixSelect.Viewport>
        </RadixSelect.Content>
      </RadixSelect.Portal>
    </RadixSelect.Root>
  );
}
