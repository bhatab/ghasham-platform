"use client";

import dynamic from "next/dynamic";
import Link from "next/link";
import { useEffect, useState } from "react";
import { useTranslations } from "next-intl";
import { ChevronLeft, Plus } from "lucide-react";
import { OfflineExamAccess } from "@/components/tests/OfflineExamAccess";

const MockHistory = dynamic(
  () => import("@/components/tests/TrainingTestsHistory").then((mod) => mod.default),
  {
    ssr: false,
    loading: () => (
      <section className="mt-5 overflow-hidden rounded-2xl border border-border bg-card shadow-sm">
        <div className="grid gap-2 border-b border-border p-4 md:grid-cols-[minmax(220px,1fr)_145px_145px_145px_145px]">
          {Array.from({ length: 5 }).map((_, index) => <div key={index} className="h-10 animate-pulse rounded-xl bg-muted/60" />)}
        </div>
        <div className="grid gap-2 p-4">
          {Array.from({ length: 5 }).map((_, index) => <div key={index} className="h-[78px] animate-pulse rounded-xl bg-muted/60" />)}
        </div>
      </section>
    ),
  },
);

export default function MockTestsDashboard({ userId, mockGroupId }: { userId: string; mockGroupId: string | null }) {
  const t = useTranslations("TestPrep.ui.mockDashboard");
  const [online, setOnline] = useState<boolean | null>(null);

  useEffect(() => {
    const update = () => setOnline(navigator.onLine);
    update();
    window.addEventListener("online", update);
    window.addEventListener("offline", update);
    return () => {
      window.removeEventListener("online", update);
      window.removeEventListener("offline", update);
    };
  }, []);

  return (
    <main className="min-h-[calc(100vh-80px)] bg-background">
      <section className="container mx-auto max-w-7xl px-5 py-10 lg:px-8">
        <h1 className="mb-6 text-3xl font-black leading-tight text-foreground">{t("title")}</h1>

        <OfflineExamAccess userId={userId} mode="mock" mockGroupId={mockGroupId} />

        {online === false && <section className="overflow-hidden rounded-2xl border border-border bg-card shadow-sm" aria-label={t("history")}>
          <div className="border-b border-border p-4"><h2 className="text-base font-black">{t("history")}</h2></div>
          <p role="status" className="p-5 text-center text-sm font-semibold text-muted-foreground">{t("offlineUnavailable")}</p>
        </section>}
        {online === true && <>
        <Link href="/tests/mock/new" className="group flex w-full items-center justify-between gap-4 rounded-2xl border border-border bg-card p-5 shadow-sm transition hover:border-brand/35 hover:shadow-md sm:p-6">
          <div className="flex min-w-0 items-center gap-4">
            <span className="grid size-12 shrink-0 place-items-center rounded-2xl bg-brand/10 text-brand transition group-hover:bg-brand group-hover:text-white"><Plus className="size-5" /></span>
            <div className="min-w-0"><h2 className="text-lg font-black text-foreground">{t("create")}</h2></div>
          </div>
          <ChevronLeft className="size-5 shrink-0 text-muted-foreground transition group-hover:-translate-x-0.5 group-hover:text-brand rtl:rotate-0 ltr:rotate-180" />
        </Link>

        <MockHistory mode="mock" embedded />
        </>}
      </section>
    </main>
  );
}
