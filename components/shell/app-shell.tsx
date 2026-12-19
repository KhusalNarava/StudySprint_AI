"use client";

import { motion } from "framer-motion";
import { Plus, Volume2, VolumeX } from "lucide-react";
import { NEW_SESSION_LABEL } from "@/lib/labels";
import { useCallback, useEffect, useRef, useSyncExternalStore } from "react";
import { Button, IconButton } from "@/components/ui/button";
import { cn } from "@/components/ui/cn";
import { ICON_STROKE, ICON_STROKE_ACTIVE } from "@/components/system/icons";
import { MotionProvider, PageTransition } from "@/components/system/motion";
import { SPRING } from "@/components/system/motion-tokens";
import { PageHeader } from "@/components/system/page-header";
import { useSoundEnabled } from "@/components/system/sound-pref";
import { resolveViewId, views, type ViewId } from "./views";

const MAIN_ID = "main-content";

const getHash = () => window.location.hash;
// The server cannot see the hash, so it renders the default view; the client then syncs.
const getServerHash = () => "";

export interface AppShellProps {
  /**
   * Opens the study-entry form. The header button is rendered only when this is provided,
   * so no dead button exists before the form does.
   */
  onAddEntry?: () => void;
}

/** The speaker toggle. Its state lives in its own key (studysprint_sound_v1); the sound engine reads it. */
function SoundToggle() {
  const [enabled, setEnabled] = useSoundEnabled();
  return (
    <IconButton
      aria-label="Sound effects"
      aria-pressed={enabled}
      title={enabled ? "Sound effects on" : "Sound effects off"}
      onClick={() => setEnabled(!enabled)}
      icon={
        enabled ? (
          <Volume2 aria-hidden className="size-4.5" strokeWidth={ICON_STROKE} />
        ) : (
          <VolumeX aria-hidden className="size-4.5" strokeWidth={ICON_STROKE} />
        )
      }
      className={enabled ? "text-ink-muted" : "text-ink-subtle"}
    />
  );
}

export function AppShell({ onAddEntry }: AppShellProps) {
  // True once the student has changed the view. The first render uses the default view (the server
  // cannot see the hash), so opening "/#history" changes the view once without anyone navigating.
  // That change must not move focus, or the first Tab would skip the skip link. The flag is set
  // inside the subscription, before React is told, so it is already true when the view changes.
  const navigated = useRef(false);
  const subscribeToHash = useCallback((onChange: () => void) => {
    const onHashChange = () => {
      navigated.current = true;
      onChange();
    };
    window.addEventListener("hashchange", onHashChange);
    return () => window.removeEventListener("hashchange", onHashChange);
  }, []);
  const hash = useSyncExternalStore(subscribeToHash, getHash, getServerHash);
  const activeId: ViewId = resolveViewId(hash);
  const active = views.find((view) => view.id === activeId) ?? views[0];
  const ActiveView = active.component;

  const mainRef = useRef<HTMLElement>(null);
  const headingRef = useRef<HTMLHeadingElement>(null);
  const previousId = useRef<ViewId>(activeId);
  // After a navigation, move focus to the new page heading so keyboard and screen reader
  // users land on the new content. Not done for the view the page was opened on.
  useEffect(() => {
    if (previousId.current === activeId) return;
    previousId.current = activeId;
    if (navigated.current) headingRef.current?.focus();
  }, [activeId]);

  return (
    <MotionProvider>
      {/* relative: paints above the fixed atmosphere layer (components/system/atmosphere.tsx). */}
      <div className="relative min-h-dvh">
        <a
          href={`#${MAIN_ID}`}
          onClick={(event) => {
            // A plain #main-content link would replace the view hash, so focus main instead.
            event.preventDefault();
            mainRef.current?.focus();
          }}
          className="sr-only focus:not-sr-only focus:fixed focus:left-3 focus:top-3 focus:z-(--z-skip) focus:rounded-md focus:bg-accent-solid focus:px-4 focus:py-3 focus:text-sm focus:font-semibold focus:text-on-accent focus:shadow-overlay"
        >
          Skip to main content
        </a>

        <header className="sticky top-0 z-(--z-header) border-b border-line bg-canvas">
          <div className="mx-auto flex h-14 max-w-screen-2xl flex-nowrap items-center justify-between gap-x-3 px-4 lg:px-6">
            <p className="flex min-w-0 items-center gap-2.5 text-sm font-semibold tracking-tight text-ink">
              <span
                aria-hidden
                className="inline-flex size-8 shrink-0 items-center justify-center rounded-md border border-line-hover bg-accent-solid text-on-accent shadow-card"
              >
                <svg viewBox="0 0 24 24" className="size-5" fill="none" stroke="currentColor" strokeWidth={2.4} strokeLinecap="round" strokeLinejoin="round"><path d="M5 15l4.5-5 3.5 3L19 6" /><path d="M14.5 6H19v4.5" /></svg>
              </span>
              <span className="truncate">StudySprint <span className="font-normal text-ink-muted">AI</span></span>
            </p>
            <div className="flex items-center gap-1.5 sm:gap-2">
              <SoundToggle />
              {onAddEntry ? (
                <Button onClick={onAddEntry} aria-label={NEW_SESSION_LABEL}>
                  <Plus aria-hidden className="size-4" strokeWidth={ICON_STROKE_ACTIVE} />
                  <span aria-hidden className="hidden sm:inline">{NEW_SESSION_LABEL}</span>
                </Button>
              ) : null}
            </div>
          </div>
        </header>

        <div className="mx-auto flex max-w-screen-2xl lg:items-start">
          <nav
            aria-label="Main"
            className={cn(
              // Phone: tab bar fixed to the bottom edge.
              "fixed inset-x-0 bottom-0 z-(--z-nav) border-t border-line bg-surface pb-[env(safe-area-inset-bottom)]",
              // Desktop: rail beside the content.
              "lg:sticky lg:inset-x-auto lg:bottom-auto lg:top-14 lg:h-[calc(100dvh-3.5rem)] lg:w-60 lg:shrink-0 lg:self-start lg:border-r lg:border-t-0 lg:bg-transparent lg:px-3 lg:py-6",
            )}
          >
            <ul className="flex lg:flex-col lg:gap-1">
              {views.map((view) => {
                const isActive = view.id === activeId;
                const Icon = view.icon;
                return (
                  <li key={view.id} className="min-w-min flex-1 lg:min-w-0 lg:flex-none">
                    <a
                      href={`#${view.id}`}
                      aria-current={isActive ? "page" : undefined}
                      className={cn(
                        "group relative flex min-h-14 flex-col items-center justify-center gap-0.5 px-1 pb-1.5 pt-1 text-center text-xs font-medium",
                        "transition-transform duration-fast ease-out active:scale-97",
                        "lg:min-h-10 lg:flex-row lg:justify-start lg:gap-2.5 lg:rounded-md lg:px-3 lg:text-left lg:text-sm",
                        isActive ? "font-semibold text-ink" : "text-ink-subtle hover:text-ink lg:hover:bg-surface-2",
                      )}
                    >
                      {/* Desktop: the active pill slides between items (shared layout, spring). */}
                      {isActive ? (
                        <motion.span
                          aria-hidden
                          layoutId="nav-pill-desktop"
                          transition={SPRING}
                          className="absolute inset-0 hidden rounded-md border border-line-hover bg-surface-3 shadow-card lg:block"
                        />
                      ) : null}
                      <span className="relative flex h-8 w-14 items-center justify-center max-[22.5rem]:w-12 lg:size-auto">
                        {/* Phone: a soft cobalt pill behind the icon slides between tabs. */}
                        {isActive ? (
                          <motion.span
                            aria-hidden
                            layoutId="nav-pill-phone"
                            transition={SPRING}
                            className="absolute inset-0 rounded-full bg-accent-soft lg:hidden"
                          />
                        ) : null}
                        <Icon
                          aria-hidden
                          className={cn(
                            "relative size-5 shrink-0 lg:size-4.5",
                            isActive ? "text-accent" : "text-ink-subtle group-hover:text-ink-muted",
                          )}
                          strokeWidth={isActive ? ICON_STROKE_ACTIVE : ICON_STROKE}
                        />
                      </span>
                      <span className="relative min-w-0 whitespace-nowrap leading-tight max-[22.5rem]:whitespace-normal">{view.label}</span>
                    </a>
                  </li>
                );
              })}
            </ul>
          </nav>

          <main
            id={MAIN_ID}
            ref={mainRef}
            tabIndex={-1}
            className="top-light min-w-0 flex-1 px-4 pb-28 pt-6 sm:px-6 lg:px-10 lg:pb-16 lg:pt-10"
          >
            <div className="mx-auto w-full max-w-content">
              <PageHeader title={active.title} purpose={active.purpose} headingRef={headingRef} />
              {/* Keyed on the view so each new view cross-fades in and rises 8 px once. Reduced motion shows it at once. */}
              <PageTransition key={active.id}>
                <ActiveView onAddEntry={onAddEntry} />
              </PageTransition>
            </div>
          </main>
        </div>
      </div>
    </MotionProvider>
  );
}
