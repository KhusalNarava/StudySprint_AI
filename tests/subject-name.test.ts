import { describe, expect, it } from "vitest";
import { groupBySubject } from "../lib/selectors";
import { titleCaseSubject } from "../lib/subject-name";
import { makeSession } from "./helpers";

describe("subject grouping and Title Case", () => {
  it("groups science and Science as one subject shown as Science", () => {
    const sessions = [
      makeSession({ id: "a", subject: "science", subjectKey: "science", createdAt: 1 }),
      makeSession({ id: "b", subject: "  SCIENCE ", subjectKey: "science", createdAt: 2 }),
    ];
    const groups = groupBySubject(sessions);
    expect(groups).toHaveLength(1);
    expect(groups[0].subject).toBe("Science");
    expect(titleCaseSubject("  data   science ")).toBe("Data Science");
  });
});