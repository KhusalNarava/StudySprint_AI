// vitest runs without globals here, so Testing Library cannot register its own cleanup.
// Every component test file imports this module to unmount between tests.
import { cleanup } from "@testing-library/react";
import { afterEach } from "vitest";

afterEach(() => {
  cleanup();
});
