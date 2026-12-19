"use client";

import { BarChart3, CalendarPlus, Inbox, Plus } from "lucide-react";
import { useState } from "react";
import { Badge } from "@/components/ui/badge";
import { Button, IconButton } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Checkbox } from "@/components/ui/checkbox";
import { ConfirmDialog } from "@/components/ui/confirm-dialog";
import { Field } from "@/components/ui/field";
import { TextInput } from "@/components/ui/input";
import { ProgressBar } from "@/components/ui/progress-bar";
import { SegmentedControl } from "@/components/ui/segmented-control";
import { SegmentedRating } from "@/components/ui/segmented-rating";
import { Select } from "@/components/ui/select";
import { Skeleton } from "@/components/ui/skeleton";
import { ToastProvider, useToast } from "@/components/ui/toast";
import { ChartFrame } from "./chart-frame";
import { EmptyState } from "./empty-state";
import { ICON_STROKE } from "./icons";
import { AnimatedRing, CountUp, DrawCheck, GrowBar, MotionProvider, Stagger } from "./motion";
import { PageHeader } from "./page-header";
import { NEW_SESSION_LABEL } from "@/lib/labels";
import { SectionCard } from "./section-card";
import { subjectColor, subjectColorMap } from "./subject-color";

const SUBJECTS = ["Mathematics", "Physics", "Chemistry", "Biology", "History", "English", "Art", "Economics"];
const SUBJECT_COLORS = subjectColorMap(SUBJECTS);

function Inner() {
  const { toast } = useToast();
  const [chart, setChart] = useState<"bars" | "donut" | "trend">("bars");
  const [range, setRange] = useState<"7" | "14" | "30" | "90">("30");
  const [done, setDone] = useState(true);
  const [rating, setRating] = useState<number | null>(4);
  const [confirm, setConfirm] = useState(false);
  const [subject, setSubject] = useState("physics");

  return (
    <main className="top-light relative mx-auto w-full max-w-content px-4 pb-16 pt-10 sm:px-6 lg:px-10">
      <PageHeader
        title="Design system"
        purpose="Every shared part of StudySprint in one place, in both themes."
        action={
          <Button onClick={() => toast({ title: "Session logged", description: "Physics, 45 min", tone: "success", action: { label: "Undo", onAction: () => undefined } })}>
            <Plus aria-hidden className="size-4" strokeWidth={ICON_STROKE} />
            Show a toast
          </Button>
        }
      />
      <Stagger className="grid gap-section lg:grid-cols-2">
        <SectionCard
          title="Today"
          headline="0 of 1 subject today. One session completes the goal."
          info="Counts subjects with a session dated today. Backdated sessions do not count."
          footer={<Button variant="ghost" size="sm">{NEW_SESSION_LABEL}</Button>}
        >
          <div className="flex items-center gap-5">
            <AnimatedRing progress={0.62} size={5}>
              <span className="num text-lg font-semibold text-ink">62%</span>
            </AnimatedRing>
            <div>
              <p className="hero-number num text-3xl font-semibold">
                <CountUp value={318} format={(n) => `${Math.floor(n / 60)} h ${Math.round(n % 60)} min`} />
              </p>
              <p className="text-sm text-ink-subtle">of 10 h this week</p>
            </div>
            <span className="ml-auto text-success">
              <DrawCheck className="size-8" />
            </span>
          </div>
        </SectionCard>

        <SectionCard
          title="Study time per subject"
          headline="Physics took the most time this week."
          info="Minutes logged per subject in the selected window."
          controls={
            <SegmentedControl
              aria-label="Chart type"
              size="sm"
              value={chart}
              onValueChange={setChart}
              options={[
                { value: "bars", label: "Bars" },
                { value: "donut", label: "Donut" },
                { value: "trend", label: "Daily" },
              ]}
            />
          }
          lift={false}
        >
          <ChartFrame legend={SUBJECTS.slice(0, 4).map((label) => ({ label, color: subjectColor(label, SUBJECT_COLORS) }))}>
            <div className="flex flex-col gap-3">
              {SUBJECTS.slice(0, 4).map((name, i) => (
                <div key={name} className="flex items-center gap-3 text-sm">
                  <span className="w-28 shrink-0 text-ink-muted">{name}</span>
                  <GrowBar value={[0.9, 0.62, 0.4, 0.22][i]} tone="subject" color={subjectColor(name, SUBJECT_COLORS)} index={i} className="h-2" />
                </div>
              ))}
            </div>
          </ChartFrame>
        </SectionCard>

        <SectionCard title="Controls" headline="Rest, hover, pressed, focus and disabled.">
          <div className="flex flex-col gap-5">
            <div className="flex flex-wrap gap-2">
              <Button>Primary</Button>
              <Button variant="secondary">Secondary</Button>
              <Button variant="ghost">Ghost</Button>
              <Button variant="danger" onClick={() => setConfirm(true)}>Delete</Button>
              <Button disabled>Disabled</Button>
              <IconButton aria-label="Add to calendar" icon={<CalendarPlus aria-hidden className="size-4" strokeWidth={ICON_STROKE} />} variant="secondary" />
            </div>
            <SegmentedControl
              aria-label="Window"
              value={range}
              onValueChange={setRange}
              options={[
                { value: "7", label: "7D" },
                { value: "14", label: "14D" },
                { value: "30", label: "30D" },
                { value: "90", label: "90D" },
              ]}
            />
            <Field label="Topic" hint="Optional. A chapter or exercise set.">
              <TextInput placeholder="Kinematics" />
            </Field>
            <Field label="Minutes studied" requirement="required" error="Enter whole minutes from 1 to 1440.">
              <TextInput defaultValue="abc" />
            </Field>
            <Field label="Subject">
              <Select
                value={subject}
                onValueChange={setSubject}
                options={SUBJECTS.map((s) => ({ value: s.toLowerCase(), label: s }))}
              />
            </Field>
            <SegmentedRating value={rating} onValueChange={setRating} />
            <Checkbox label="Chapter done" checked={done} onChange={(e) => setDone(e.target.checked)} />
          </div>
        </SectionCard>

        <div className="flex flex-col gap-section">
          <Card>
            <h2 className="text-base font-semibold text-ink">Badges and progress</h2>
            <div className="mt-4 flex flex-wrap gap-2">
              {SUBJECTS.map((s) => (
                <Badge key={s}>
                  <span aria-hidden className="size-2 rounded-full" style={{ backgroundColor: subjectColor(s, SUBJECT_COLORS) }} />
                  {s}
                </Badge>
              ))}
              <Badge variant="success">Goal met</Badge>
              <Badge variant="warning">4 days ago</Badge>
              <Badge variant="danger">Overdue</Badge>
              <Badge variant="sample">Sample</Badge>
            </div>
            <div className="mt-5 flex flex-col gap-4">
              <ProgressBar label="Weekly goal" value={308} max={600} valueText="5 h 8 min of 10 h" />
              <ProgressBar label="Syllabus" value={64} tone="success" valueText="64%" />
            </div>
          </Card>
          <Card>
            <EmptyState
              icon={Inbox}
              title="No sessions yet"
              description="Log your first study session to see your week here."
              action={<Button>{NEW_SESSION_LABEL}</Button>}
            />
          </Card>
          <Card lift={false}>
            <div role="status" className="flex flex-col gap-3">
              <span className="sr-only">Loading charts</span>
              <Skeleton className="h-5 w-1/2" />
              <Skeleton className="h-24" />
            </div>
          </Card>
          <Card tone="raised">
            <EmptyState
              icon={BarChart3}
              headingLevel={3}
              title="Not enough data yet"
              description="Analytics needs at least two sessions for a subject."
            />
          </Card>
        </div>
      </Stagger>
      <ConfirmDialog
        open={confirm}
        onOpenChange={setConfirm}
        title="Delete this session?"
        description="This deletes the Physics session of 18 Dec from this browser."
        confirmLabel="Delete session"
        onConfirm={() => undefined}
      />
    </main>
  );
}

/** A specimen of the design system for review and screenshots (route /design, not linked, noindex). */
export function Specimen() {
  return (
    <MotionProvider>
      <ToastProvider>
        <Inner />
      </ToastProvider>
    </MotionProvider>
  );
}
