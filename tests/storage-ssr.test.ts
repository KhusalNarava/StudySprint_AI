// @vitest-environment node
import { describe, expect, it } from "vitest";
import { clearState, createInitialState, getBrowserStorage, loadState, saveState } from "../lib/storage";

describe("storage without a window (server render)", () => {
  it("has no browser storage and never throws", () => {
    expect(typeof window).toBe("undefined");
    expect(getBrowserStorage()).toBeNull();
    const loaded = loadState();
    expect(loaded.source).toBe("empty");
    expect(loaded.state).toEqual(createInitialState());
    expect(saveState(createInitialState())).toEqual({ ok: false, reason: "unavailable" });
    expect(clearState()).toEqual({ ok: false, reason: "unavailable" });
  });
});
