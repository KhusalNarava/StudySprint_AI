"use client";

import { Timer } from "lucide-react";
import { EmptyState } from "@/components/ui/empty-state";

/** Placeholder. Item A5c replaces this file with the real focus timer. */
export function TimerView() {
  return (
    <EmptyState
      icon={Timer}
      title="The focus timer is being built"
      description="A timer that can hand its time over to a new study entry will appear here."
    />
  );
}
