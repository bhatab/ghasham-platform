"use client";

import { useRef, useState, useTransition, type ReactNode } from "react";
import { useRouter } from "next/navigation";
import { useTranslations } from "next-intl";
import { saveStoreProduct } from "@/actions/admin/store";
import { Button } from "@/components/ui/button";
import StableButtonContent from "@/components/ui/StableButtonContent";

export function StoreProductForm({ children }: { children: ReactNode }) {
  const t = useTranslations("AdminStoreProductEditor");
  const router = useRouter();
  const form = useRef<HTMLFormElement>(null);
  const [pending, startTransition] = useTransition();
  const [status, setStatus] = useState<"saved" | "invalid" | "invalidCode" | "forbidden" | "failed" | null>(null);
  return <form ref={form} className="grid gap-4 rounded-2xl border border-border bg-card p-5 shadow-sm sm:grid-cols-2" onSubmit={(event) => {
    event.preventDefault();
    if (pending) return;
    const data = new FormData(event.currentTarget);
    setStatus(null);
    startTransition(async () => {
      try {
        const result = await saveStoreProduct(data);
        setStatus(result.ok ? "saved" : result.error);
        if (result.ok) router.refresh();
      } catch { setStatus("failed"); }
    });
  }}>
    <fieldset className="contents" disabled={pending}>{children}</fieldset>
    <div className="flex flex-wrap items-center gap-3 sm:col-span-2"><Button type="submit" color="brand" disabled={pending} aria-busy={pending}><StableButtonContent loading={pending}>{t("save")}</StableButtonContent></Button>{status && <p role={status === "saved" ? "status" : "alert"} className={`text-sm font-bold ${status === "saved" ? "text-success" : "text-destructive"}`}>{t(status)}</p>}</div>
  </form>;
}
