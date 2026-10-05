"use client";
import { createContext, useCallback, useContext, useState } from "react";
import { AnimatePresence, motion } from "framer-motion";
import { CheckCircle2, Info, X, AlertCircle } from "lucide-react";
import { cn, uid } from "@/lib/utils";

type ToastKind = "success" | "info" | "error";
interface Toast { id: string; title: string; body?: string; kind: ToastKind }

const ToastCtx = createContext<{ toast: (t: Omit<Toast, "id" | "kind"> & { kind?: ToastKind }) => void } | null>(null);

export function ToastProvider({ children }: { children: React.ReactNode }) {
  const [toasts, setToasts] = useState<Toast[]>([]);
  const dismiss = (id: string) => setToasts((t) => t.filter((x) => x.id !== id));
  const toast = useCallback((t: Omit<Toast, "id" | "kind"> & { kind?: ToastKind }) => {
    const id = uid("tst");
    setToasts((all) => [...all.slice(-3), { ...t, id, kind: t.kind ?? "success" }]);
    window.setTimeout(() => dismiss(id), 4200);
  }, []);

  const Icon = { success: CheckCircle2, info: Info, error: AlertCircle };

  return (
    <ToastCtx.Provider value={{ toast }}>
      {children}
      <div aria-live="polite" className="pointer-events-none fixed inset-x-0 bottom-20 z-[80] flex flex-col items-center gap-2 px-4 md:bottom-6 md:items-end md:pr-6">
        <AnimatePresence initial={false}>
          {toasts.map((t) => {
            const I = Icon[t.kind];
            return (
              <motion.div
                key={t.id}
                layout
                initial={{ opacity: 0, y: 16, scale: 0.98 }}
                animate={{ opacity: 1, y: 0, scale: 1 }}
                exit={{ opacity: 0, y: 8, scale: 0.98 }}
                transition={{ type: "spring", stiffness: 420, damping: 32 }}
                className="pointer-events-auto flex w-full max-w-sm items-start gap-3 rounded-2xl border border-border bg-surface p-4 shadow-lift"
              >
                <I className={cn("mt-0.5 h-5 w-5 shrink-0", t.kind === "error" ? "text-muted" : "text-primary")} />
                <div className="min-w-0 flex-1">
                  <p className="text-sm font-semibold">{t.title}</p>
                  {t.body && <p className="mt-0.5 text-sm text-muted">{t.body}</p>}
                </div>
                <button onClick={() => dismiss(t.id)} className="rounded-md p-1 text-muted hover:text-fg" aria-label="Dismiss">
                  <X className="h-4 w-4" />
                </button>
              </motion.div>
            );
          })}
        </AnimatePresence>
      </div>
    </ToastCtx.Provider>
  );
}

export function useToast() {
  const ctx = useContext(ToastCtx);
  if (!ctx) throw new Error("useToast must be used inside ToastProvider");
  return ctx.toast;
}
