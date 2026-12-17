import type { ComponentPropsWithRef } from "react";
import { cn } from "./cn";

/**
 * A still placeholder block. It does not pulse. Wrap a group of skeletons in an element with
 * role="status" and a VisuallyHidden "Loading ..." text so screen readers hear the state.
 */
export function Skeleton({
  className,
  ...props
}: ComponentPropsWithRef<"div">) {
  return (
    <div
      aria-hidden
      className={cn("rounded-md bg-surface-muted", className)}
      {...props}
    />
  );
}
