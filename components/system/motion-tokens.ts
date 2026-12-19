// Motion tokens for JavaScript animation (framer-motion works in seconds).
// They mirror the CSS tokens in app/globals.css (--duration-fast, --duration-base, --duration-slow,
// --stagger, --ease-out-quint); tests/components/tokens.test.ts fails if the two drift apart.

/** Micro interactions: hover, press, focus, toggles. */
export const DURATION_FAST = 0.15;
/** Small state changes: fades, popovers, dialog enter. */
export const DURATION_BASE = 0.2;
/** Entrances: page load, rows, rings and bars filling. */
export const DURATION_SLOW = 0.4;
/** Delay between items in a staggered entrance. */
export const STAGGER = 0.05;
/** The one easing curve (ease-out-quint). */
export const EASE_OUT: [number, number, number, number] = [0.22, 1, 0.36, 1];
/** The one spring: toasts, the sliding pill and the segmented thumb. */
export const SPRING = { type: "spring", stiffness: 380, damping: 30, mass: 1 } as const;
/** Count-up and chart sweeps: long enough to read as growth, short enough not to wait on. */
export const DURATION_COUNT = 0.8;
