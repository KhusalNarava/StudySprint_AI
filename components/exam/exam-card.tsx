"use client";

import { CalendarDays } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { formatDisplayDate } from "@/components/history/format";
import { useStudy } from "@/components/providers/study-provider";
import { ICON_STROKE } from "@/components/system/icons";
import { SectionCard } from "@/components/system/section-card";
import { Button } from "@/components/ui/button";
import { ConfirmDialog } from "@/components/ui/confirm-dialog";
import { useToast } from "@/components/ui/toast";
import { examDaysRemaining, type ExamCountdown } from "@/lib/selectors";
import type { ExamProfile } from "@/lib/types";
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
        description="This removes the exam name, date and countdown from your workspace. Your study sessions are not changed."
        confirmLabel="Remove exam"
        onConfirm={remove}
      />
    </>
  );

  if (!profile.enabled) {
    return (
      <SectionCard
        title="Exam"
        headline="No exam is set. This is optional."
        footer={
          <Button ref={mainButtonRef} variant="secondary" size="sm" onClick={() => setDialogOpen(true)}>
            Add an exam date
          </Button>
        }
      >
        {dialogs}
      </SectionCard>
    );
  }

  const countdown = examDaysRemaining(profile.examDate, today);
  return (
    <SectionCard
      title="Exam"
      headline={<span className="break-words">{profile.examName}</span>}
      info="Counts the days from today to the exam date you set. The exam name and date are stored only in this browser."
      infoLabel="How the exam countdown works"
      footer={
        <>
          <Button ref={mainButtonRef} variant="secondary" size="sm" onClick={() => setDialogOpen(true)}>
            Edit exam
          </Button>
          <Button variant="ghost" size="sm" onClick={() => setConfirmOpen(true)}>
            Remove exam
          </Button>
        </>
      }
    >
      <p className="tnum text-3xl font-semibold text-ink">{countdownText(countdown)}</p>
      {profile.examDate ? (
        <p className="mt-1 flex items-center gap-1.5 text-sm text-ink-subtle">
          <CalendarDays aria-hidden className="size-4 shrink-0" strokeWidth={ICON_STROKE} />
          <span>
            <time dateTime={profile.examDate}>{formatDisplayDate(profile.examDate)}</time>
            {countdown.kind === "passed" ? `, ${Math.abs(countdown.days)} ${Math.abs(countdown.days) === 1 ? "day" : "days"} ago` : null}
          </span>
        </p>
      ) : (
        <p className="mt-1 text-sm text-ink-subtle">Add a date to see the countdown.</p>
      )}
      {dialogs}
    </SectionCard>
  );
}