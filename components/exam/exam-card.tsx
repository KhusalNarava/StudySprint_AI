"use client";

import { CalendarDays, GraduationCap } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { formatDisplayDate } from "@/components/history/format";
import { useStudy } from "@/components/providers/study-provider";
import { Button } from "@/components/ui/button";
import { ConfirmDialog } from "@/components/ui/confirm-dialog";
import { useToast } from "@/components/ui/toast";
import { examDaysRemaining, type ExamCountdown } from "@/lib/selectors";
import type { ExamProfile } from "@/lib/types";
import { SectionCard } from "@/components/dashboard/section-card";
import { ExamDialog } from "./exam-dialog";

function countdownText(countdown: ExamCountdown): string {
  switch (countdown.kind) {
    case "days":
      return countdown.days === 1 ? "1 day left" : `${countdown.days} days left`;
    case "today":
      return "Today";
    case "passed":
      return "Passed";
    case "none":
      return "No date set";
  }
}

/** Optional exam profile and countdown. With no exam it offers a small "Add an exam date" action. */
export function ExamCard() {
  const { state, dispatch, today } = useStudy();
  const { toast } = useToast();
  const profile = state.examProfile;
  const [dialogOpen, setDialogOpen] = useState(false);
  const [confirmOpen, setConfirmOpen] = useState(false);
  const refocus = useRef(false);
  const mainButtonRef = useRef<HTMLButtonElement>(null);

  // The button that opened a dialog can be replaced by another one (Add becomes Edit and back),
  // so after a save or a removal keep focus on whichever main button is on screen now.
  useEffect(() => {
    if (refocus.current && !dialogOpen && !confirmOpen) {
      mainButtonRef.current?.focus();
      refocus.current = false;
    }
  }, [dialogOpen, confirmOpen, profile.enabled]);

  function save(next: ExamProfile) {
    dispatch({ type: "SET_EXAM_PROFILE", profile: next });
    toast({ title: `Exam saved: ${next.examName}`, tone: "success" });
    setDialogOpen(false);
    refocus.current = true;
  }

  function remove() {
    dispatch({ type: "SET_EXAM_PROFILE", profile: { ...profile, enabled: false } });
    toast({ title: "Exam removed", tone: "success" });
    refocus.current = true;
  }

  const dialogs = (
    <>
      <ExamDialog open={dialogOpen} onOpenChange={setDialogOpen} profile={profile} onSave={save} />
      <ConfirmDialog
        open={confirmOpen}
        onOpenChange={setConfirmOpen}
        title="Remove exam?"
        description="This removes the exam name, date and countdown from your workspace. Your study entries are not changed."
        confirmLabel="Remove exam"
        onConfirm={remove}
      />
    </>
  );

  if (!profile.enabled) {
    return (
      <SectionCard title="Exam" icon={GraduationCap}>
        <div className="flex flex-col items-start gap-3 rounded-md border border-dashed border-line-hover px-4 py-5">
          <p className="text-sm text-ink-subtle">No exam is set. This is optional.</p>
          <Button ref={mainButtonRef} variant="secondary" onClick={() => setDialogOpen(true)}>
            Add an exam date
          </Button>
        </div>
        {dialogs}
      </SectionCard>
    );
  }

  const countdown = examDaysRemaining(profile.examDate, today);
  return (
    <SectionCard title="Exam" icon={GraduationCap}>
      <p className="break-words text-sm font-medium text-ink">{profile.examName}</p>
      <p className="tnum mt-1 text-3xl font-semibold text-ink">{countdownText(countdown)}</p>
      {profile.examDate ? (
        <p className="mt-1 flex items-center gap-1.5 text-sm text-ink-subtle">
          <CalendarDays aria-hidden className="size-4 shrink-0" strokeWidth={1.75} />
          <span>
            <time dateTime={profile.examDate}>{formatDisplayDate(profile.examDate)}</time>
            {countdown.kind === "passed" ? `, ${Math.abs(countdown.days)} ${Math.abs(countdown.days) === 1 ? "day" : "days"} ago` : null}
          </span>
        </p>
      ) : (
        <p className="mt-1 text-sm text-ink-subtle">Add a date to see the countdown.</p>
      )}
      <div className="mt-4 flex flex-wrap gap-2 border-t border-line pt-4">
        <Button ref={mainButtonRef} variant="secondary" onClick={() => setDialogOpen(true)}>
          Edit exam
        </Button>
        <Button variant="ghost" onClick={() => setConfirmOpen(true)}>
          Remove exam
        </Button>
      </div>
      {dialogs}
    </SectionCard>
  );
}