"use client";

/*
 * StudySprint motion kit. Rules: docs/DESIGN_SYSTEM.md (Motion) and docs/design-notes.md (motion table).
 *
 * - Entrances (FadeUp, Stagger, PageTransition) are CSS keyframes: they run without JavaScript, never
 *   leave content stuck at opacity 0 and stop under prefers-reduced-motion through the global rule.
 * - Values that change (CountUp, AnimatedRing, GrowBar) and shared-layout pills use framer-motion.
 *   MotionProvider sets reducedMotion="user", so framer skips transform and layout animation when the
 *   student asks for less motion; the hooks below also jump straight to the end value.
 * - Only transform and opacity move. Exception: SVG strokes (ring fill, tick, line draw) animate their
 *   dash, which is paint-only on a small path.
 */

import { MotionConfig, animate, motion, useReducedMotion } from "framer-motion";
import {
  Children,
  isValidElement,
  useEffect,
  useRef,
  type CSSProperties,
  type ReactNode,
} from "react";
import { cn } from "@/components/ui/cn";
import { DURATION_COUNT, DURATION_SLOW, EASE_OUT } from "./motion-tokens";

/** Wrap the app once. framer-motion follows the system "reduce motion" setting. */
export function MotionProvider({ children }: { children: ReactNode }) {
  return (
    <MotionConfig reducedMotion="user" transition={{ duration: DURATION_SLOW, ease: EASE_OUT }}>
      {children}
    </MotionConfig>
  );
}

type Tag = "div" | "section" | "ul" | "ol" | "li" | "span";

export interface FadeUpProps {
  children?: ReactNode;
  /** Position in a staggered group: the delay is index x --stagger (50 ms). */
  index?: number;
  as?: Tag;
  className?: string;
  style?: CSSProperties;
}

/** One element that fades in and rises 8 px on mount. */
export function FadeUp({ children, index = 0, as: As = "div", className, style }: FadeUpProps) {
  return (
    <As
      className={cn("animate-rise-in", className)}
      style={{ ...style, animationDelay: `calc(${index} * var(--stagger))` }}
    >
      {children}
    </As>
  );
}

export interface StaggerProps {
  children?: ReactNode;
  as?: Tag;
  className?: string;
}

/** Wraps each child in a FadeUp with a growing delay (40 to 60 ms steps; the token is 50 ms). */
export function Stagger({ children, as: As = "div", className }: StaggerProps) {
  let index = 0;
  return (
    <As className={className}>
      {Children.map(children, (child) => {
        if (!isValidElement(child)) return child;
        const i = index++;
        return (
          <FadeUp index={i} as={As === "ul" || As === "ol" ? "li" : "div"}>
            {child}
          </FadeUp>
        );
      })}
    </As>
  );
}

/**
 * Route change: the new view cross-fades in and slides up 8 px. Key it on the route.
 * Enter only: an exit would keep two views (and two sets of headings) in the page for a moment.
 */
export function PageTransition({ children, className }: { children?: ReactNode; className?: string }) {
  return <div className={cn("animate-rise-in", className)}>{children}</div>;
}

/** True when the student asked for less motion (framer's own media query hook). */
export function usePrefersReducedMotion(): boolean {
  return useReducedMotion() ?? false;
}

export interface CountUpProps {
  value: number;
  /** Formats each frame. Default: whole number. */
  format?: (value: number) => string;
  /** Count from 0 the first time. Default true. Later changes count from the previous value. */
  fromZero?: boolean;
  className?: string;
}

/**
 * A number that counts to its new value. The final text is in the DOM from the first render,
 * so server HTML, tests and screen readers read the true value; the count runs in place after mount.
 */
export function CountUp({ value, format = (n) => String(Math.round(n)), fromZero = true, className }: CountUpProps) {
  const ref = useRef<HTMLSpanElement>(null);
  const previous = useRef<number | null>(fromZero ? 0 : null);
  const reduced = usePrefersReducedMotion();
  const formatRef = useRef(format);
  useEffect(() => {
    formatRef.current = format;
  });

  useEffect(() => {
    const from = previous.current;
    previous.current = value;
    const node = ref.current;
    if (!node || reduced || from === null || from === value) return;
    const controls = animate(from, value, {
      duration: DURATION_COUNT,
      ease: EASE_OUT,
      onUpdate: (latest) => {
        node.textContent = formatRef.current(latest);
      },
      onComplete: () => {
        node.textContent = formatRef.current(value);
      },
    });
    return () => {
      controls.stop();
      node.textContent = formatRef.current(value);
    };
  }, [value, reduced]);

  return (
    <span ref={ref} className={cn("tnum", className)}>
      {format(value)}
    </span>
  );
}

export interface AnimatedRingProps {
  /** 0 to 1. Clamped. */
  progress: number;
  /** Outer size in rem. Default 4 (64 px). */
  size?: number;
  /** Stroke width in SVG units of a 40-unit box. Default 4. */
  thickness?: number;
  tone?: "accent" | "success";
  className?: string;
  /** Content in the middle, for example a percentage or a check. */
  children?: ReactNode;
}

/** A progress ring that fills (sweeps) to its value. Decorative: give the number in text nearby. */
export function AnimatedRing({ progress, size = 4, thickness = 4, tone = "accent", className, children }: AnimatedRingProps) {
  const p = Number.isFinite(progress) ? Math.min(Math.max(progress, 0), 1) : 0;
  const r = 20 - thickness / 2;
  const reduced = usePrefersReducedMotion();
  return (
    <span
      className={cn("relative inline-flex shrink-0 items-center justify-center", className)}
      style={{ width: `${size}rem`, height: `${size}rem` }}
    >
      <svg aria-hidden viewBox="0 0 40 40" className="absolute inset-0 size-full -rotate-90">
        <circle cx="20" cy="20" r={r} fill="none" strokeWidth={thickness} className="stroke-surface-4" />
        <motion.circle
          cx="20"
          cy="20"
          r={r}
          fill="none"
          strokeWidth={thickness}
          strokeLinecap="round"
          className={tone === "success" ? "stroke-success" : "stroke-accent-solid"}
          // Reduced motion: drawn at its value from the first frame (framer only skips transforms).
          initial={reduced ? false : { pathLength: 0 }}
          animate={{ pathLength: p }}
          transition={{ duration: reduced ? 0 : DURATION_COUNT, ease: EASE_OUT }}
        />
      </svg>
      <span className="relative">{children}</span>
    </span>
  );
}

export interface GrowBarProps {
  /** 0 to 1. Clamped. */
  value: number;
  tone?: "accent" | "success" | "subject";
  /** For tone="subject": a CSS colour token, for example "var(--subject-3)". */
  color?: string;
  className?: string;
  /** Delay steps for a staggered group of bars. */
  index?: number;
}

/** A bar that grows from the left (scaleX) to its value. Put the value in text nearby. */
export function GrowBar({ value, tone = "accent", color, className, index = 0 }: GrowBarProps) {
  const v = Number.isFinite(value) ? Math.min(Math.max(value, 0), 1) : 0;
  return (
    <span aria-hidden className={cn("block h-1.5 w-full overflow-hidden rounded-full bg-surface-4", className)}>
      <span
        className={cn(
          "block h-full origin-left rounded-full motion-safe:animate-grow-x",
          tone === "success" ? "bg-success" : tone === "accent" ? "bg-accent-solid" : null,
        )}
        style={{
          width: `${v * 100}%`,
          backgroundColor: tone === "subject" ? color : undefined,
          animationDelay: `calc(${index} * var(--stagger))`,
        }}
      />
    </span>
  );
}

/** Placeholder block with a soft shimmer. Group them in role="status" with a hidden "Loading ..." text. */
export function ShimmerBlock({ className }: { className?: string }) {
  return <div aria-hidden className={cn("skeleton-shimmer rounded-md", className)} />;
}

/** A check mark that draws itself, for "goal complete" moments. */
export function DrawCheck({ className }: { className?: string }) {
  const reduced = usePrefersReducedMotion();
  return (
    <svg aria-hidden viewBox="0 0 24 24" fill="none" className={cn("size-6", className)}>
      <motion.path
        d="M5 12.5l4.5 4.5L19 7.5"
        stroke="currentColor"
        strokeWidth={2}
        strokeLinecap="round"
        strokeLinejoin="round"
        initial={reduced ? false : { pathLength: 0 }}
        animate={{ pathLength: 1 }}
        transition={{ duration: reduced ? 0 : DURATION_SLOW, ease: EASE_OUT }}
      />
    </svg>
  );
}
