"use client";

import { useEffect } from "react";
import { EntryDialogProvider, useEntryDialog } from "@/components/entry/entry-dialog";
import { AppShell } from "@/components/shell/app-shell";
import { ToastProvider, useToast } from "@/components/ui/toast";
import { StudyProvider, useStudy, type Clock } from "./study-provider";

function ShellWithEntryForm() {
  const { openNew } = useEntryDialog();
  // openNew takes optional starting values, so it is not passed straight to a click handler.
  return <AppShell onAddEntry={() => openNew()} />;
}

/** Closes every open message when another tab clears all data, so an old Undo cannot bring entries back. */
function CloseMessagesOnExternalClear() {
  const { externalClearEpoch } = useStudy();
  const { dismissAll } = useToast();
  useEffect(() => {
    if (externalClearEpoch > 0) dismissAll();
  }, [externalClearEpoch, dismissAll]);
  return null;
}

/** The client root: messages, saved data, the entry form, then the app shell. */
export function StudyApp({ now }: { now?: Clock }) {
  return (
    <ToastProvider>
      <StudyProvider now={now}>
        <CloseMessagesOnExternalClear />
        <EntryDialogProvider>
          <ShellWithEntryForm />
        </EntryDialogProvider>
      </StudyProvider>
    </ToastProvider>
  );
}
