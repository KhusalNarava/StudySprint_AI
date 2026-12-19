"use client";

import { useEffect } from "react";

/**
 * The fixed background layer (two soft radials and faint noise, styles in the `atmosphere` utility)
 * and the one pointer handler behind the card spotlight. The handler sets --spot-x / --spot-y on the
 * `.card-surface` under a fine pointer, at most once per frame. Touch screens never run it, and neither
 * does a student who asked for reduced motion: the listener is removed while that setting is on and
 * comes back if the setting is turned off.
 */
export function Atmosphere() {
  useEffect(() => {
    if (!window.matchMedia?.("(hover: hover) and (pointer: fine)").matches) return;
    const reduce = window.matchMedia("(prefers-reduced-motion: reduce)");
    let frame = 0;
    let last: PointerEvent | null = null;
    const paint = () => {
      frame = 0;
      const event = last;
      if (!event || !(event.target instanceof Element)) return;
      const card = event.target.closest<HTMLElement>(".card-surface");
      if (!card) return;
      const box = card.getBoundingClientRect();
      card.style.setProperty("--spot-x", `${event.clientX - box.left}px`);
      card.style.setProperty("--spot-y", `${event.clientY - box.top}px`);
    };
    const onMove = (event: PointerEvent) => {
      last = event;
      if (!frame) frame = requestAnimationFrame(paint);
    };
    const detach = () => {
      document.removeEventListener("pointermove", onMove);
      if (frame) cancelAnimationFrame(frame);
      frame = 0;
    };
    const sync = () => {
      detach();
      if (!reduce?.matches) document.addEventListener("pointermove", onMove, { passive: true });
    };
    sync();
    reduce?.addEventListener?.("change", sync);
    return () => {
      reduce?.removeEventListener?.("change", sync);
      detach();
    };
  }, []);

  return <div aria-hidden className="atmosphere" />;
}