"use client";

import "./globals.css";

import { useEffect, useState } from "react";
import Link from "next/link";
import * as Sentry from "@sentry/nextjs";

import { ErrorShell } from "@/components/errors/ErrorShell";
import { getGlobalErrorMessages } from "@/i18n/bootstrap";

export default function GlobalError({
  error,
  reset,
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  const { locale, messages } = getGlobalErrorMessages();
  const [reference, setReference] = useState<string | null>(error.digest ? `ERR-${error.digest}` : null);

  useEffect(() => {
    Sentry.captureException(error);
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
    <html lang={locale} dir={locale === "ar" ? "rtl" : "ltr"}>
      <body>
        <ErrorShell
          code="500"
          kind="server"
          title={messages.title}
          description={messages.description}
          reference={reference}
          referenceLabel={messages.referenceLabel}
        >
          <button type="button" onClick={reset} className="rounded-xl bg-brand px-5 py-2.5 text-sm font-bold text-white">
            {messages.retry}
          </button>
          <Link href="/" className="rounded-xl border border-border bg-card px-5 py-2.5 text-sm font-bold text-foreground">
            {messages.home}
          </Link>
        </ErrorShell>
      </body>
    </html>
  );
}
