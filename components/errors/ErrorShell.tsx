import type { ReactNode } from "react";
import Link from "next/link";

const PLATFORM_LOGO = "/brand/logo.svg";

export function ErrorShell({
  code,
  title,
  description,
  reference,
  referenceLabel,
  children,
}: {
  code: string;
  title: string;
  description: string;
  kind: "not-found" | "server";
  reference?: string | null;
  referenceLabel?: string;
  children?: ReactNode;
}) {
  return (
    <main className="flex min-h-screen items-center justify-center bg-background px-5 py-12 text-foreground">
      <section className="w-full max-w-lg text-center">
        <Link href="/" className="mx-auto inline-flex" aria-label="Ghasham Educational Platform">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img
            src={PLATFORM_LOGO}
            alt="Ghasham"
            className="h-11 w-auto object-contain sm:h-12"
          />
        </Link>

        <p
          dir="ltr"
          className="mt-10 text-7xl font-black leading-none tracking-tighter text-brand sm:text-8xl"
        >
          {code}
        </p>

        <h1 className="mt-5 text-2xl font-black tracking-tight sm:text-3xl">
          {title}
        </h1>

        <p className="mx-auto mt-3 max-w-sm text-sm leading-6 text-muted-foreground">
          {description}
        </p>

        {reference && (
          <div className="mx-auto mt-4 inline-flex max-w-full items-center gap-2 rounded-lg border border-border bg-muted/30 px-3 py-2 text-xs text-muted-foreground">
            {referenceLabel && <span>{referenceLabel}</span>}
            <code dir="ltr" className="font-mono font-bold text-foreground">
              {reference}
            </code>
          </div>
        )}

        {children && (
          <div className="mt-7 flex flex-wrap justify-center gap-2.5">
            {children}
          </div>
        )}
      </section>
    </main>
  );
}
