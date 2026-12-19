import "@testing-library/jest-dom/vitest";
import { vi } from "vitest";

// jsdom has no canvas, so the real canvas-confetti throws inside its animation frame when a test saves
// a first session of the day. Every component test gets this quiet stand-in; tests/confetti.test.ts
// registers its own mock of the package, which replaces this one.
vi.mock("canvas-confetti", () => ({
  default: { create: () => Object.assign(() => Promise.resolve(null), { reset: () => {} }) },
}));
