"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useState } from "react";
import { useTranslations } from "next-intl";
import * as Sentry from "@sentry/nextjs";

import { ErrorShell } from "@/components/errors/ErrorShell";

export default function ErrorPage({
  error,
  reset,
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  const t = useTranslations("Errors");
  const pathname = usePathname();
  const [reference, setReference] = useState<string | null>(error.digest ? `ERR-${error.digest}` : null);

  useEffect(() => {
    Sentry.captureException(error);
    let cancelled = false;
    if (process.env.NODE_ENV === "development") console.error(error);

    fetch("/api/errors/report", {
      method: "POST",
      credentials: "same-origin",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ digest: error.digest, path: pathname }),
      keepalive: true,
    })
      .then((response) => response.ok ? response.json() as Promise<{ reference?: string }> : null)
      .then((result) => {
        if (!cancelled && result?.reference) setReference(result.reference);
      })
      .catch(() => undefined);

    return () => { cancelled = true; };
  }, [error, pathname]);

  return (
    <ErrorShell
      code="500"
      kind="server"
      title={t("unexpectedTitle")}
      description={t("unexpectedDescription")}
      reference={reference}
      referenceLabel={t("referenceLabel")}
    >
      <button type="button" onClick={reset} className="rounded-xl bg-brand px-5 py-2.5 text-sm font-bold text-white transition-colors hover:bg-brand-hover">
        {t("tryAgain")}
      </button>
      <Link href="/" className="rounded-xl border border-border bg-card px-5 py-2.5 text-sm font-bold text-foreground transition-colors hover:bg-muted">
        {t("backHome")}
      </Link>
    </ErrorShell>
  );
}
