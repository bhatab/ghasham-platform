"use client";

import { useEffect, useRef, useState } from "react";
import { usePathname } from "next/navigation";
import { useTranslations } from "next-intl";
import { useToast } from "@/components/ui/Toast";
import { BellRing, X } from "lucide-react";

const decodeKey = (value: string) => {
  const padded = value + "=".repeat((4 - value.length % 4) % 4);
  return Uint8Array.from(atob(padded.replace(/-/g, "+").replace(/_/g, "/")), (char) => char.charCodeAt(0));
};

export function NotificationPermissionPrompt({ userId }: { userId: string }) {
  const t = useTranslations("Notifications");
  const toast = useToast();
  const pathname = usePathname();
  const [visible, setVisible] = useState(false);
  const [busy, setBusy] = useState(false);
  const started = useRef<number | null>(null);
  const dismissedKey = `ghasham:notification-prompt-dismissed:${userId}`;

  useEffect(() => {
    if (!(pathname.startsWith("/books") || pathname.startsWith("/lessons"))) return;
    try { if (localStorage.getItem(dismissedKey)) return; } catch { /* storage is optional */ }
    started.current ??= Date.now();
    const remaining = Math.max(0, 2 * 60 * 1000 - (Date.now() - started.current));
    const timer = window.setTimeout(() => {
      if (!("Notification" in window) || Notification.permission !== "default" || !("serviceWorker" in navigator) || !("PushManager" in window)) return;
      void navigator.serviceWorker.getRegistration().then(async (registration) => {
        if (await registration?.pushManager.getSubscription()) return;
        setVisible(true);
      }).catch(() => undefined);
    }, remaining);
    return () => window.clearTimeout(timer);
  }, [dismissedKey, pathname]);

  const dismiss = () => {
    try { localStorage.setItem(dismissedKey, "1"); } catch { /* storage is optional */ }
    setVisible(false);
  };

  const enable = async () => {
    setBusy(true);
    try {
      const permission = await Notification.requestPermission();
      if (permission !== "granted") { dismiss(); return; }
      const registration = await navigator.serviceWorker.ready;
      const keyResponse = await fetch("/api/notifications/push", { cache: "no-store" });
      if (!keyResponse.ok) throw new Error("KEY_UNAVAILABLE");
      const { publicKey } = await keyResponse.json() as { publicKey: string };
      const subscription = await registration.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: decodeKey(publicKey) });
      const saved = await fetch("/api/notifications/push", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(subscription) });
      if (!saved.ok) throw new Error("SAVE_FAILED");
      dismiss();
    } catch {
      setVisible(false);
      toast.error(t("pushTitle"), t("pushFailure"));
    } finally { setBusy(false); }
  };

  if (!visible) return null;
  return <div className="fixed inset-0 z-[100] grid place-items-center bg-black/45 p-4" role="presentation"><section role="dialog" aria-modal="true" aria-labelledby="notification-prompt-title" className="w-full max-w-md rounded-3xl border border-border bg-card p-6 shadow-2xl"><div className="flex items-start justify-between gap-4"><span className="grid size-12 shrink-0 place-items-center rounded-2xl bg-brand/10 text-brand"><BellRing className="size-6"/></span><button type="button" onClick={dismiss} aria-label={t("later")} className="grid size-9 place-items-center rounded-xl text-muted-foreground hover:bg-muted"><X className="size-4"/></button></div><h2 id="notification-prompt-title" className="mt-4 text-xl font-black">{t("pushTitle")}</h2><p className="mt-2 text-sm leading-7 text-muted-foreground">{t("askPrompt")}</p><div className="mt-6 grid grid-cols-2 gap-3"><button type="button" disabled={busy} onClick={dismiss} className="h-11 rounded-xl border border-border px-4 text-sm font-bold hover:bg-muted">{t("later")}</button><button type="button" disabled={busy} onClick={() => void enable()} className="h-11 rounded-xl bg-brand px-4 text-sm font-bold text-white hover:bg-brand-hover disabled:opacity-60">{t("enable")}</button></div></section></div>;
}
