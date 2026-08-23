"use client";

import "./globals.css";

import { useEffect, useState } from "react";

import { ErrorShell } from "@/components/errors/ErrorShell";

export default function GlobalError({
  error,
  reset,
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  const [reference, setReference] = useState<string | null>(error.digest ? `ERR-${error.digest}` : null);

  useEffect(() => {
    fetch("/api/errors/report", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ digest: error.digest, path: "root-layout" }),
      keepalive: true,
    })
      .then((response) => response.ok ? response.json() as Promise<{ reference?: string }> : null)
      .then((result) => { if (result?.reference) setReference(result.reference); })
      .catch(() => undefined);
  }, [error]);

  return (
    <html lang="ar" dir="rtl">
      <body>
        <ErrorShell
          code="500"
          kind="server"
          title="حدث خطأ أثناء تحميل المنصة"
          description="تعذر تحميل المنصة بشكل صحيح. حاول مرة أخرى، وإذا استمرت المشكلة أرسل رقم التتبع للدعم ليسهل علينا تحديد الخطأ."
          reference={reference}
          referenceLabel="رقم التتبع"
        >
          <button type="button" onClick={reset} className="rounded-xl bg-brand px-5 py-2.5 text-sm font-bold text-white">
            إعادة المحاولة
          </button>
          <a href="/" className="rounded-xl border border-border bg-card px-5 py-2.5 text-sm font-bold text-foreground">
            العودة للرئيسية
          </a>
        </ErrorShell>
      </body>
    </html>
  );
}
