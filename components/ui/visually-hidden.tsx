import type { ComponentPropsWithRef } from "react";
import { cn } from "./cn";

/** Text for screen readers only. */
export function VisuallyHidden({
  className,
  ...props
}: ComponentPropsWithRef<"span">) {
  return <span className={cn("sr-only", className)} {...props} />;
}
