"use client";

import {
  AlertTriangle,
  CheckCircle2,
  Info,
  X,
  XCircle,
} from "lucide-react";
import {
  createContext,
  useCallback,
  useContext,
  useMemo,
  useRef,
  useState,
  useSyncExternalStore,
  type CSSProperties,
  type ReactNode,
} from "react";
import { createPortal } from "react-dom";
import { useTranslations } from "next-intl";

type ToastTone = "success" | "error" | "warning" | "info";

type ToastInput = {
  title: string;
  description?: string;
  tone?: ToastTone;
  duration?: number;
};

type ToastItem = ToastInput & { id: number; tone: ToastTone };

type ToastApi = {
  show: (toast: ToastInput) => void;
  success: (title: string, description?: string) => void;
  error: (title: string, description?: string) => void;
  warning: (title: string, description?: string) => void;
  info: (title: string, description?: string) => void;
};

const ToastContext = createContext<ToastApi | null>(null);

const toneIcon = {
  success: CheckCircle2,
  error: XCircle,
  warning: AlertTriangle,
  info: Info,
} as const;

export function ToastProvider({ children }: { children: ReactNode }) {
  const t = useTranslations("Common");
  const [items, setItems] = useState<ToastItem[]>([]);
  const mounted = useSyncExternalStore(
    () => () => undefined,
    () => true,
    () => false,
  );
  const sequence = useRef(0);

  const dismiss = useCallback((id: number) => {
    setItems((current) => current.filter((item) => item.id !== id));
  }, []);

  const show = useCallback((input: ToastInput) => {
    const id = ++sequence.current;
    const tone = input.tone ?? "info";
    const duration = Math.max(1800, Math.min(input.duration ?? 4200, 12_000));
    setItems((current) => [{ ...input, duration, id, tone }, ...current].slice(0, 4));
    window.setTimeout(() => dismiss(id), duration);
  }, [dismiss]);

  const api = useMemo<ToastApi>(() => ({
    show,
    success: (title, description) => show({ title, description, tone: "success" }),
    error: (title, description) => show({ title, description, tone: "error", duration: 6000 }),
    warning: (title, description) => show({ title, description, tone: "warning", duration: 5500 }),
    info: (title, description) => show({ title, description, tone: "info" }),
  }), [show]);

  return (
    <ToastContext.Provider value={api}>
      {children}
      {mounted && createPortal(
        <div className="toast-viewport" aria-live="polite" aria-relevant="additions removals">
          {items.map((item) => {
            const Icon = toneIcon[item.tone];
            return (
              <div
                key={item.id}
                className="platform-toast"
                data-tone={item.tone}
                data-has-description={item.description ? "true" : "false"}
                role={item.tone === "error" ? "alert" : "status"}
                style={{
                  "--toast-duration": `${item.duration ?? 4200}ms`,
                  "--toast-exit-delay": `${Math.max(1600, (item.duration ?? 4200) - 180)}ms`,
                } as CSSProperties}
              >
                <div className="platform-toast-icon"><Icon className="size-5" aria-hidden="true" /></div>
                <div className="min-w-0 flex-1">
                  <p className="platform-toast-title">{item.title}</p>
                  {item.description && <p className="platform-toast-description">{item.description}</p>}
                </div>
                <button type="button" onClick={() => dismiss(item.id)} className="platform-toast-close" aria-label={t("closeNotification")}><X className="size-4" /></button>
                <span className="platform-toast-progress" aria-hidden="true" />
              </div>
            );
          })}
        </div>,
        document.body,
      )}
    </ToastContext.Provider>
  );
}

export function useToast() {
  const context = useContext(ToastContext);
  if (!context) throw new Error("useToast must be used inside ToastProvider");
  return context;
}
