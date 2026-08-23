import Link from "next/link";
import { getTranslations } from "next-intl/server";

export default async function NotFound() {
  const t = await getTranslations("Errors");

  return (
    <main className="flex min-h-screen items-center justify-center bg-background px-5 py-16 text-foreground">
      <section className="w-full max-w-xl rounded-3xl border border-border/70 bg-card p-8 text-center shadow-sm sm:p-12">
        <p className="text-7xl font-black tracking-tight text-brand">404</p>
        <h1 className="mt-5 text-2xl font-black sm:text-3xl">{t("notFoundTitle")}</h1>
        <p className="mx-auto mt-3 max-w-md text-sm leading-7 text-muted-foreground">{t("notFoundDescription")}</p>
        <div className="mt-7 flex flex-wrap justify-center gap-3">
          <Link href="/" className="rounded-xl bg-brand px-5 py-2.5 text-sm font-bold text-white transition-colors hover:bg-brand-hover">{t("backHome")}</Link>
          <Link href="/books" className="rounded-xl border border-border px-5 py-2.5 text-sm font-bold text-foreground transition-colors hover:bg-muted">{t("browseBooks")}</Link>
        </div>
      </section>
    </main>
  );
}
