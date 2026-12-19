// S1 security probes: hostile subject, topic and exam text are saved and then shown in every
// view. They must appear as TEXT only: no element is created from them, no attribute is injected,
// and every link built from them stays a percent-encoded in-page hash.

import { act, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { StudyApp } from "@/components/providers/study-app";
import { addLocalDays } from "@/lib/date";
import { STORAGE_KEY, createInitialState } from "@/lib/storage";
import { normaliseSubjectDisplay } from "@/lib/subject-color";
import { TIMER_STORAGE_KEY } from "@/lib/timer";
import type { Confidence, StudySession, StudySprintState } from "@/lib/types";
import { makeSession } from "../helpers";
import "../components/_cleanup";
import { TODAY, fixedNow } from "../components/provider-test-utils";

const IMG = "<img src=x onerror=alert(1)>";
const SCRIPT = '"><script>alert(1)</script>';
const JS_URL = "javascript:alert(1)";
// Direction-override and control characters are not kept in stored data (S1-05, see tests/fix-round-1.test.ts).
const EMOJI = "📚 Maths 🧪";
const PROTO = "__proto__";
const CTOR = "constructor";
const LONG = "W".repeat(60);
const SUBJECTS = [IMG, SCRIPT, JS_URL, EMOJI, PROTO, CTOR, LONG];
const TOPIC = "<svg onload=alert(1)>";
const EXAM = "<img src=y onerror=alert(2)>";

// Links the app may build: a view hash, optionally with a percent-encoded subject.
const SAFE_HREF = /^#[a-z-]+(\?subject=[A-Za-z0-9\-_.!~*'()%]*)?$/;

function at(subject: string, daysAgo: number, minutes: number, confidence: Confidence): StudySession {
  return makeSession({ subject, topic: TOPIC, date: addLocalDays(TODAY, -daysAgo), minutes, selfReportedConfidence: confidence });
}

function hostileSessions(): StudySession[] {
  const list: StudySession[] = [];
  SUBJECTS.forEach((subject, i) => {
    // The first subject is the weakest (confidence 1); some subjects are neglected (8 days ago).
    const confidence = (i === 0 ? 1 : ((i % 4) + 2)) as Confidence;
    list.push(at(subject, i % 2 === 0 ? 1 : 8, 30 + i * 5, confidence));
    list.push(at(subject, i % 2 === 0 ? 3 : 10, 20, confidence));
  });
  list.push(makeSession({ subject: IMG, topic: "", date: TODAY, minutes: 15, selfReportedConfidence: 1 }));
  return list;
}

function seedHostile(): void {
  const base = createInitialState();
  const state: StudySprintState = {
    ...base,
    sessions: hostileSessions(),
    examProfile: {
      ...base.examProfile,
      enabled: true,
      examName: EXAM,
      examDate: addLocalDays(TODAY, 12),
      targetOutcome: SCRIPT,
    },
    focusTimer: { presetMinutes: 25, selectedSubject: IMG, selectedTopic: SCRIPT },
  };
  window.localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
}

function assertInert(): void {
  expect(document.querySelectorAll("img, script, iframe, object, embed, base, meta, link").length).toBe(0);
  for (const element of Array.from(document.querySelectorAll("*"))) {
    for (const name of element.getAttributeNames()) {
      expect(name.startsWith("on"), `${element.tagName} has ${name}`).toBe(false);
      const value = element.getAttribute(name) ?? "";
      if (name === "href" || name === "src" || name === "action" || name === "formaction" || name === "xlink:href") {
        expect(value, `${element.tagName} ${name}`).toMatch(SAFE_HREF);
      }
    }
  }
  expect(document.querySelectorAll("svg [onload], [onerror]").length).toBe(0);
}

async function renderAt(hash: string, heading: string) {
  window.location.hash = hash;
  const view = render(<StudyApp now={fixedNow} />);
  await screen.findByRole("heading", { level: 1, name: heading });
  await waitFor(() => expect(screen.queryByText(/^Loading your/)).not.toBeInTheDocument());
  return view;
}

// A hostile onerror or script must never run. If one did, it would call alert.
const alertSpy = vi.spyOn(window, "alert").mockImplementation(() => undefined);

beforeEach(() => {
  alertSpy.mockClear();
  window.localStorage.clear();
  window.sessionStorage.clear();
  window.location.hash = "";
  seedHostile();
});

describe("hostile text is shown as text only", () => {
  it("workspace: alerts, subject chart and table, weakest subject, exam card", async () => {
    await renderAt("#workspace", "Study workspace");
    const text = document.body.textContent ?? "";
    // Subjects are shown in Title Case (letter case only); the text is otherwise unchanged and is never HTML.
    expect(text).toContain(normaliseSubjectDisplay(IMG));
    expect(text).toContain(EXAM);
    assertInert();
  });

  it("history: rows, deep link with a script subject, delete toast", async () => {
    await renderAt(`#history?subject=${encodeURIComponent(IMG)}`, "History");
    await screen.findByText(/^Showing \d+ of \d+ sessions?/);
    // History shows the subject as Title Case with unsafe characters stripped (normaliseSubjectDisplay),
    // so "<img src=x onerror=alert(1)>" appears as the text "<img Src=x Onerror=alert(1)>". It must be
    // text only: the raw hostile string is gone, and the shown text is a leaf node with no child element.
    const shown = normaliseSubjectDisplay(IMG);
    expect(shown).not.toBe(IMG);
    expect(document.body.textContent).toContain(shown);
    expect(document.body.textContent).toContain(TOPIC);
    const cells = screen.getAllByText(shown);
    expect(cells.length).toBeGreaterThan(0);
    for (const cell of cells) expect(cell.childElementCount).toBe(0);
    expect(alertSpy).not.toHaveBeenCalled();
    assertInert();

    const remove = screen.getAllByRole("button", { name: /^Delete session:/ })[0];
    fireEvent.click(remove);
    await screen.findByText(/^Deleted: /);
    expect(alertSpy).not.toHaveBeenCalled();
    assertInert();
  });

  it("history: raw and broken hashes never break the filter", async () => {
    await renderAt("#history?subject=<script>alert(1)</script>", "History");
    await screen.findByText(/^Showing \d+ of \d+ sessions?/);
    for (const hash of ["#history?subject=%E0%A4%A", "#history?subject=a&subject=b", `#history?subject=${"z".repeat(50_000)}`, "#history?subject=__proto__"]) {
      await act(async () => {
        window.location.hash = hash;
        await new Promise((resolve) => setTimeout(resolve, 0));
      });
      expect(screen.getByRole("heading", { level: 1, name: "History" })).toBeInTheDocument();
    }
    assertInert();
  });

  it("analytics: matrix table, freshness, insights and their links", async () => {
    await renderAt("#analytics", "Analytics");
    const text = document.body.textContent ?? "";
    for (const subject of [IMG, SCRIPT, JS_URL, EMOJI]) expect(text).toContain(normaliseSubjectDisplay(subject));
    const links = Array.from(document.querySelectorAll("a[href]")).map((a) => a.getAttribute("href") ?? "");
    expect(links.some((href) => href.startsWith("#history?subject="))).toBe(true);
    for (const href of links) {
      expect(href).toMatch(SAFE_HREF);
      expect(href.toLowerCase()).not.toContain("javascript:");
    }
    assertInert();
  });

  it("timer: subject field and datalist hold the raw text as values; a hostile stored timer is ignored", async () => {
    window.sessionStorage.setItem(TIMER_STORAGE_KEY, '{"__proto__":{"polluted":1},"phase":"running","targetMs":-1}');
    await renderAt("#timer", "Focus timer");
    await screen.findByRole("button", { name: "Start" });
    const field = screen.getByRole("combobox", { name: /^Subject/ }) as HTMLInputElement;
    expect(field.value).toBe(IMG);
    const options = Array.from(document.querySelectorAll("datalist option")).map((option) => option.getAttribute("value"));
    expect(options).toContain(normaliseSubjectDisplay(IMG));
    expect(options).toContain(normaliseSubjectDisplay(SCRIPT));
    assertInert();
    expect(({} as Record<string, unknown>).polluted).toBeUndefined();
  });

  it("entry form: a hostile subject typed by the student is saved and toasted as text", async () => {
    const user = userEvent.setup();
    await renderAt("#workspace", "Study workspace");
    await user.click(screen.getAllByRole("button", { name: "New session" })[0]);
    const form = within(screen.getByRole("dialog"));
    fireEvent.change(form.getByLabelText(/^Subject/), { target: { value: "<b onmouseover=alert(3)>x</b>" } });
    fireEvent.change(form.getByLabelText(/^Minutes studied/), { target: { value: "30" } });
    await user.click(form.getByRole("radio", { name: "3" }));
    assertInert();
    await user.click(form.getByRole("button", { name: "Save session" }));
    await waitFor(() => expect(screen.queryByRole("dialog")).not.toBeInTheDocument());
    await screen.findByText("Session logged");
    expect(document.querySelector("b")).toBeNull();
    assertInert();
  });
});
