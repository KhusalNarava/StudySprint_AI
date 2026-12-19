"use client";

import { useLayoutEffect, useRef, useState, type CSSProperties, type ReactNode, type RefObject } from "react";
import { createPortal } from "react-dom";

/** Space kept between a floating panel and the edge of the screen. */
export const VIEWPORT_PADDING_PX = 8;
const GAP_PX = 4;

export interface FloatingPosition {
  left: number;
  top: number;
}

/**
 * Where a panel of `panel` size goes next to `anchor`: below it (or above when there is no room
 * below), lined up with the anchor's start or end edge, then shifted so it stays inside the viewport
 * with VIEWPORT_PADDING_PX on every side.
 */
export function clampToViewport(
  anchor: { left: number; right: number; top: number; bottom: number },
  panel: { width: number; height: number },
  viewport: { width: number; height: number },
  align: "start" | "end" | "center" = "end",
  side: "below" | "above" = "below",
): FloatingPosition {
  const pad = VIEWPORT_PADDING_PX;
  let left =
    align === "start" ? anchor.left : align === "end" ? anchor.right - panel.width : (anchor.left + anchor.right) / 2 - panel.width / 2;
  left = Math.min(left, viewport.width - pad - panel.width);
  left = Math.max(left, pad);
  const below = anchor.bottom + GAP_PX;
  const above = anchor.top - GAP_PX - panel.height;
  const fitsBelow = below + panel.height <= viewport.height - pad;
  const fitsAbove = above >= pad;
  let top = side === "above" ? (fitsAbove || !fitsBelow ? above : below) : fitsBelow || !fitsAbove ? below : above;
  top = Math.max(pad, Math.min(top, viewport.height - pad - panel.height));
  return { left, top };
}

export interface FloatingPanelProps {
  anchorRef: RefObject<HTMLElement | null>;
  align?: "start" | "end" | "center";
  side?: "below" | "above";
  className?: string;
  style?: CSSProperties;
  children: ReactNode;
  id?: string;
  role?: string;
}

/**
 * A panel drawn in document.body with position: fixed, so no card (overflow, isolation, stacking
 * order) can clip it or paint over it, and it never reaches past the viewport. It follows the anchor
 * on scroll and resize.
 */
export function FloatingPanel({ anchorRef, align = "end", side = "below", className, style, children, id, role }: FloatingPanelProps) {
  const panelRef = useRef<HTMLSpanElement>(null);
  const [pos, setPos] = useState<FloatingPosition | null>(null);

  useLayoutEffect(() => {
    const place = () => {
      const anchor = anchorRef.current?.getBoundingClientRect();
      const panel = panelRef.current?.getBoundingClientRect();
      if (!anchor || !panel) return;
      setPos(
        clampToViewport(anchor, { width: panel.width, height: panel.height }, { width: window.innerWidth, height: window.innerHeight }, align, side),
      );
    };
    place();
    window.addEventListener("scroll", place, true);
    window.addEventListener("resize", place);
    return () => {
      window.removeEventListener("scroll", place, true);
      window.removeEventListener("resize", place);
    };
  }, [anchorRef, align, side]);

  if (typeof document === "undefined") return null;
  return createPortal(
    <span
      ref={panelRef}
      id={id}
      role={role}
      className={className}
      style={{ ...style, position: "fixed", left: pos?.left ?? 0, top: pos?.top ?? 0, visibility: pos ? undefined : "hidden" }}
    >
      {children}
    </span>,
    document.body,
  );
}
