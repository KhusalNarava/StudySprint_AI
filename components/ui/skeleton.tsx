import type { ComponentPropsWithRef } from "react";
import { cn } from "./cn";

/**
 * A placeholder block with a soft shimmer (the skeleton-shimmer surface in app/globals.css; still under
 * reduced motion). Wrap a group of skeletons in an element with role="status" and a VisuallyHidden
 * "Loading ..." text so screen readers hear the state.
 */
export function Skeleton({
  className,
  ...props
}: ComponentPropsWithRef<"div">) {
  return (
    <div
      aria-hidden
      className={cn("skeleton-shimmer rounded-md", className)}
      {...props}
    />
  );
}
