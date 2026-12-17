"use client";

import { LayoutDashboard } from "lucide-react";
import { EmptyState } from "@/components/ui/empty-state";

/** Placeholder. Item A5a replaces this file with the real study workspace. */
export function WorkspaceView() {
  return (
    <EmptyState
      icon={LayoutDashboard}
      title="The study workspace is being built"
      description="Weekly progress, subject totals and alerts will appear here. Nothing has been recorded yet, so there is nothing to show."
    />
  );
}
