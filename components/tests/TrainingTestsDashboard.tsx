"use client";

import { useRouter } from "next/navigation";
import { useTranslations } from "next-intl";
import {
  BarChart3,
  BookMarked,
  CircleAlert,
  History,
  Plus,
} from "lucide-react";

export default function TrainingTestsDashboard() {
  const t = useTranslations("TestPrep");
  const router = useRouter();

  const cards = [
    { key: "history", icon: History },
    { key: "analytics", icon: BarChart3 },
    { key: "reviewBoxes", icon: BookMarked },
    { key: "errors", icon: CircleAlert },
  ] as const;

  return (
    <main className="min-h-screen bg-background">
      <section className="container mx-auto max-w-6xl px-5 py-12 md:px-8">
        <div className="mb-8">
          <h1 className="text-3xl font-black text-foreground sm:text-4xl">
            {t("dashboard.title")}
          </h1>
        </div>

        <button
          type="button"
          onClick={() => router.push("/tests/training/new")}
          className="group flex w-full items-center justify-between gap-5 rounded-3xl border border-brand/25 bg-card p-6 text-start shadow-sm transition-all hover:border-brand/50 hover:bg-brand/[0.03] md:p-8"
        >
          <p className="text-2xl font-black text-foreground sm:text-3xl">
            {t("dashboard.newTest")}
          </p>
          <span className="grid h-14 w-14 shrink-0 place-items-center rounded-2xl bg-brand text-white transition-transform group-hover:scale-105">
            <Plus className="h-6 w-6" />
          </span>
        </button>

        <div className="mt-5 grid gap-4 sm:grid-cols-2">
          {cards.map(({ key, icon: Icon }) => (
            <div
              key={key}
              className="flex min-h-32 items-center gap-4 rounded-3xl border border-border/70 bg-card p-6 shadow-sm"
            >
              <span className="grid h-12 w-12 shrink-0 place-items-center rounded-2xl bg-muted text-muted-foreground">
                <Icon className="h-5 w-5" />
              </span>
              <div>
                <h2 className="font-black text-foreground">{t(`dashboard.${key}`)}</h2>
                <p className="mt-1 text-xs font-semibold text-muted-foreground">
                  {t("dashboard.comingSoon")}
                </p>
              </div>
            </div>
          ))}
        </div>
      </section>
    </main>
  );
}
