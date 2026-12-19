import { render } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { Atmosphere } from "@/components/system/atmosphere";
import "./_cleanup";

type Listener = () => void;

/** A matchMedia stand-in: each query has a state the test can flip, and change listeners are called on a flip. */
function mockMatchMedia(initial: Record<string, boolean>) {
  const state = { ...initial };
  const listeners = new Map<string, Set<Listener>>();
  window.matchMedia = ((query: string) => ({
    get matches() {
      return state[query] ?? false;
    },
    media: query,
    addEventListener: (_type: string, listener: Listener) => {
      if (!listeners.has(query)) listeners.set(query, new Set());
      listeners.get(query)?.add(listener);
    },
    removeEventListener: (_type: string, listener: Listener) => listeners.get(query)?.delete(listener),
  })) as unknown as typeof window.matchMedia;
  return {
    set(query: string, value: boolean) {
      state[query] = value;
      listeners.get(query)?.forEach((listener) => listener());
    },
    listenerCount: (query: string) => listeners.get(query)?.size ?? 0,
  };
}

const FINE = "(hover: hover) and (pointer: fine)";
const REDUCE = "(prefers-reduced-motion: reduce)";

function moveOverCard(): HTMLElement {
  const card = document.createElement("div");
  card.className = "card-surface";
  document.body.append(card);
  card.dispatchEvent(new PointerEvent("pointermove", { bubbles: true, clientX: 12, clientY: 7 }));
  return card;
}

describe("Atmosphere spotlight", () => {
  const original = window.matchMedia;

  beforeEach(() => {
    // Run the frame callback at once so a move paints without waiting.
    vi.stubGlobal("requestAnimationFrame", (callback: FrameRequestCallback) => {
      callback(0);
      return 1;
    });
  });

  afterEach(() => {
    window.matchMedia = original;
    vi.unstubAllGlobals();
    document.body.innerHTML = "";
  });

  it("moves the spotlight under a fine pointer", () => {
    mockMatchMedia({ [FINE]: true, [REDUCE]: false });
    render(<Atmosphere />);
    expect(moveOverCard().style.getPropertyValue("--spot-x")).toBe("12px");
  });

  it("does nothing under reduced motion", () => {
    mockMatchMedia({ [FINE]: true, [REDUCE]: true });
    render(<Atmosphere />);
    const card = moveOverCard();
    expect(card.style.getPropertyValue("--spot-x")).toBe("");
    expect(card.style.getPropertyValue("--spot-y")).toBe("");
  });

  it("follows a change of the setting while the page is open", () => {
    const media = mockMatchMedia({ [FINE]: true, [REDUCE]: false });
    render(<Atmosphere />);
    media.set(REDUCE, true);
    expect(moveOverCard().style.getPropertyValue("--spot-x")).toBe("");
    media.set(REDUCE, false);
    expect(moveOverCard().style.getPropertyValue("--spot-x")).toBe("12px");
  });

  it("never runs on a touch screen, and removes its listener on unmount", () => {
    mockMatchMedia({ [FINE]: false, [REDUCE]: false });
    render(<Atmosphere />);
    expect(moveOverCard().style.getPropertyValue("--spot-x")).toBe("");
    const media = mockMatchMedia({ [FINE]: true, [REDUCE]: false });
    const { unmount } = render(<Atmosphere />);
    expect(media.listenerCount(REDUCE)).toBe(1);
    unmount();
    expect(media.listenerCount(REDUCE)).toBe(0);
  });
});