"use client";

import { EntryDialogProvider, useEntryDialog } from "@/components/entry/entry-dialog";
import { AppShell } from "@/components/shell/app-shell";
import { ToastProvider } from "@/components/ui/toast";
import { StudyProvider, type Clock } from "./study-provider";

function ShellWithEntryForm() {
  const { openNew } = useEntryDialog();
  // openNew takes optional starting values, so it is not passed straight to a click handler.
  return <AppShell onAddEntry={() => openNew()} />;
}

/** The client root: messages, saved data, the entry form, then the app shell. */
export function StudyApp({ now }: { now?: Clock }) {
  return (
    <ToastProvider>
      <StudyProvider now={now}>
        <EntryDialogProvider>
          <ShellWithEntryForm />
        </EntryDialogProvider>
      </StudyProvider>
    </ToastProvider>
  );
}
