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
        className="sr-only focus:not-sr-only focus:fixed focus:left-3 focus:top-3 focus:z-(--z-skip) focus:rounded-md focus:bg-accent-solid focus:px-4 focus:py-3 focus:text-sm focus:font-medium focus:text-on-accent focus:shadow-overlay"
      >
        Skip to main content
      </a>

      <header className="sticky top-0 z-(--z-header) border-b border-line bg-canvas">
        <div className="mx-auto flex h-14 max-w-screen-2xl flex-nowrap items-center justify-between gap-x-4 px-4 lg:px-6">
          <p className="flex min-w-0 items-center gap-2.5 text-sm font-semibold tracking-tight text-ink">
            <span
              aria-hidden
              className="inline-flex size-7 shrink-0 items-center justify-center rounded-md bg-accent-solid text-on-accent shadow-card"
            >
              <GraduationCap className="size-4" strokeWidth={2} />
            </span>
            <span className="truncate">StudySprint AI</span>
          </p>
          {onAddEntry ? (
            <Button onClick={onAddEntry} aria-label="Log a session">
              <Plus aria-hidden className="size-4" strokeWidth={2.25} />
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
            "fixed inset-x-0 bottom-0 z-(--z-nav) border-t border-line bg-surface pb-[env(safe-area-inset-bottom)]",
            // Desktop: rail beside the content.
            "lg:sticky lg:inset-x-auto lg:bottom-auto lg:top-14 lg:h-[calc(100dvh-3.5rem)] lg:w-60 lg:shrink-0 lg:self-start lg:border-r lg:border-t-0 lg:bg-canvas lg:px-3 lg:py-5",
          )}
        >
          <ul className="flex lg:flex-col lg:gap-0.5">
            {views.map((view) => {
              const isActive = view.id === activeId;
              const Icon = view.icon;
              return (
                <li key={view.id} className="min-w-0 flex-1 lg:flex-none">
                  <a
                    href={`#${view.id}`}
                    aria-current={isActive ? "page" : undefined}
                    className={cn(
                      "group relative flex min-h-14 flex-col items-center justify-center gap-1 px-1 py-1.5 text-center text-xs font-medium leading-tight",
                      "transition-[color,background-color] duration-fast ease-out",
                      "lg:min-h-9 lg:flex-row lg:justify-start lg:gap-2.5 lg:rounded-md lg:px-2.5 lg:text-left lg:text-sm",
                      // Phone: a short accent bar on the top edge marks the active tab, on top of colour and weight.
                      "before:absolute before:inset-x-1/4 before:top-0 before:h-0.5 before:rounded-full before:bg-accent-solid before:opacity-0 before:transition-opacity before:duration-base lg:before:hidden",
                      isActive
                        ? "font-semibold text-ink before:opacity-100 lg:bg-surface-3"
                        : "text-ink-subtle hover:text-ink lg:hover:bg-surface-2",
                    )}
                  >
                    <Icon
                      aria-hidden
                      className={cn(
                        "size-5 shrink-0 transition-colors duration-fast lg:size-4",
                        isActive ? "text-accent" : "text-ink-subtle group-hover:text-ink-muted",
                      )}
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
          className="min-w-0 flex-1 px-4 pb-28 pt-6 sm:px-6 lg:px-10 lg:pb-16 lg:pt-8"
        >
          <div className="mx-auto w-full max-w-6xl">
            <h1
              ref={headingRef}
              tabIndex={-1}
              className="mb-6 text-2xl font-semibold text-ink lg:mb-8"
            >
              {active.title}
            </h1>
            {/* Keyed on the view so each new view eases in once. Reduced motion shows it at once. */}
            <div key={active.id} className="animate-rise-in">
              <ActiveView onAddEntry={onAddEntry} />
            </div>
          </div>
        </main>
      </div>
    </div>
  );
}
