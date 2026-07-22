import Header from "@/components/header";
import { getTranslations } from "next-intl/server";
import {
  ArrowUpLeft,
  Atom,
  Beaker,
  Calculator,
  Check,
  FlaskConical,
  Sparkles,
} from "lucide-react";

export default async function Home() {
  const t = await getTranslations("HomePage");

  return (
    <main className="min-h-screen bg-background">
      <Header />

      <section className="relative isolate overflow-hidden border-b border-border/60">
        <div className="pointer-events-none absolute inset-0 -z-10 opacity-70 dark:opacity-40">
          <div className="absolute -end-20 -top-24 h-72 w-72 rounded-full border-[32px] border-brand/10" />
          <div className="absolute -bottom-32 -start-16 h-80 w-80 rotate-12 rounded-[4rem] border-[28px] border-chemistry/10" />
          <div className="absolute end-1/3 top-20 h-16 w-16 rotate-45 bg-math/10" />
        </div>

        <div className="container mx-auto grid min-h-[calc(100vh-80px)] max-w-7xl items-center gap-12 px-5 py-16 lg:grid-cols-[1.05fr_0.95fr] lg:px-8">
          <div className="max-w-2xl text-start">
            <div className="mb-6 inline-flex items-center gap-2 rounded-full border border-brand/20 bg-brand/10 px-3 py-1.5 text-xs font-bold text-brand dark:bg-brand/20 dark:text-blue-200">
              <Sparkles className="h-3.5 w-3.5" />
              <span>{t("eyebrow")}</span>
            </div>
            <h1 className="max-w-xl text-4xl font-black leading-[1.15] tracking-tight text-foreground sm:text-6xl">
              {t("title")}
            </h1>
            <p className="mt-6 max-w-xl text-base leading-8 text-muted-foreground sm:text-lg">
              {t("description")}
            </p>
            <div className="mt-8 flex flex-wrap items-center gap-3">
              <a href="#palette" className="inline-flex items-center gap-2 rounded-xl bg-brand px-5 py-3 text-sm font-bold text-white shadow-lg shadow-brand/20 transition-transform hover:-translate-y-0.5 hover:bg-brand-hover">
                <span>{t("primaryAction")}</span>
                <ArrowUpLeft className="h-4 w-4 rtl:rotate-0 ltr:rotate-180" />
              </a>
              <a href="#preview" className="rounded-xl border border-border bg-background/70 px-5 py-3 text-sm font-bold text-foreground transition-colors hover:bg-muted">
                {t("secondaryAction")}
              </a>
            </div>
          </div>

          <div id="preview" className="relative mx-auto w-full max-w-xl scroll-mt-28">
            <div className="absolute -inset-5 rounded-[2.5rem] bg-brand/5 blur-2xl dark:bg-brand/10" />
            <div className="relative overflow-hidden rounded-[2rem] border border-border/70 bg-card/90 p-5 shadow-2xl shadow-brand/10 backdrop-blur sm:p-7">
              <div className="flex items-center justify-between border-b border-border/70 pb-5">
                <div>
                  <p className="text-xs font-bold uppercase tracking-[0.16em] text-muted-foreground">
                    {t("previewLabel")}
                  </p>
                  <h2 className="mt-1 text-xl font-black text-foreground">
                    {t("identityTitle")}
                  </h2>
                </div>
                <div className="flex h-11 w-11 rotate-3 items-center justify-center rounded-2xl bg-brand text-white shadow-lg shadow-brand/25">
                  <Atom className="h-6 w-6" />
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3 py-6 sm:grid-cols-4">
                <div className="h-24 rounded-2xl bg-brand p-3 text-white shadow-lg shadow-brand/20">
                  <span className="text-xs font-bold">{t("brandColor")}</span>
                  <span className="mt-8 block text-xs font-medium text-white/70">
                    #2543B1
                  </span>
                </div>
                <div className="h-24 rounded-2xl bg-physics p-3 text-white">
                  <span className="text-xs font-bold">{t("physics")}</span>
                  <span className="mt-8 block text-xs font-medium text-white/70">
                    #2563EB
                  </span>
                </div>
                <div className="h-24 rounded-2xl bg-chemistry p-3 text-white">
                  <span className="text-xs font-bold">{t("chemistry")}</span>
                  <span className="mt-8 block text-xs font-medium text-white/70">
                    #10B981
                  </span>
                </div>
                <div className="h-24 rounded-2xl bg-math p-3 text-white">
                  <span className="text-xs font-bold">{t("math")}</span>
                  <span className="mt-8 block text-xs font-medium text-white/70">
                    #F59E0B
                  </span>
                </div>
              </div>

              <div className="grid gap-3 rounded-2xl bg-muted/60 p-4 sm:grid-cols-[1fr_auto] sm:items-center">
                <div>
                  <p className="text-sm font-black text-foreground">
                    {t("sampleTitle")}
                  </p>
                  <p className="mt-1 text-xs leading-5 text-muted-foreground">
                    {t("sampleDescription")}
                  </p>
                </div>
                <div className="flex items-center gap-2">
                  <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-chemistry text-white">
                    <Check className="h-4 w-4" />
                  </span>
                  <span className="rounded-lg bg-background px-3 py-2 text-xs font-bold text-foreground shadow-sm">
                    {t("ready")}
                  </span>
                </div>
              </div>
            </div>
          </div>
        </div>
      </section>

      <section id="palette" className="container mx-auto max-w-7xl scroll-mt-28 px-5 py-16 lg:px-8">
        <div className="mb-8 flex flex-col justify-between gap-3 sm:flex-row sm:items-end">
          <div>
            <p className="text-sm font-bold text-brand">
              {t("paletteEyebrow")}
            </p>
            <h2 className="mt-2 text-3xl font-black tracking-tight text-foreground">
              {t("paletteTitle")}
            </h2>
          </div>
          <p className="max-w-md text-sm leading-6 text-muted-foreground sm:text-end">
            {t("paletteDescription")}
          </p>
        </div>

        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          {[
            {
              key: "physics",
              color: "bg-physics",
              icon: Atom,
              light: "bg-physics-light",
              text: "text-physics-strong",
            },
            {
              key: "chemistry",
              color: "bg-chemistry",
              icon: Beaker,
              light: "bg-chemistry-light",
              text: "text-chemistry-strong",
            },
            {
              key: "math",
              color: "bg-math",
              icon: Calculator,
              light: "bg-math-light",
              text: "text-math-strong",
            },
            {
              key: "biology",
              color: "bg-biology",
              icon: FlaskConical,
              light: "bg-biology-light",
              text: "text-biology-strong",
            },
          ].map(({ key, color, icon: Icon, light, text }) => (
            <div
              key={key}
              className="group overflow-hidden rounded-2xl border border-border/70 bg-card transition-all hover:-translate-y-1 hover:shadow-xl hover:shadow-black/5 dark:hover:shadow-black/20"
            >
              <div
                className={`flex h-28 items-center justify-between ${color} p-5 text-white`}
              >
                <Icon className="h-10 w-10 transition-transform duration-300 group-hover:rotate-12 group-hover:scale-110" />
                <span className="text-4xl font-black opacity-20">
                  0
                  {key === "physics"
                    ? 1
                    : key === "chemistry"
                      ? 2
                      : key === "math"
                        ? 3
                        : 4}
                </span>
              </div>
              <div className="p-5">
                <h3 className="text-lg font-black text-foreground">{t(key)}</h3>
                <div
                  className={`mt-4 inline-flex rounded-lg px-2.5 py-1 text-xs font-bold ${light} ${text}`}
                >
                  {t("subjectTag")}
                </div>
              </div>
            </div>
          ))}
        </div>
      </section>
    </main>
  );
}
