"use client";

import { GraduationCap, Plus } from "lucide-react";
import { useCallback, useEffect, useRef, useSyncExternalStore } from "react";
import { Button } from "@/components/ui/button";
import { cn } from "@/components/ui/cn";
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
    <div className="min-h-dvh">
      <a
        href={`#${MAIN_ID}`}
        onClick={(event) => {
          // A plain #main-content link would replace the view hash, so focus main instead.
          event.preventDefault();
          mainRef.current?.focus();
        }}
        className="sr-only focus:not-sr-only focus:fixed focus:left-3 focus:top-3 focus:z-[80] focus:rounded-md focus:bg-accent focus:px-4 focus:py-3 focus:text-sm focus:font-medium focus:text-on-accent"
      >
        Skip to main content
      </a>

      <header className="sticky top-0 z-20 border-b border-line bg-canvas">
        <div className="mx-auto flex min-h-15 max-w-screen-2xl flex-wrap items-center justify-between gap-x-4 gap-y-2 px-4 py-2 lg:px-6">
          <p className="flex min-w-0 items-center gap-2 font-serif text-lg font-semibold text-ink">
            <GraduationCap
              aria-hidden
              className="size-6 shrink-0 text-accent"
              strokeWidth={1.75}
            />
            <span className="truncate">StudySprint AI</span>
          </p>
          {onAddEntry ? (
            <Button onClick={onAddEntry} aria-label="Log a session">
              <Plus aria-hidden className="size-4" />
              <span aria-hidden className="hidden sm:inline">Log a session</span>
            </Button>
          ) : null}
        </div>
      </header>

      <div className="mx-auto flex max-w-screen-2xl lg:items-start">
        <nav
          aria-label="Main"
          className={cn(
            // Phone: tab bar fixed to the bottom edge.
            "fixed inset-x-0 bottom-0 z-30 border-t border-line bg-surface pb-[env(safe-area-inset-bottom)]",
            // Desktop: rail beside the content.
            "lg:sticky lg:inset-x-auto lg:bottom-auto lg:top-16 lg:w-56 lg:shrink-0 lg:self-start lg:border-t-0 lg:bg-transparent lg:px-3 lg:py-6 lg:pb-6",
          )}
        >
          <ul className="flex lg:flex-col lg:gap-1">
            {views.map((view) => {
              const isActive = view.id === activeId;
              const Icon = view.icon;
              return (
                <li key={view.id} className="min-w-0 flex-1 lg:flex-none">
                  <a
                    href={`#${view.id}`}
                    aria-current={isActive ? "page" : undefined}
                    className={cn(
                      "flex min-h-14 flex-col items-center justify-center gap-0.5 px-1 py-1.5 text-center text-xs font-medium leading-tight transition-colors duration-150",
                      "lg:min-h-11 lg:flex-row lg:justify-start lg:gap-3 lg:rounded-md lg:px-3 lg:text-left lg:text-sm",
                      isActive
                        ? "bg-accent-soft font-semibold text-accent-soft-ink"
                        : "text-ink-muted hover:bg-surface-muted hover:text-ink",
                    )}
                  >
                    <Icon
                      aria-hidden
                      className="size-5 shrink-0"
                      strokeWidth={isActive ? 2.25 : 1.75}
                    />
                    <span className="min-w-0">{view.label}</span>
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
          className="min-w-0 flex-1 px-4 pb-28 pt-6 lg:px-8 lg:pb-12"
        >
          <div className="w-full max-w-5xl">
            <h1
              ref={headingRef}
              tabIndex={-1}
              className="mb-6 font-serif text-2xl font-semibold text-ink"
            >
              {active.title}
            </h1>
            <ActiveView onAddEntry={onAddEntry} />
          </div>
        </main>
      </div>
    </div>
  );
}
