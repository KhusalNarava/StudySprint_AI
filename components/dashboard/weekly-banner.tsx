"use client";

import { motion } from "framer-motion";
import { Trophy, X } from "lucide-react";
import { ICON_STROKE } from "@/components/system/icons";
import { DURATION_SLOW, EASE_OUT } from "@/components/system/motion-tokens";
import { IconButton } from "@/components/ui/button";
import { useWeeklyBanner } from "./use-celebration";

/** "Weekly goal hit": slides in after a save pushed the week over its goal, then leaves by itself. */
export function WeeklyHitBanner() {
  const [visible, hide] = useWeeklyBanner();
  if (!visible) return null;
  return (
    <motion.div
      role="status"
      initial={{ opacity: 0, y: -8 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: DURATION_SLOW, ease: EASE_OUT }}
      className="flex items-center gap-3 rounded-lg border border-success/40 bg-success-soft p-3 pl-4 text-ink shadow-card"
    >
      <Trophy aria-hidden className="size-5 shrink-0 text-success" strokeWidth={ICON_STROKE} />
      <div className="min-w-0 flex-1">
        <p className="text-sm font-semibold text-ink">Weekly goal hit</p>
        <p className="text-sm text-ink-muted">You reached your weekly study goal. Well done.</p>
      </div>
      <IconButton
        aria-label="Dismiss weekly goal message"
        icon={<X aria-hidden className="size-4" strokeWidth={ICON_STROKE} />}
        size="sm"
        onClick={hide}
      />
    </motion.div>
  );
}
