import { makeSubjectKey } from "@/lib/schemas";
import { chapterCounts, chaptersOf, subjectSyllabusPercent } from "@/lib/syllabus";
import { normaliseSubjectDisplay } from "@/lib/subject-color";
import type { Chapter, StudySprintState } from "@/lib/types";

/** One subject of the Syllabus card: its chapters (maybe none) and the numbers shown in its row. */
export interface SubjectRow {
  key: string;
  /** Title Case display name. */
  name: string;
  chapters: readonly Chapter[];
  done: number;
  total: number;
  /** Mean chapter progress, whole percent. 0 with no chapters. */
  percent: number;
}

/** "Mathematics - 3 of 5 done, 64%". */
export function subjectSummary(row: Pick<SubjectRow, "name" | "done" | "total" | "percent">): string {
  return `${row.name} - ${row.done} of ${row.total} done, ${row.percent}%`;
}

/**
 * Every subject that has chapters or sessions, by name. A subject with sessions but no chapters is listed
 * so the student can add its chapters here. The name is the spelling of the subject's first session.
 */
export function buildSubjectRows(state: Pick<StudySprintState, "sessions" | "syllabus">): SubjectRow[] {
  const names = new Map<string, string>();
  for (const session of state.sessions) {
    if (!names.has(session.subjectKey)) names.set(session.subjectKey, session.subject);
  }
  const keys = new Set<string>([...names.keys(), ...Object.keys(state.syllabus ?? {})]);
  const rows: SubjectRow[] = [];
  for (const key of keys) {
    const chapters = chaptersOf(state.syllabus, key);
    const { done, total } = chapterCounts(chapters);
    rows.push({
      key,
      name: normaliseSubjectDisplay(names.get(key) ?? key) || key,
      chapters,
      done,
      total,
      percent: subjectSyllabusPercent(chapters),
    });
  }
  return rows.sort((a, b) => a.name.localeCompare(b.name));
}

/** Whether a subject name belongs to a row key, in any spelling. */
export function sameSubject(name: string | undefined, key: string): boolean {
  return name !== undefined && makeSubjectKey(name) === key;
}
