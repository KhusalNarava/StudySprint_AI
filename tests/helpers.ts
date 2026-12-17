import { makeSubjectKey } from "../lib/schemas";
import type { StorageLike } from "../lib/storage";
import type { StudySession } from "../lib/types";

let counter = 0;

// A valid session with sensible defaults. Override any field.
export function makeSession(overrides: Partial<StudySession> = {}): StudySession {
  counter += 1;
  const subject = overrides.subject ?? "Subject A";
  return {
    id: `s${counter}`,
    date: "2026-12-10",
    subject,
    subjectKey: makeSubjectKey(subject),
    topic: "",
    minutes: 30,
    selfReportedConfidence: 3,
    createdAt: 1_000 + counter,
    updatedAt: 1_000 + counter,
    ...overrides,
  };
}

export interface MemoryStorage extends StorageLike {
  data: Map<string, string>;
}

export function makeMemoryStorage(initial: Record<string, string> = {}): MemoryStorage {
  const data = new Map<string, string>(Object.entries(initial));
  return {
    data,
    getItem: (key) => data.get(key) ?? null,
    setItem: (key, value) => {
      data.set(key, value);
    },
    removeItem: (key) => {
      data.delete(key);
    },
  };
}

// Recursively freezes a value so any in-place mutation throws in strict mode.
export function deepFreeze<T>(value: T): T {
  if (typeof value === "object" && value !== null && !Object.isFrozen(value)) {
    Object.freeze(value);
    for (const child of Object.values(value)) deepFreeze(child);
  }
  return value;
}
