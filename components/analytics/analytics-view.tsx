"use client";

import { BarChart3 } from "lucide-react";
import { EmptyState } from "@/components/ui/empty-state";

/** Placeholder. Item A5b replaces this file with the real analytics view. */
export function AnalyticsView() {
  return (
    <EmptyState
      icon={BarChart3}
      title="Analytics is being built"
      description="Charts and insights built from your sessions will appear here. Nothing has been recorded yet, so there is nothing to show."
    />
  );
}
