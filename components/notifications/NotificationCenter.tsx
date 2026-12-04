"use client";

import { useEffect, useState } from "react";
import { BellRing } from "lucide-react";
import { useLocale, useTranslations } from "next-intl";
import { Button } from "@/components/ui/button";

type Item = { id: string; title: string; body: string; read: boolean; createdAt: string };
function decodeKey(value: string) { const padded = value + "=".repeat((4 - value.length % 4) % 4); return Uint8Array.from(atob(padded.replace(/-/g, "+").replace(/_/g, "/")), (char) => char.charCodeAt(0)); }

export function NotificationCenter() {
  const t = useTranslations("Notifications");
  const locale = useLocale();
  const formatDate = (value: string) => new Intl.DateTimeFormat(locale === "ar" ? "ar-SA-u-ca-gregory" : "en-US", { dateStyle: "medium", timeStyle: "short", timeZone: "Asia/Riyadh" }).format(new Date(value));
  const [items, setItems] = useState<Item[]>([]);
  const [pushState, setPushState] = useState("loading");
  useEffect(() => {
    let active = true;
    void fetch("/api/notifications", { cache: "no-store" }).then((response) => response.ok ? response.json() : null).then((data) => { if (active && data) setItems(data.notifications); }).catch(() => undefined);
    if ("serviceWorker" in navigator && "PushManager" in window && "Notification" in window) {
      void navigator.serviceWorker.ready.then(async (registration) => {
        if (!active) return;
        const current = await registration.pushManager.getSubscription();
        if (Notification.permission === "denied") {
          if (current) await fetch("/api/notifications/push", { method: "DELETE", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ endpoint: current.endpoint }), keepalive: true }).catch(() => undefined);
          setPushState("denied");
          return;
        }
        if (current && Notification.permission === "granted") {
          const saved = await fetch("/api/notifications/push", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(current), keepalive: true }).catch(() => null);
          if (saved?.ok) { setPushState("enabled"); return; }
        }
        if (Notification.permission === "granted") {
          try {
            const keyResponse = await fetch("/api/notifications/push", { cache: "no-store" });
            if (!keyResponse.ok) throw new Error("KEY_UNAVAILABLE");
            const { publicKey } = await keyResponse.json();
            const subscription = current ?? await registration.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: decodeKey(publicKey) });
            const saved = await fetch("/api/notifications/push", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(subscription) });
            setPushState(saved.ok ? "enabled" : "ready");
          } catch { setPushState("ready"); }
          return;
        }
        setPushState("ready");
      }).catch(() => setPushState("unsupported"));
    } else window.setTimeout(() => setPushState("unsupported"), 0);
    return () => { active = false; };
  }, []);
  const enable = async () => {
    try {
      const permission = await Notification.requestPermission();
      if (permission !== "granted") { setPushState("denied"); return; }
      const registration = await navigator.serviceWorker.ready;
      const response = await fetch("/api/notifications/push");
      if (!response.ok) throw new Error("KEY_UNAVAILABLE");
      const { publicKey } = await response.json();
      const subscription = await registration.pushManager.getSubscription() ?? await registration.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: decodeKey(publicKey) });
      const saved = await fetch("/api/notifications/push", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(subscription) });
      if (!saved.ok) throw new Error("SAVE_FAILED");
      setPushState("enabled");
    } catch { setPushState("unsupported"); }
  };
  const markRead = async (item: Item) => {
    if (item.read) return;
    setItems((current) => current.map((entry) => entry.id === item.id ? { ...entry, read: true } : entry));
    await fetch("/api/notifications", { method: "PATCH", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ id: item.id }) }).catch(() => undefined);
    window.dispatchEvent(new Event("notifications:refresh"));
  };
  return <div className="mx-auto max-w-3xl space-y-5 px-4 py-8"><h1 className="text-2xl font-black">{t("title")}</h1><section className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-border bg-card p-4"><div className="flex items-center gap-3"><BellRing className="size-5 text-brand"/><div><p className="font-black">{t("pushTitle")}</p><p className="text-xs text-muted-foreground">{pushState === "enabled" ? t("enabled") : pushState === "denied" ? t("denied") : t("prompt")}</p></div></div>{pushState === "ready" && <Button type="button" onClick={() => void enable()}>{t("enable")}</Button>}</section><div className="space-y-3">{items.map((item) => <button type="button" key={item.id} onClick={() => void markRead(item)} className={`w-full rounded-2xl border p-4 text-start ${item.read ? "border-border bg-card" : "border-brand/30 bg-brand/5"}`}><p className="font-black">{item.title}</p><p className="mt-1 text-sm leading-6 text-muted-foreground">{item.body}</p><time className="mt-2 block text-xs text-muted-foreground">{formatDate(item.createdAt)} · {t("riyadhTime")}</time></button>)}{!items.length && <p className="rounded-xl border border-dashed border-border p-8 text-center text-sm text-muted-foreground">{t("empty")}</p>}</div></div>;
}
