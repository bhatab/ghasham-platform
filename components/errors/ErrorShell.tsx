import type { ReactNode } from "react";
import { Laptop, ServerCrash } from "lucide-react";

const PLATFORM_LOGO = "https://ghasham1.cc/assets/logo-Chx_waP3.avif";

function ErrorIllustration({ kind }: { kind: "not-found" | "server" }) {
  if (kind === "server") {
    return (
      <div className="relative mx-auto grid h-32 w-40 place-items-center" aria-hidden="true">
        <div className="absolute inset-x-4 bottom-3 h-5 rounded-[50%] bg-brand/10 blur-xl" />
        <div className="relative grid size-24 place-items-center rounded-[28px] border border-destructive/20 bg-destructive/5 text-destructive shadow-sm">
          <ServerCrash className="size-12" strokeWidth={1.6} />
          <span className="absolute -end-2 -top-2 grid size-8 place-items-center rounded-full border-4 border-background bg-destructive text-sm font-black text-white">!</span>
        </div>
      </div>
    );
  }

  return (
    <div className="relative mx-auto h-32 w-44" aria-hidden="true">
      <div className="absolute inset-x-5 bottom-2 h-5 rounded-[50%] bg-brand/10 blur-xl" />
      <Laptop className="absolute inset-x-0 top-3 mx-auto size-32 text-brand" strokeWidth={1.35} />
      <div className="absolute start-1/2 top-[48px] flex -translate-x-1/2 items-center gap-5 text-brand">
        <span className="size-1.5 rounded-full bg-current" />
        <span className="size-1.5 rounded-full bg-current" />
      </div>
      <div className="absolute start-1/2 top-[70px] h-3 w-8 -translate-x-1/2 rounded-t-full border-x-2 border-t-2 border-brand" />
    </div>
  );
}

export function ErrorShell({
  code,
  title,
  description,
  kind,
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
    <main className="relative flex min-h-screen items-center justify-center overflow-hidden bg-background px-5 py-12 text-foreground">
      <div className="pointer-events-none absolute -start-24 top-16 size-72 rounded-full bg-brand/5 blur-3xl" />
      <div className="pointer-events-none absolute -end-20 bottom-8 size-64 rounded-full bg-brand-secondary/5 blur-3xl" />

      <section className="relative w-full max-w-xl text-center">
        <a href="/" className="mx-auto mb-8 inline-flex" aria-label="Ghasham Educational Platform">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src={PLATFORM_LOGO} alt="Ghasham" className="h-12 w-auto object-contain sm:h-14" />
        </a>

        <ErrorIllustration kind={kind} />

        <p className={`mt-1 text-sm font-black tracking-[0.24em] ${kind === "server" ? "text-destructive" : "text-brand"}`}>
          {code}
        </p>
        <h1 className="mt-4 text-2xl font-black tracking-tight sm:text-3xl">{title}</h1>
        <p className="mx-auto mt-3 max-w-md text-sm leading-7 text-muted-foreground">{description}</p>

        {reference && referenceLabel && (
          <div className="mx-auto mt-5 w-fit rounded-xl border border-border bg-card px-4 py-2.5 text-xs text-muted-foreground shadow-sm">
            <span>{referenceLabel}: </span>
            <code dir="ltr" className="font-black text-foreground">{reference}</code>
          </div>
        )}

        {children && <div className="mt-7 flex flex-wrap justify-center gap-3">{children}</div>}
      </section>
    </main>
  );
}
