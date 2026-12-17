"use client";

import { useCallback, useSyncExternalStore } from "react";

/**
 * True when the screen is at least `px` wide. Without matchMedia (very old browsers, some
 * test setups) it is true, so the wide layout is used. Safe for hydration because the
 * analytics view only renders this after saved data has loaded.
 */
export function useMinWidth(px: number): boolean {
  const query = `(min-width: ${px}px)`;
  const subscribe = useCallback(
    (onChange: () => void) => {
      if (typeof window.matchMedia !== "function") return () => {};
      const list = window.matchMedia(query);
      list.addEventListener("change", onChange);
      return () => list.removeEventListener("change", onChange);
    },
    [query],
  );
  return useSyncExternalStore(
    subscribe,
    () => typeof window.matchMedia !== "function" || window.matchMedia(query).matches,
    () => true,
  );
}
