"use client";

import * as RadixToast from "@radix-ui/react-toast";
import { AlertCircle, CheckCircle2, Info, X } from "lucide-react";
import {
  createContext,
  useCallback,
  useContext,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from "react";
import { Button, IconButton } from "./button";
import { ICON_STROKE } from "@/components/system/icons";
import { cn } from "./cn";

export type ToastTone = "neutral" | "success" | "danger";

export interface ToastAction {
  /** Visible button text, for example "Undo". */
  label: string;
  onAction: () => void;
  /** Longer description for screen readers when the toast is hidden. Defaults to label. */
  altText?: string;
}

export interface ToastOptions {
  title: ReactNode;
  description?: ReactNode;
  tone?: ToastTone;
  /** Milliseconds before the toast closes. The app uses 8000 for delete-with-Undo. */
  duration?: number;
  action?: ToastAction;
}

interface ToastItem extends ToastOptions {
  id: string;
}

interface ToastApi {
  /** Shows a toast and returns its id. */
  toast: (options: ToastOptions) => string;
  dismiss: (id: string) => void;
  /** Closes every open toast. Used when data is cleared, so an old Undo cannot bring it back. */
  dismissAll: () => void;
}

const ToastContext = createContext<ToastApi | null>(null);

export const DEFAULT_TOAST_DURATION_MS = 5000;

const toneIcon = {
  neutral: Info,
  success: CheckCircle2,
  danger: AlertCircle,
} as const;

const toneClass: Record<ToastTone, string> = {
  neutral: "text-info",
  success: "text-success",
  danger: "text-danger",
};

export function useToast(): ToastApi {
  const api = useContext(ToastContext);
  if (!api) throw new Error("useToast must be used inside <ToastProvider>.");
  return api;
}

export function ToastProvider({ children }: { children: ReactNode }) {
  const [items, setItems] = useState<ToastItem[]>([]);
  const counter = useRef(0);

  const dismiss = useCallback((id: string) => {
    setItems((current) => current.filter((item) => item.id !== id));
  }, []);

  const dismissAll = useCallback(() => setItems([]), []);

  const toast = useCallback((options: ToastOptions) => {
    counter.current += 1;
    const id = `toast-${counter.current}`;
    setItems((current) => [...current, { ...options, id }]);
    return id;
  }, []);

  const api = useMemo(() => ({ toast, dismiss, dismissAll }), [toast, dismiss, dismissAll]);

  return (
    <ToastContext.Provider value={api}>
      <RadixToast.Provider
        label="Notifications"
        duration={DEFAULT_TOAST_DURATION_MS}
        swipeDirection="right"
      >
        {children}
        {items.map((item) => {
          const tone = item.tone ?? "neutral";
          const Icon = toneIcon[tone];
          return (
            <RadixToast.Root
              key={item.id}
              duration={item.duration}
              // Errors interrupt; everything else waits for a pause in speech.
              type={tone === "danger" ? "foreground" : "background"}
              onOpenChange={(open) => {
                if (!open) dismiss(item.id);
              }}
              className={cn(
                "flex items-start gap-3 rounded-lg border border-line-hover bg-surface-overlay p-3 pl-3.5 text-ink shadow-overlay",
                "data-[state=open]:animate-toast-in data-[state=closed]:animate-fade-out",
                "data-[swipe=move]:translate-x-(--radix-toast-swipe-move-x)",
                "data-[swipe=cancel]:translate-x-0 data-[swipe=cancel]:transition-[translate] data-[swipe=cancel]:duration-base",
                "data-[swipe=end]:translate-x-(--radix-toast-swipe-end-x)",
              )}
            >
              <Icon
                aria-hidden strokeWidth={ICON_STROKE}
                className={cn("mt-0.5 size-4.5 shrink-0", toneClass[tone])}
              />
              <div className="min-w-0 flex-1 py-px">
                <RadixToast.Title className="text-sm font-medium text-ink">
                  {item.title}
                </RadixToast.Title>
                {item.description ? (
                  <RadixToast.Description className="mt-0.5 text-sm text-ink-subtle">
                    {item.description}
                  </RadixToast.Description>
                ) : null}
              </div>
              {item.action ? (
                <RadixToast.Action
                  asChild
                  altText={item.action.altText ?? item.action.label}
                >
                  <Button
                    variant="secondary"
                    size="sm"
                    onClick={item.action.onAction}
                  >
                    {item.action.label}
                  </Button>
                </RadixToast.Action>
              ) : null}
              <RadixToast.Close asChild>
                <IconButton
                  aria-label="Dismiss notification"
                  icon={<X aria-hidden strokeWidth={ICON_STROKE} className="size-4" />}
                  size="sm"
                />
              </RadixToast.Close>
            </RadixToast.Root>
          );
        })}
        {/* Desktop: a narrow column at the right, under the header, so it stays off the plot.
            Phone: only the newest message shows, above the tab bar, one step under the dialog (--z-overlay)\n            so an open Log dialog is never covered. */}
        <RadixToast.Viewport className="fixed inset-x-4 bottom-(--shell-bottom-inset) z-[calc(var(--z-overlay)-1)] m-0 flex list-none flex-col gap-2 p-0 outline-none max-lg:[&>li:not(:last-child)]:hidden lg:inset-x-auto lg:bottom-auto lg:right-6 lg:top-[calc(3.5rem+0.75rem)] lg:z-(--z-toast) lg:w-80" />
      </RadixToast.Provider>
    </ToastContext.Provider>
  );
}
